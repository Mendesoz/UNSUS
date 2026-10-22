// URLs canônicas da exportação FHIR, todas num ponto só. Nenhum outro arquivo
// escreve URL de sistema, identificador ou extensão.

/**
 * Base das URLs canônicas próprias (extensões). Provisória até o produto ter
 * domínio registrado: quando tiver, a troca é só esta linha.
 */
export const BASE_CANONICA = 'http://unsus.local/fhir';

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

/** Sistemas do próprio HL7 usados na exportação. */
export const SISTEMAS_HL7 = {
  papel: 'http://terminology.hl7.org/CodeSystem/v3-RoleCode',
  classeEncontro: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
  categoriaCondicao: 'http://terminology.hl7.org/CodeSystem/condition-category',
} as const;

const extensao = (nome: string) => `${BASE_CANONICA}/StructureDefinition/${nome}`;

/** Extensões próprias, ainda sem StructureDefinition publicada. */
export const EXTENSOES = {
  procedencia: extensao('procedencia'),
  fontePagamento: extensao('fonte-pagamento'),
  registradoEm: extensao('registrado-em'),
  hashSha256: extensao('hash-sha256'),
  conteudoIntegro: extensao('conteudo-integro'),
} as const;
