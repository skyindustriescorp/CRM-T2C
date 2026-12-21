-- Teste de vazamento entre empresas para rodar num Postgres de teste DEPOIS do schema.sql (não rodar em produção: cria dados falsos).
\set ON_ERROR_STOP 0
grant usage on schema public to authenticated;
grant all on all tables in schema public to authenticated;
grant all on all sequences in schema public to authenticated;
insert into auth.users values ('aaaaaaaa-0000-0000-0000-000000000001'),('aaaaaaaa-0000-0000-0000-000000000002'),('bbbbbbbb-0000-0000-0000-000000000001');
insert into empresas (id,nome) values ('a0000000-0000-0000-0000-000000000000','A'),('b0000000-0000-0000-0000-000000000000','B');
insert into membros values ('aaaaaaaa-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000000','Dono A','a@a','', 'dono'),('aaaaaaaa-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000000','Vend A','v@a','', 'vendedor'),('bbbbbbbb-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000000','Dono B','b@b','', 'dono');
insert into contatos (empresa_id,nome,responsavel_id) values ('a0000000-0000-0000-0000-000000000000','Cliente A','aaaaaaaa-0000-0000-0000-000000000001'),('b0000000-0000-0000-0000-000000000000','Cliente B','bbbbbbbb-0000-0000-0000-000000000001');
insert into produtos (empresa_id,nome,estoque) values ('a0000000-0000-0000-0000-000000000000','Prod A',10);
set role authenticated;
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}';
select 'dono A ve contatos:' t, count(*) from contatos;
select 'dono A ve contatos de B:' t, count(*) from contatos where empresa_id='b0000000-0000-0000-0000-000000000000';
update contatos set nome='x' where empresa_id='b0000000-0000-0000-0000-000000000000';
insert into contatos (empresa_id,nome) values ('b0000000-0000-0000-0000-000000000000','invasor');
insert into contatos (nome) values ('novo A');
select 'empresa do novo:' t, empresa_id from contatos where nome='novo A';
update contatos set empresa_id='b0000000-0000-0000-0000-000000000000' where nome='novo A';
-- venda baixa estoque
insert into vendas (numero) values (1);
insert into venda_itens (venda_id, produto_id, quantidade, preco) select id, (select id from produtos limit 1), 3, 10 from vendas;
select 'estoque apos venda (7):' t, estoque from produtos;
update vendas set status='cancelada';
select 'estoque apos cancelar (10):' t, estoque from produtos;
set request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000002"}';
delete from contatos;
select 'vendedor nao apagou (2):' t, count(*) from contatos;
update contatos set nome='y' where nome='Cliente A';
select 'vendedor nao editou de outro:' t, nome from contatos where nome in ('Cliente A','y');
update produtos set preco=1;
select 'vendedor nao mexeu preco (0):' t, preco from produtos;
set request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000001"}';
select 'dono B ve (1):' t, count(*) from contatos;
select 'B auditoria ve A? (0):' t, count(*) from auditoria where empresa_id='a0000000-0000-0000-0000-000000000000';
