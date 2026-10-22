// Montagem do prontuário em FHIR R4 (só o R4 base; os perfis da RNDS entram
// com a integração). Funções puras: recebem os dados já lidos e devolvem o
// Bundle. Nada do prontuário é descartado: registro corrigido, CNS desativado
// e atendimento cancelado também saem, com o estado de cada um.
import { createHash } from 'node:crypto';
import { jsonCanonico } from '@pep/dominio';

/**
 * Identificadores e sistemas de código. Provisórios: os OIDs são os do
 * registro HL7 para CPF, CNS e CNES, e os CodeSystem seguem a nomenclatura
 * da RNDS. Conferir com os NamingSystem e CodeSystem vigentes da RNDS quando
 * os perfis entrarem.
 */
export const SISTEMAS = {
  cpf: 'urn:oid:2.16.840.1.113883.13.237',
  cns: 'urn:oid:2.16.840.1.113883.13.236',
  cnes: 'urn:oid:2.16.840.1.113883.13.36',
  CBO: 'http://www.saude.gov.br/fhir/r4/CodeSystem/BRCBO',
  CID10: 'http://www.saude.gov.br/fhir/r4/CodeSystem/BRCID10',
  CIAP2: 'http://www.saude.gov.br/fhir/r4/CodeSystem/BRCIAP2',
  SIGTAP: 'http://www.saude.gov.br/fhir/r4/CodeSystem/BRTabelaSUS',
} as const;

/** Extensões próprias. A base é provisória até o produto ter domínio definitivo. */
const EXTENSAO = 'http://unsus.local/fhir/StructureDefinition/';
export const EXTENSOES = {
  procedencia: `${EXTENSAO}procedencia`,
  fontePagamento: `${EXTENSAO}fonte-pagamento`,
  registradoEm: `${EXTENSAO}registrado-em`,
  hashSha256: `${EXTENSAO}hash-sha256`,
  conteudoIntegro: `${EXTENSAO}conteudo-integro`,
} as const;

type Sistema = 'CID10' | 'CIAP2' | 'SIGTAP';

export interface Descricoes {
  /** Descrição vigente na data do fato, por "SISTEMA:codigo" */
  get(chave: string): string | undefined;
}

export interface Prontuario {
  paciente: {
    id: string;
    nome: string;
    nomeSocial: string | null;
    dataNascimento: string;
    sexo: string;
    cpf: string | null;
    nomeMae: string | null;
    origemSistema: string | null;
    origemId: string | null;
    importadoEm: string | null;
    cns: { numero: string; principal: boolean; criadoEm: string; desativadoEm: string | null }[];
  };
  atendimentos: {
    id: string;
    lotacaoId: string;
    tipo: string;
    fontePagamento: string;
    status: string;
    inicio: string;
    fim: string | null;
    registradoEm: string;
  }[];
  registros: {
    id: string;
    atendimentoId: string;
    autorLotacaoId: string;
    tipo: string;
    conteudo: unknown;
    substituiId: string | null;
    hashSha256: string;
    origemSistema: string | null;
    origemId: string | null;
    importadoEm: string | null;
    criadoEm: string;
    codigos: { sistema: Sistema; codigo: string }[];
    corrigidoPor: string | null;
    integro: boolean;
  }[];
  lotacoes: { id: string; profissionalId: string; estabelecimentoId: string; cbo: string; inicio: string; fim: string | null }[];
  profissionais: {
    id: string;
    nome: string;
    cpf: string;
    cns: string | null;
    conselho: string | null;
    registroConselho: string | null;
    ufConselho: string | null;
  }[];
  estabelecimentos: { id: string; nome: string; cnes: string | null }[];
  descricoes: Descricoes;
}

type Recurso = { resourceType: string; id: string } & Record<string, unknown>;

const ref = (id: string) => ({ reference: `urn:uuid:${id}` });

/**
 * Instante do Postgres ("2026-10-22 01:02:03.123456+00") em ISO 8601 sem
 * perder os microssegundos. Se vier em outro formato, passa pelo Date.
 */
export function instante(valor: string): string {
  const m = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d:\d\d(?:\.\d+)?)([+-]\d\d)(?::?(\d\d))?$/.exec(valor);
  return m ? `${m[1]}T${m[2]}${m[3]}:${m[4] ?? '00'}` : new Date(valor).toISOString();
}

/** UUID derivado (versão 5, RFC 9562) de um nome: o mesmo prontuário exporta sempre os mesmos ids. */
export function uuidDerivado(nome: string): string {
  // Espaço de nomes próprio da exportação (UUID aleatório fixo)
  const espaco = Buffer.from('5d2a6f0e9b3c4e7a8f1d2c3b4a596877', 'hex');
  const b = createHash('sha1').update(espaco).update(nome).digest().subarray(0, 16);
  b[6] = (b[6]! & 0x0f) | 0x50;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function procedencia(r: { origemSistema: string | null; origemId: string | null; importadoEm: string | null }) {
  if (!r.origemSistema) return [];
  return [
    {
      url: EXTENSOES.procedencia,
      extension: [
        { url: 'sistema', valueString: r.origemSistema },
        ...(r.origemId ? [{ url: 'id', valueString: r.origemId }] : []),
        ...(r.importadoEm ? [{ url: 'importadoEm', valueDateTime: instante(r.importadoEm) }] : []),
      ],
    },
  ];
}

const SEXO: Record<string, string> = { M: 'male', F: 'female', I: 'unknown' };

const STATUS_ENCONTRO: Record<string, string> = {
  em_andamento: 'in-progress',
  finalizado: 'finished',
  // Iniciado por engano (D8 de docs/decisoes.md): sai, mas marcado como erro
  cancelado: 'entered-in-error',
};

function paciente(p: Prontuario['paciente']): Recurso {
  const identificadores = [
    ...(p.cpf ? [{ use: 'official', system: SISTEMAS.cpf, value: p.cpf }] : []),
    ...p.cns.map((c) => ({
      use: c.desativadoEm ? 'old' : c.principal ? 'usual' : 'secondary',
      system: SISTEMAS.cns,
      value: c.numero,
      period: { start: instante(c.criadoEm), ...(c.desativadoEm ? { end: instante(c.desativadoEm) } : {}) },
    })),
  ];
  return {
    resourceType: 'Patient',
    id: p.id,
    ...(p.origemSistema ? { extension: procedencia(p) } : {}),
    ...(identificadores.length ? { identifier: identificadores } : {}),
    name: [{ use: 'official', text: p.nome }, ...(p.nomeSocial ? [{ use: 'usual', text: p.nomeSocial }] : [])],
    gender: SEXO[p.sexo] ?? 'unknown',
    birthDate: p.dataNascimento,
    ...(p.nomeMae
      ? {
          contact: [
            {
              relationship: [
                { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-RoleCode', code: 'MTH', display: 'mother' }] },
              ],
              name: { text: p.nomeMae },
            },
          ],
        }
      : {}),
  };
}

function codificacao(sistema: keyof typeof SISTEMAS, codigo: string, descricao: string | undefined) {
  return { system: SISTEMAS[sistema], code: codigo, ...(descricao ? { display: descricao } : {}) };
}

/** Monta o Bundle do tipo collection com o prontuário inteiro do paciente. */
export function montarBundle(dados: Prontuario, agora = new Date()): Recurso {
  const { descricoes } = dados;
  const recursos: Recurso[] = [paciente(dados.paciente)];
  const pacienteRef = ref(dados.paciente.id);
  const lotacoes = new Map(dados.lotacoes.map((l) => [l.id, l]));

  for (const e of dados.estabelecimentos) {
    recursos.push({
      resourceType: 'Organization',
      id: e.id,
      ...(e.cnes ? { identifier: [{ system: SISTEMAS.cnes, value: e.cnes }] } : {}),
      active: true,
      name: e.nome,
    });
  }

  for (const p of dados.profissionais) {
    recursos.push({
      resourceType: 'Practitioner',
      id: p.id,
      identifier: [
        { use: 'official', system: SISTEMAS.cpf, value: p.cpf },
        ...(p.cns ? [{ system: SISTEMAS.cns, value: p.cns }] : []),
      ],
      name: [{ text: p.nome }],
      ...(p.conselho && p.registroConselho
        ? {
            qualification: [
              {
                identifier: [{ value: p.registroConselho }],
                code: { text: [p.conselho, p.ufConselho].filter(Boolean).join('-') },
              },
            ],
          }
        : {}),
    });
  }

  for (const l of dados.lotacoes) {
    recursos.push({
      resourceType: 'PractitionerRole',
      id: l.id,
      period: { start: l.inicio, ...(l.fim ? { end: l.fim } : {}) },
      practitioner: ref(l.profissionalId),
      organization: ref(l.estabelecimentoId),
      code: [{ coding: [codificacao('CBO', l.cbo, descricoes.get(`CBO:${l.cbo}`))] }],
    });
  }

  for (const a of dados.atendimentos) {
    const lotacao = lotacoes.get(a.lotacaoId);
    recursos.push({
      resourceType: 'Encounter',
      id: a.id,
      extension: [
        { url: EXTENSOES.fontePagamento, valueCode: a.fontePagamento },
        { url: EXTENSOES.registradoEm, valueDateTime: instante(a.registradoEm) },
      ],
      status: STATUS_ENCONTRO[a.status] ?? 'unknown',
      class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB', display: 'ambulatory' },
      type: [{ text: a.tipo }],
      subject: pacienteRef,
      participant: [{ individual: ref(a.lotacaoId) }],
      period: { start: instante(a.inicio), ...(a.fim ? { end: instante(a.fim) } : {}) },
      ...(lotacao ? { serviceProvider: ref(lotacao.estabelecimentoId) } : {}),
    });
  }

  const atendimentos = new Map(dados.atendimentos.map((a) => [a.id, a]));
  for (const r of dados.registros) {
    const atend = atendimentos.get(r.atendimentoId);
    const canonico = Buffer.from(jsonCanonico(r.conteudo), 'utf8');
    const eventos = r.codigos.map((c) => ({
      coding: [codificacao(c.sistema, c.codigo, descricoes.get(`${c.sistema}:${c.codigo}`))],
    }));
    recursos.push({
      resourceType: 'DocumentReference',
      id: r.id,
      extension: [
        ...procedencia(r),
        { url: EXTENSOES.hashSha256, valueString: r.hashSha256 },
        { url: EXTENSOES.conteudoIntegro, valueBoolean: r.integro },
      ],
      // Registro corrigido continua no prontuário, como substituído
      status: r.corrigidoPor ? 'superseded' : 'current',
      docStatus: r.substituiId ? 'amended' : 'final',
      type: { text: r.tipo },
      subject: pacienteRef,
      date: instante(r.criadoEm),
      author: [ref(r.autorLotacaoId)],
      ...(r.substituiId ? { relatesTo: [{ code: 'replaces', target: ref(r.substituiId) }] } : {}),
      content: [
        {
          attachment: {
            contentType: 'application/json',
            data: canonico.toString('base64'),
            // Attachment.hash do FHIR é SHA-1; o SHA-256 do registro vai na extensão
            hash: createHash('sha1').update(canonico).digest('base64'),
            creation: instante(r.criadoEm),
          },
        },
      ],
      context: { encounter: [ref(r.atendimentoId)], ...(eventos.length ? { event: eventos } : {}) },
    });

    // Diagnósticos e procedimentos estruturados só da versão vigente do registro
    if (r.corrigidoPor || !atend) continue;
    for (const c of r.codigos) {
      const id = uuidDerivado(`${r.id}:${c.sistema}:${c.codigo}`);
      const codigo = { coding: [codificacao(c.sistema, c.codigo, descricoes.get(`${c.sistema}:${c.codigo}`))] };
      if (c.sistema === 'SIGTAP') {
        recursos.push({
          resourceType: 'Procedure',
          id,
          status: 'completed',
          code: codigo,
          subject: pacienteRef,
          encounter: ref(r.atendimentoId),
          performedDateTime: instante(atend.inicio),
          performer: [{ actor: ref(r.autorLotacaoId) }],
          report: [ref(r.id)],
        });
      } else {
        recursos.push({
          resourceType: 'Condition',
          id,
          category: [
            {
              coding: [
                { system: 'http://terminology.hl7.org/CodeSystem/condition-category', code: 'encounter-diagnosis', display: 'Encounter Diagnosis' },
              ],
            },
          ],
          code: codigo,
          subject: pacienteRef,
          encounter: ref(r.atendimentoId),
          recordedDate: instante(r.criadoEm),
          recorder: ref(r.autorLotacaoId),
          evidence: [{ detail: [ref(r.id)] }],
        });
      }
    }
  }

  return {
    resourceType: 'Bundle',
    id: uuidDerivado(`exportacao:${dados.paciente.id}:${agora.toISOString()}`),
    meta: { lastUpdated: agora.toISOString() },
    type: 'collection',
    timestamp: agora.toISOString(),
    entry: recursos.map((r) => ({ fullUrl: `urn:uuid:${r.id}`, resource: r })),
  };
}
