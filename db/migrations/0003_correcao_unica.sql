-- 0003 — cada registro clínico é corrigido no máximo uma vez.
-- A correção é uma nova linha com substitui_id (regra 2). Para o histórico
-- ser uma linha reta (original → correção → correção da correção), dois
-- registros não podem substituir o mesmo. O índice garante isso mesmo com
-- duas correções simultâneas.
create unique index registro_clinico_substitui_uk on registro_clinico (substitui_id)
  where substitui_id is not null;
