export interface Configuracao {
  porta: number;
  /** Interface de rede; local por padrão, como as portas do compose */
  host: string;
  banco: { host: string; port: number; database: string; user: string; password: string };
  oidc: {
    /** Emissor (iss) esperado nos tokens; as chaves vêm de <emissor>/protocol/openid-connect/certs */
    emissor: string;
    /** Audiência (aud) que o token precisa ter */
    audiencia: string;
  };
}

/** Lê a configuração do ambiente e falha na subida se faltar algo obrigatório. */
export function lerConfiguracao(env: NodeJS.ProcessEnv = process.env): Configuracao {
  const senha = env.PEP_APP_PASSWORD;
  if (!senha) throw new Error('Configuração: defina PEP_APP_PASSWORD (senha do papel pep_app)');
  return {
    porta: Number(env.PORTA ?? 3001),
    host: env.HOST ?? '127.0.0.1',
    banco: {
      host: env.PGHOST ?? 'localhost',
      port: Number(env.POSTGRES_PORT ?? 5432),
      database: env.PEP_BANCO ?? 'pep',
      // A aplicação conecta sempre com o papel sem BYPASSRLS
      user: 'pep_app',
      password: senha,
    },
    oidc: {
      emissor: env.OIDC_EMISSOR ?? 'http://localhost:8080/realms/pep',
      audiencia: env.OIDC_AUDIENCIA ?? 'pep-api',
    },
  };
}
