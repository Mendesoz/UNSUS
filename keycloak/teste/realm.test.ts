// O realm "pep" exige senha e OTP de todo usuário, e os tokens dizem isso
// (amr) e são emitidos para a API (aud). Integração com o Keycloak do compose.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  apagarUsuarios,
  criarUsuarios,
  lerToken,
  loginDireto,
  Navegador,
  totp,
  type UsuarioSintetico,
} from './keycloak.js';

// Um usuário por cenário: falhas seguidas no mesmo usuário disparam o bloqueio
// por força bruta, e um código OTP aceito não pode ser reusado.
let u: Record<
  'diretoOk' | 'otpErrado' | 'semCodigo' | 'semOtp' | 'webDireto' | 'navegadorOk' | 'navegadorSemOtp',
  UsuarioSintetico
>;

beforeAll(async () => {
  const [diretoOk, otpErrado, semCodigo, semOtp, webDireto, navegadorOk, navegadorSemOtp] = await criarUsuarios([
    { nome: 'direto-ok', comOtp: true },
    { nome: 'otp-errado', comOtp: true },
    { nome: 'sem-codigo', comOtp: true },
    { nome: 'sem-otp', comOtp: false },
    { nome: 'web-direto', comOtp: true },
    { nome: 'navegador-ok', comOtp: true },
    { nome: 'navegador-sem-otp', comOtp: false },
  ]);
  u = { diretoOk: diretoOk!, otpErrado: otpErrado!, semCodigo: semCodigo!, semOtp: semOtp!, webDireto: webDireto!,
    navegadorOk: navegadorOk!, navegadorSemOtp: navegadorSemOtp! };
});

afterAll(async () => {
  if (u) await apagarUsuarios(Object.values(u));
});

describe('login direto (cliente de teste)', () => {
  it('com senha e OTP: token para a API, com amr pwd + otp', async () => {
    const r = await loginDireto(u.diretoOk, { otp: totp(u.diretoOk.segredoOtp!) });
    expect(r.status).toBe(200);
    const token = lerToken(r.corpo.access_token as string);
    expect(token.amr).toEqual(expect.arrayContaining(['pwd', 'otp']));
    expect(token.aud).toContain('pep-api');
  });

  it('com OTP errado: sem token', async () => {
    const r = await loginDireto(u.otpErrado, { otp: totp(randomBytes(20).toString('hex')) });
    expect(r.corpo.access_token).toBeUndefined();
    expect(r.status).toBe(401);
  });

  it('sem enviar o OTP: sem token', async () => {
    const r = await loginDireto(u.semCodigo);
    expect(r.corpo.access_token).toBeUndefined();
    expect(r.status).toBe(401);
  });

  it('usuário sem OTP configurado: sem token', async () => {
    // O Keycloak responde 500 aqui (o fluxo exige OTP e o login direto não
    // consegue mandar configurar). O que importa é não emitir token.
    const r = await loginDireto(u.semOtp);
    expect(r.corpo.access_token).toBeUndefined();
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

  it('o cliente da web não aceita login direto', async () => {
    const r = await loginDireto(u.webDireto, { otp: totp(u.webDireto.segredoOtp!), cliente: 'pep-web' });
    expect(r.corpo.access_token).toBeUndefined();
    expect(r.corpo.error).toBe('unauthorized_client');
  });
});

describe('login pelo navegador (pep-web, PKCE)', () => {
  it('pede o OTP depois da senha e só então emite o código', async () => {
    const nav = new Navegador();
    const aposSenha = await nav.enviar(await nav.abrirLogin(), { username: u.navegadorOk.username, password: u.navegadorOk.senha });
    expect(Navegador.codigo(aposSenha)).toBeNull();
    expect(aposSenha.html).toMatch(/name="otp"/);

    // Uma pessoa leva alguns segundos para digitar o código; o amr precisa
    // continuar dizendo que a senha foi conferida
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const aposOtp = await nav.enviar(aposSenha, { otp: totp(u.navegadorOk.segredoOtp!) });
    const codigo = Navegador.codigo(aposOtp);
    expect(codigo).toBeTruthy();

    const tokens = await nav.trocarCodigo(codigo!);
    const token = lerToken(tokens.access_token as string);
    expect(token.amr).toEqual(expect.arrayContaining(['pwd', 'otp']));
    expect(token.aud).toContain('pep-api');
    expect(token.azp).toBe('pep-web');
  });

  it('usuário sem OTP é levado a configurar e não recebe código', async () => {
    const nav = new Navegador();
    const aposSenha = await nav.enviar(await nav.abrirLogin(), {
      username: u.navegadorSemOtp.username,
      password: u.navegadorSemOtp.senha,
    });
    expect(Navegador.codigo(aposSenha)).toBeNull();
    expect(aposSenha.html).toContain('execution=CONFIGURE_TOTP');
  });
});
