-- Dados SINTÉTICOS para desenvolvimento. Nunca coloque dados reais aqui.
-- Os CPFs e CNS são propositalmente inválidos para não coincidir com pessoas reais.
-- Roda como dono do banco (ignora RLS) e é idempotente.

insert into tenant (id, nome, tipo) values
  ('a0000000-0000-0000-0000-00000000000a', 'Clínica Exemplo', 'clinica'),
  ('b0000000-0000-0000-0000-00000000000b', 'Município Exemplo', 'municipio')
on conflict (id) do nothing;

insert into estabelecimento (id, tenant_id, cnes, nome) values
  ('e0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', null,      'Clínica Exemplo — Matriz'),
  ('e0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-00000000000b', '0000001', 'UBS Exemplo Centro')
on conflict (id) do nothing;

insert into equipe (id, tenant_id, estabelecimento_id, ine, tipo) values
  ('c0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-00000000000b',
   'e0000000-0000-0000-0000-00000000000b', '0000000001', 'eSF')
on conflict (id) do nothing;

insert into profissional (id, tenant_id, cpf, nome, conselho, registro_conselho, uf_conselho) values
  ('f0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', '00000000001', 'Dra. Exemplo Clínica', 'CRM', '000001', 'SP'),
  ('f0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-00000000000b', '00000000002', 'Enf. Exemplo UBS',     'COREN', '000002', 'SP')
on conflict (id) do nothing;

insert into lotacao (id, tenant_id, profissional_id, estabelecimento_id, equipe_id, cbo, inicio) values
  ('10000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a',
   'f0000000-0000-0000-0000-00000000000a', 'e0000000-0000-0000-0000-00000000000a', null, '225125', '2026-01-01'),
  ('10000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-00000000000b',
   'f0000000-0000-0000-0000-00000000000b', 'e0000000-0000-0000-0000-00000000000b',
   'c0000000-0000-0000-0000-00000000000b', '223505', '2026-01-01')
on conflict (id) do nothing;

insert into paciente (id, tenant_id, nome, data_nascimento, sexo) values
  ('20000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000000a', 'Paciente Sintético Um',   '1985-03-10', 'F'),
  ('20000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-00000000000a', 'Paciente Sintético Dois', '1972-11-22', 'M'),
  ('20000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-00000000000b', 'Paciente Sintético Três', '2010-07-01', 'F')
on conflict (id) do nothing;
