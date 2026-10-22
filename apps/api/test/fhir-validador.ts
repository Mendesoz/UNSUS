// Cliente do validador oficial do HL7 (serviço fhir-validador do compose).
// Valida contra o FHIR R4 base; os perfis da RNDS entram com a integração.

export const URL_VALIDADOR = process.env.PEP_FHIR_VALIDADOR ?? 'http://127.0.0.1:3500';

export interface Problema {
  nivel: string;
  local: string;
  mensagem: string;
}

interface RespostaValidador {
  outcomes?: { issues?: { level?: string; location?: string; message?: string }[] }[];
}

/** Valida um recurso FHIR R4 e devolve todos os problemas apontados (erros, avisos e informações). */
export async function validarFhir(recurso: unknown): Promise<Problema[]> {
  const corpo = {
    cliContext: {
      sv: '4.0.1',
      locale: 'en',
      // Extensões próprias (procedência, fonte de pagamento, hash) ainda sem
      // StructureDefinition publicada
      extensions: ['any'],
    },
    filesToValidate: [{ fileName: 'prontuario.json', fileContent: JSON.stringify(recurso), fileType: 'json' }],
  };
  const resposta = await fetch(`${URL_VALIDADOR}/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(corpo),
  });
  const texto = await resposta.text();
  if (!resposta.ok) throw new Error(`Validador respondeu ${resposta.status}: ${texto.slice(0, 500)}`);
  const json = JSON.parse(texto) as RespostaValidador;
  if (!json.outcomes?.length) throw new Error(`Resposta inesperada do validador: ${texto.slice(0, 500)}`);
  return json.outcomes.flatMap((o) =>
    (o.issues ?? []).map((i) => ({ nivel: i.level ?? '?', local: i.location ?? '', mensagem: i.message ?? '' })),
  );
}

/** Erros e falhas fatais: o que faz o recurso ser inválido. */
export const erros = (problemas: Problema[]) => problemas.filter((p) => p.nivel === 'ERROR' || p.nivel === 'FATAL');
