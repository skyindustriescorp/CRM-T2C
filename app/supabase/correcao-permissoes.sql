-- Rode este arquivo UMA vez no SQL Editor se você já tinha rodado o schema.sql antes de 01/01/2027, 16h.

-- ---------- Acesso às tabelas ----------
-- Projetos novos do Supabase não liberam as tabelas sozinhos. Quem está logado pode tentar ler e gravar;
-- as regras acima (RLS) decidem linha por linha. Sem login: nada, só a função empresa_publica.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role; -- a função do servidor (cadastro de pessoas)
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;
grant execute on function minha_empresa(), meu_cargo(), sou_gestor(), sou_t2c() to authenticated;
