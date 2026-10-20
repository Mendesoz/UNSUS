// Ferramentas dos testes de integração com o Keycloak do compose.
// Nada aqui vai para produção: o cliente pep-teste só existe no realm local.
import { createHash, createHmac, randomBytes } from 'node:crypto';

export const KEYCLOAK = process.env.KEYCLOAK_URL ?? 'http://localhost:8080';
const OIDC = `${KEYCLOAK}/realms/pep/protocol/openid-connect`;
export const RETORNO_WEB = 'http://localhost:3000/retorno';

/** Código TOTP (RFC 6238) como o Keycloak calcula: chave = bytes UTF-8 do segredo. */
export function totp(segredo: string, instante = Date.now()): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(Math.floor(instante / 30_000)));
  const hmac = createHmac('sha1', Buffer.from(segredo, 'utf8')).update(contador).digest();
  const deslocamento = hmac[hmac.length - 1]! & 0x0f;
  return String((hmac.readUInt32BE(deslocamento) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

export function lerToken(jwt: string): Record<string, unknown> {
  const carga = jwt.split('.')[1] ?? '';
  return JSON.parse(Buffer.from(carga, 'base64url').toString('utf8')) as Record<string, unknown>;
}

// ---------------------------------------------------------------------
// Administração: cria e apaga usuários sintéticos
// ---------------------------------------------------------------------
async function tokenAdmin(): Promise<string> {
  const usuario = process.env.KEYCLOAK_ADMIN;
  const senha = process.env.KEYCLOAK_ADMIN_PASSWORD;
  if (!usuario || !senha) throw new Error('Defina KEYCLOAK_ADMIN e KEYCLOAK_ADMIN_PASSWORD (o make check exporta do .env)');
  const r = await fetch(`${KEYCLOAK}/realms/master/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'password', client_id: 'admin-cli', username: usuario, password: senha }),
  });
  if (!r.ok) throw new Error(`Login de admin no Keycloak falhou: ${r.status}`);
  return ((await r.json()) as { access_token: string }).access_token;
}

export interface UsuarioSintetico {
  username: string;
  senha: string;
  /** null = usuário sem OTP configurado */
  segredoOtp: string | null;
}

/** Cria usuários com senha (e OTP, se pedido) aleatórios, únicos por execução. */
export async function criarUsuarios(pedidos: { nome: string; comOtp: boolean }[]): Promise<UsuarioSintetico[]> {
  const sufixo = randomBytes(4).toString('hex');
  const usuarios = pedidos.map(({ nome, comOtp }) => ({
    username: `${nome}-${sufixo}`,
    senha: randomBytes(18).toString('base64url'),
    segredoOtp: comOtp ? randomBytes(20).toString('hex') : null,
  }));
  const r = await fetch(`${KEYCLOAK}/admin/realms/pep/partialImport`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await tokenAdmin()}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      ifResourceExists: 'FAIL',
      users: usuarios.map((u) => ({
        username: u.username,
        enabled: true,
        firstName: 'Teste',
        lastName: 'Sintético',
        email: `${u.username}@exemplo.invalid`,
        emailVerified: true,
        credentials: [
          { type: 'password', value: u.senha },
          ...(u.segredoOtp
            ? [{
                type: 'otp',
                userLabel: 'teste',
                secretData: JSON.stringify({ value: u.segredoOtp }),
                credentialData: JSON.stringify({ subType: 'totp', digits: 6, counter: 0, period: 30, algorithm: 'HmacSHA1' }),
              }]
            : []),
        ],
      })),
    }),
  });
  if (!r.ok) throw new Error(`Criação de usuários no Keycloak falhou: ${r.status} ${await r.text()}`);
  return usuarios;
}

export async function apagarUsuarios(usuarios: UsuarioSintetico[]): Promise<void> {
  const token = await tokenAdmin();
  for (const u of usuarios) {
    const busca = await fetch(`${KEYCLOAK}/admin/realms/pep/users?exact=true&username=${encodeURIComponent(u.username)}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    for (const { id } of (await busca.json()) as { id: string }[]) {
      await fetch(`${KEYCLOAK}/admin/realms/pep/users/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
    }
  }
}

// ---------------------------------------------------------------------
// Login direto (senha + OTP numa requisição), só pelo cliente pep-teste
// ---------------------------------------------------------------------
export async function loginDireto(
  u: UsuarioSintetico,
  opcoes: { otp?: string; cliente?: string } = {},
): Promise<{ status: number; corpo: Record<string, unknown> }> {
  const corpo = new URLSearchParams({
    grant_type: 'password',
    client_id: opcoes.cliente ?? 'pep-teste',
    username: u.username,
    password: u.senha,
    scope: 'openid',
  });
  if (opcoes.otp) corpo.set('totp', opcoes.otp);
  const r = await fetch(`${OIDC}/token`, { method: 'POST', body: corpo });
  return { status: r.status, corpo: (await r.json()) as Record<string, unknown> };
}

// ---------------------------------------------------------------------
// Login pelo navegador (authorization code + PKCE), simulado por HTTP
// ---------------------------------------------------------------------
interface Pagina {
  status: number;
  local: string | null;
  html: string;
}

export class Navegador {
  private cookies = new Map<string, string>();
  private readonly verificador = randomBytes(32).toString('base64url');

  private async ir(url: string, formulario?: Record<string, string>): Promise<Pagina> {
    const r = await fetch(url, {
      method: formulario ? 'POST' : 'GET',
      body: formulario ? new URLSearchParams(formulario) : null,
      redirect: 'manual',
      headers: { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') },
    });
    for (const c of r.headers.getSetCookie()) {
      const par = c.split(';')[0] ?? '';
      const i = par.indexOf('=');
      this.cookies.set(par.slice(0, i), par.slice(i + 1));
    }
    let pagina: Pagina = { status: r.status, local: r.headers.get('location'), html: await r.text() };
    // Redirecionamentos dentro do Keycloak (ações obrigatórias) são seguidos
    while (pagina.local?.startsWith(`${KEYCLOAK}/`)) pagina = await this.ir(pagina.local);
    return pagina;
  }

  private static acaoDoFormulario(p: Pagina): string {
    const acao = /<form[^>]*action="([^"]+)"/.exec(p.html)?.[1];
    if (!acao) throw new Error(`Página sem formulário (status ${p.status})`);
    return acao.replaceAll('&amp;', '&');
  }

  /** Código de autorização, se a última resposta redirecionou para a aplicação. */
  static codigo(p: Pagina): string | null {
    return p.local?.startsWith(RETORNO_WEB) ? new URL(p.local).searchParams.get('code') : null;
  }

  async abrirLogin(): Promise<Pagina> {
    const desafio = createHash('sha256').update(this.verificador).digest('base64url');
    const consulta = new URLSearchParams({
      client_id: 'pep-web',
      redirect_uri: RETORNO_WEB,
      response_type: 'code',
      scope: 'openid',
      code_challenge: desafio,
      code_challenge_method: 'S256',
    });
    return this.ir(`${OIDC}/auth?${consulta.toString()}`);
  }

  enviar(p: Pagina, campos: Record<string, string>): Promise<Pagina> {
    return this.ir(Navegador.acaoDoFormulario(p), campos);
  }

  async trocarCodigo(codigo: string): Promise<Record<string, unknown>> {
    const r = await fetch(`${OIDC}/token`, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: 'pep-web',
        code: codigo,
        redirect_uri: RETORNO_WEB,
        code_verifier: this.verificador,
      }),
    });
    return (await r.json()) as Record<string, unknown>;
  }
}
