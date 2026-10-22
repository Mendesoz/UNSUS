import { Inject, Injectable } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/index.js';
import { PacienteService } from '../cidadao/index.js';
import { AtendimentoService, RegistroService } from '../clinico/index.js';
import { EstabelecimentoService, LotacaoService, ProfissionalService } from '../nucleo/index.js';
import { type SistemaTerminologia, TerminologiaService } from '../terminologia/index.js';
import { montarBundle } from './fhir.js';

/** Dia (AAAA-MM-DD) em que um instante caiu, no fuso de São Paulo. */
const diaEmSaoPaulo = (instante: string) => new Date(instante).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

/**
 * Exportação do prontuário inteiro do paciente em FHIR R4 (a tese da
 * portabilidade). Lê tudo pelos serviços dos outros módulos e grava uma
 * linha "exportar" em log_acesso.
 */
@Injectable()
export class ExportacaoService {
  constructor(
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
    @Inject(PacienteService) private readonly pacientes: PacienteService,
    @Inject(AtendimentoService) private readonly atendimentos: AtendimentoService,
    @Inject(RegistroService) private readonly registros: RegistroService,
    @Inject(LotacaoService) private readonly lotacoes: LotacaoService,
    @Inject(ProfissionalService) private readonly profissionais: ProfissionalService,
    @Inject(EstabelecimentoService) private readonly estabelecimentos: EstabelecimentoService,
    @Inject(TerminologiaService) private readonly terminologias: TerminologiaService,
  ) {}

  async prontuarioFhir(pacienteId: string) {
    const paciente = await this.pacientes.paraExportacao(pacienteId);
    const atendimentos = await this.atendimentos.todosDoPaciente(pacienteId);
    const registros = await this.registros.deAtendimentos(atendimentos.map((a) => a.id));

    const idsLotacao = [...new Set([...atendimentos.map((a) => a.lotacaoId), ...registros.map((r) => r.autorLotacaoId)])];
    const lotacoes = await this.lotacoes.porIds(idsLotacao);
    const profissionais = await this.profissionais.porIds([...new Set(lotacoes.map((l) => l.profissionalId))]);
    const estabelecimentos = await this.estabelecimentos.porIds([...new Set(lotacoes.map((l) => l.estabelecimentoId))]);

    // Descrições pela tabela vigente na data do fato: CBO no início da
    // lotação, códigos clínicos no dia do atendimento
    const descricoes = new Map<string, string>();
    const descrever = async (sistema: SistemaTerminologia, codigo: string, dia: string) => {
      const chave = `${sistema}:${codigo}`;
      if (descricoes.has(chave)) return;
      const vigente = await this.terminologias.vigente(sistema, codigo, dia);
      if (vigente) descricoes.set(chave, vigente.descricao);
    };
    for (const l of lotacoes) await descrever('CBO', l.cbo, l.inicio);
    const inicioDe = new Map(atendimentos.map((a) => [a.id, a.inicio]));
    for (const r of registros) {
      const dia = diaEmSaoPaulo(inicioDe.get(r.atendimentoId)!);
      for (const c of r.codigos) await descrever(c.sistema as SistemaTerminologia, c.codigo, dia);
    }

    await this.auditoria.registrar({ acao: 'exportar', recurso: 'prontuario_fhir', pacienteId });
    return montarBundle({
      paciente,
      atendimentos,
      registros: registros.map((r) => ({ ...r, codigos: r.codigos as { sistema: 'CID10' | 'CIAP2' | 'SIGTAP'; codigo: string }[] })),
      lotacoes,
      profissionais,
      estabelecimentos,
      descricoes,
    });
  }
}
