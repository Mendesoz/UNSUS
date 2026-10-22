-- 0005 — finalizar e cancelar atendimento (decisões D8 e D11 de docs/decisoes.md).
-- Cancelado = iniciado por engano: só sem nenhum registro clínico, com
-- motivo, e não conta como produção. Com registro, não cancela: finaliza e
-- corrige por adendo. O banco garante isso mesmo com registro e cancelamento
-- chegando ao mesmo tempo.

alter table atendimento
  add column cancelado_em         timestamptz,
  add column motivo_cancelamento  text;

-- Cada status com os campos que ele exige
alter table atendimento add constraint atendimento_status_campos_ck check (
  case status
    when 'em_andamento' then fim is null and cancelado_em is null
    when 'finalizado'   then fim is not null and cancelado_em is null
    when 'cancelado'    then cancelado_em is not null and motivo_cancelamento is not null
  end
);

-- Cancelar: só sem registro clínico, e cancelado não volta atrás.
-- O UPDATE já trava a linha do atendimento; a inserção de registro (abaixo)
-- espera essa trava, então os dois nunca passam juntos.
create function conferir_cancelamento_atendimento() returns trigger
language plpgsql as $$
begin
  if old.status = 'cancelado' and new.status <> 'cancelado' then
    raise exception 'Atendimento cancelado não muda de status'
      using errcode = 'check_violation', constraint = 'atendimento_cancelado_final';
  end if;
  if new.status = 'cancelado' and old.status <> 'cancelado'
     and exists (select 1 from registro_clinico where atendimento_id = new.id) then
    raise exception 'Atendimento com registro clínico não pode ser cancelado: finalize e corrija por adendo'
      using errcode = 'check_violation', constraint = 'atendimento_cancelado_sem_registro';
  end if;
  return new;
end;
$$;

create trigger atendimento_cancelamento
  before update of status on atendimento
  for each row execute function conferir_cancelamento_atendimento();

-- Registro clínico não entra em atendimento cancelado. O FOR SHARE trava a
-- linha do atendimento contra um cancelamento simultâneo até o fim da transação.
create function conferir_atendimento_do_registro() returns trigger
language plpgsql as $$
declare
  situacao text;
begin
  select status into situacao from atendimento where id = new.atendimento_id for share;
  if situacao = 'cancelado' then
    raise exception 'Atendimento cancelado não recebe registro clínico'
      using errcode = 'check_violation', constraint = 'registro_clinico_atendimento_ativo';
  end if;
  return new;
end;
$$;

create trigger registro_clinico_atendimento_ativo
  before insert on registro_clinico
  for each row execute function conferir_atendimento_do_registro();
