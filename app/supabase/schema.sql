-- =====================================================================
-- Sistema CRM T2C · banco real (Supabase / Postgres)
-- AINDA NÃO LIGADO. Hoje o CRM roda com dados no navegador (src/lib/db.ts).
-- Quando for a hora: criar projeto no Supabase > SQL Editor > rodar este arquivo.
--
-- Regra de ouro: toda tabela de dados tem empresa_id e Row Level Security (RLS).
-- O próprio Postgres só devolve e só aceita linhas da empresa de quem está logado.
-- Mesmo que o site tenha um bug, não vaza dado de uma empresa para outra.
-- A matriz de permissões é a mesma de src/lib/perm.ts.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tipos ----------
create type cargo as enum ('dono', 'gerente', 'vendedor');
create type status_contato as enum ('lead', 'cliente', 'inativo');
create type tipo_etapa as enum ('aberta', 'ganho', 'perdido');
create type status_venda as enum ('paga', 'pendente', 'cancelada');
create type status_conversa as enum ('bot', 'aguardando', 'humano', 'encerrada');
create type tipo_movimento as enum ('entrada', 'saida', 'ajuste');

-- ---------- Empresas e pessoas ----------
create table empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  segmento text default '',
  cidade text default '',
  whatsapp text default '',
  plano text not null default 'Essencial',
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- Equipe T2C (admin da plataforma). Não pertence a nenhuma empresa.
create table equipe_t2c (
  user_id uuid primary key references auth.users on delete cascade
);

-- Cada login (auth.users) pertence a UMA empresa.
create table membros (
  user_id uuid primary key references auth.users on delete cascade,
  empresa_id uuid not null references empresas on delete cascade,
  nome text not null,
  email text not null,
  telefone text default '',
  cargo cargo not null default 'vendedor',
  meta_mensal numeric(12,2) not null default 0,
  comissao numeric(5,2) not null default 0,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create index on membros (empresa_id);

-- ---------- Funções de apoio (rodam com privilégio, mas só leem o próprio usuário) ----------
create or replace function minha_empresa() returns uuid
language sql stable security definer set search_path = public as $$
  select m.empresa_id from membros m
  join empresas e on e.id = m.empresa_id
  where m.user_id = auth.uid() and m.ativo and e.ativo
$$;

create or replace function meu_cargo() returns cargo
language sql stable security definer set search_path = public as $$
  select cargo from membros where user_id = auth.uid() and ativo
$$;

create or replace function sou_gestor() returns boolean
language sql stable as $$ select coalesce(meu_cargo() in ('dono', 'gerente'), false) $$;

create or replace function sou_t2c() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from equipe_t2c where user_id = auth.uid())
$$;

-- ---------- Dados da empresa ----------
create table configs (
  empresa_id uuid primary key references empresas on delete cascade,
  origens text[] not null default '{}',
  tags text[] not null default '{}',
  categorias text[] not null default '{}',
  pagamentos text[] not null default '{}',
  motivos_perda text[] not null default '{}'
);

create table contatos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default minha_empresa() references empresas on delete cascade,
  nome text not null,
  telefone text default '',
  email text default '',
  cidade text default '',
  origem text default '',
  status status_contato not null default 'lead',
  tags text[] not null default '{}',
  responsavel_id uuid references membros(user_id) on delete set null,
  interesse text default '',
  resumo_ia text default '',
  observacoes text default '',
  ultimo_contato timestamptz default now(),
  criado_em timestamptz not null default now()
);
create index on contatos (empresa_id, ultimo_contato desc);
create unique index on contatos (empresa_id, telefone) where telefone <> '';

create table funis (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default minha_empresa() references empresas on delete cascade,
  nome text not null,
  criado_em timestamptz not null default now()
);

create table etapas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default minha_empresa() references empresas on delete cascade,
  funil_id uuid not null references funis on delete cascade,
  nome text not null,
  tipo tipo_etapa not null default 'aberta',
  ordem int not null default 0
);

create table negocios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default minha_empresa() references empresas on delete cascade,
  funil_id uuid not null references funis on delete cascade,
  etapa_id uuid not null references etapas,
  titulo text not null,
  contato_id uuid references contatos on delete set null,
  valor numeric(12,2) not null default 0 check (valor >= 0),
  responsavel_id uuid references membros(user_id) on delete set null,
  previsao date,
  origem text default '',
  motivo_perda text default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on negocios (empresa_id, funil_id, etapa_id);

create table produtos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default minha_empresa() references empresas on delete cascade,
  nome text not null,
  sku text default '',
  categoria text default '',
  tipo text not null default 'produto' check (tipo in ('produto', 'servico')),
  preco numeric(12,2) not null default 0 check (preco >= 0),
  custo numeric(12,2) not null default 0 check (custo >= 0),
  estoque int not null default 0,
  estoque_minimo int not null default 0,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table movimentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default minha_empresa() references empresas on delete cascade,
  produto_id uuid not null references produtos on delete cascade,
  tipo tipo_movimento not null,
  quantidade int not null check (quantidade >= 0),
  motivo text default '',
  usuario_id uuid default auth.uid(),
  criado_em timestamptz not null default now()
);

create table vendas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default minha_empresa() references empresas on delete cascade,
  numero int not null,
  contato_id uuid references contatos on delete set null,
  vendedor_id uuid references membros(user_id) on delete set null default auth.uid(),
  desconto numeric(12,2) not null default 0 check (desconto >= 0),
  pagamento text default '',
  canal text default '',
  status status_venda not null default 'paga',
  data date not null default current_date,
  criado_em timestamptz not null default now(),
  unique (empresa_id, numero)
);
create index on vendas (empresa_id, data desc);

create table venda_itens (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default minha_empresa() references empresas on delete cascade,
  venda_id uuid not null references vendas on delete cascade,
  produto_id uuid references produtos on delete set null,
  quantidade int not null check (quantidade > 0),
  preco numeric(12,2) not null check (preco >= 0)
);

create table conversas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default minha_empresa() references empresas on delete cascade,
  contato_id uuid not null references contatos on delete cascade,
  status status_conversa not null default 'bot',
  atendente_id uuid references membros(user_id) on delete set null,
  nao_lidas int not null default 0,
  atualizada_em timestamptz not null default now(),
  criado_em timestamptz not null default now()
);

create table mensagens (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default minha_empresa() references empresas on delete cascade,
  conversa_id uuid not null references conversas on delete cascade,
  de text not null check (de in ('cliente', 'bot', 'atendente')),
  autor_id uuid references membros(user_id) on delete set null,
  texto text not null,
  em timestamptz not null default now()
);
create index on mensagens (conversa_id, em);

create table tarefas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default minha_empresa() references empresas on delete cascade,
  titulo text not null,
  contato_id uuid references contatos on delete set null,
  responsavel_id uuid references membros(user_id) on delete set null default auth.uid(),
  vence date not null default current_date,
  prioridade text not null default 'media' check (prioridade in ('baixa', 'media', 'alta')),
  feita boolean not null default false,
  criado_em timestamptz not null default now()
);

create table auditoria (
  id bigint generated always as identity primary key,
  empresa_id uuid references empresas on delete cascade,
  usuario_id uuid default auth.uid(),
  acao text not null,
  entidade text not null,
  entidade_id uuid,
  resumo text default '',
  criado_em timestamptz not null default now()
);
create index on auditoria (empresa_id, criado_em desc);

-- Chaves de API por empresa (para o n8n gravar SÓ na empresa dela). Guardar só o hash.
create table chaves_api (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas on delete cascade,
  nome text not null,
  hash text not null,
  criado_em timestamptz not null default now(),
  revogada boolean not null default false
);

-- =====================================================================
-- RLS: liga em TODAS as tabelas
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['empresas','equipe_t2c','membros','configs','contatos','funis','etapas','negocios','produtos','movimentos','vendas','venda_itens','conversas','mensagens','tarefas','auditoria','chaves_api']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
  end loop;
end $$;

-- Empresas: cada um vê a sua; dono edita a sua; T2C vê e gerencia todas.
create policy empresa_ler on empresas for select using (id = minha_empresa() or sou_t2c());
create policy empresa_editar on empresas for update using ((id = minha_empresa() and meu_cargo() = 'dono') or sou_t2c()) with check ((id = minha_empresa() and meu_cargo() = 'dono') or sou_t2c());
create policy empresa_criar on empresas for insert with check (sou_t2c());

-- Membros: todos da empresa se veem; gestor gerencia (gerente não mexe em dono).
create policy membros_ler on membros for select using (empresa_id = minha_empresa() or sou_t2c());
create policy membros_criar on membros for insert with check ((empresa_id = minha_empresa() and sou_gestor() and (cargo <> 'dono' or meu_cargo() = 'dono')) or sou_t2c());
create policy membros_editar on membros for update
  using (empresa_id = minha_empresa() and (user_id = auth.uid() or (sou_gestor() and (cargo <> 'dono' or meu_cargo() = 'dono'))))
  with check (empresa_id = minha_empresa());
create policy membros_apagar on membros for delete using (empresa_id = minha_empresa() and sou_gestor() and user_id <> auth.uid() and (cargo <> 'dono' or meu_cargo() = 'dono'));

-- Gerador de políticas para tabelas de dados comuns.
-- dono = coluna que diz "de quem é" a linha (vendedor só edita as dele). null = só gestor edita.
create or replace function _politicas(tabela text, dono text, vendedor_cria boolean) returns void language plpgsql as $$
begin
  execute format('create policy %1$s_ler on %1$I for select using (empresa_id = minha_empresa())', tabela);
  execute format('create policy %1$s_criar on %1$I for insert with check (empresa_id = minha_empresa() and (sou_gestor() or %2$s))', tabela, case when vendedor_cria then 'true' else 'false' end);
  if dono is null then
    execute format('create policy %1$s_editar on %1$I for update using (empresa_id = minha_empresa() and sou_gestor()) with check (empresa_id = minha_empresa())', tabela);
  else
    execute format('create policy %1$s_editar on %1$I for update using (empresa_id = minha_empresa() and (sou_gestor() or %2$I = auth.uid() or %2$I is null)) with check (empresa_id = minha_empresa())', tabela, dono);
  end if;
  execute format('create policy %1$s_apagar on %1$I for delete using (empresa_id = minha_empresa() and sou_gestor())', tabela);
end $$;

select _politicas('contatos', 'responsavel_id', true);
select _politicas('negocios', 'responsavel_id', true);
select _politicas('vendas', 'vendedor_id', true);
select _politicas('venda_itens', null, true);
select _politicas('tarefas', 'responsavel_id', true);
select _politicas('conversas', 'atendente_id', true);
select _politicas('mensagens', null, true);
select _politicas('produtos', null, false);
select _politicas('movimentos', null, false);
select _politicas('funis', null, false);
select _politicas('etapas', null, false);
select _politicas('configs', null, false);
drop function _politicas(text, text, boolean);

-- Vendedor só LÊ os próprios dados. Conversas e mensagens continuam da empresa toda
-- (é o mesmo WhatsApp); o contato de qualquer conversa também aparece, para dar para atender.
drop policy vendas_ler on vendas;
create policy vendas_ler on vendas for select using (empresa_id = minha_empresa() and (sou_gestor() or vendedor_id = auth.uid()));
drop policy venda_itens_ler on venda_itens;
create policy venda_itens_ler on venda_itens for select using (empresa_id = minha_empresa() and (sou_gestor() or exists (select 1 from vendas v where v.id = venda_itens.venda_id and v.vendedor_id = auth.uid())));
drop policy negocios_ler on negocios;
create policy negocios_ler on negocios for select using (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid()));
drop policy tarefas_ler on tarefas;
create policy tarefas_ler on tarefas for select using (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid()));
drop policy movimentos_ler on movimentos;
create policy movimentos_ler on movimentos for select using (empresa_id = minha_empresa() and sou_gestor());
drop policy contatos_ler on contatos;
create policy contatos_ler on contatos for select using (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid() or responsavel_id is null or exists (select 1 from conversas c where c.contato_id = contatos.id)));
-- Vendedor só cria em nome dele.
drop policy vendas_criar on vendas;
create policy vendas_criar on vendas for insert with check (empresa_id = minha_empresa() and (sou_gestor() or vendedor_id = auth.uid()));
drop policy negocios_criar on negocios;
create policy negocios_criar on negocios for insert with check (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid()));
drop policy tarefas_criar on tarefas;
create policy tarefas_criar on tarefas for insert with check (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid()));
drop policy contatos_criar on contatos;
create policy contatos_criar on contatos for insert with check (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid() or responsavel_id is null));

-- Vendedor pode assumir qualquer conversa da empresa (não só as dele).
drop policy conversas_editar on conversas;
create policy conversas_editar on conversas for update using (empresa_id = minha_empresa()) with check (empresa_id = minha_empresa());

-- Auditoria: só gestor lê; ninguém edita ou apaga.
create policy auditoria_ler on auditoria for select using (empresa_id = minha_empresa() and sou_gestor());
create policy auditoria_t2c on auditoria for select using (sou_t2c());

-- Chaves de API: só dono vê.
create policy chaves_dono on chaves_api for all using (empresa_id = minha_empresa() and meu_cargo() = 'dono') with check (empresa_id = minha_empresa() and meu_cargo() = 'dono');

-- equipe_t2c: ninguém lê pela API pública.
create policy t2c_nada on equipe_t2c for select using (false);

-- =====================================================================
-- Gatilhos
-- =====================================================================

-- Estoque: venda baixa e devolve sozinha (vendedor não precisa poder editar produto).
create or replace function estoque_por_item() returns trigger
language plpgsql security definer set search_path = public as $$
declare st status_venda;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    select status into st from vendas where id = old.venda_id;
    if st is distinct from 'cancelada' then
      update produtos set estoque = estoque + old.quantidade where id = old.produto_id and tipo = 'produto' and empresa_id = old.empresa_id;
    end if;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    select status into st from vendas where id = new.venda_id;
    if st is distinct from 'cancelada' then
      update produtos set estoque = estoque - new.quantidade where id = new.produto_id and tipo = 'produto' and empresa_id = new.empresa_id;
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger venda_itens_estoque after insert or update or delete on venda_itens for each row execute function estoque_por_item();

-- Cancelar ou reabrir uma venda devolve ou tira do estoque.
create or replace function estoque_por_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status <> 'cancelada' and new.status = 'cancelada' then
    update produtos p set estoque = p.estoque + i.quantidade from venda_itens i where i.venda_id = new.id and p.id = i.produto_id and p.tipo = 'produto';
  elsif old.status = 'cancelada' and new.status <> 'cancelada' then
    update produtos p set estoque = p.estoque - i.quantidade from venda_itens i where i.venda_id = new.id and p.id = i.produto_id and p.tipo = 'produto';
  end if;
  return new;
end $$;
create trigger vendas_status_estoque after update of status on vendas for each row execute function estoque_por_status();

-- Ninguém muda empresa_id de uma linha depois de criada.
create or replace function trava_empresa() returns trigger language plpgsql as $$
begin
  if new.empresa_id is distinct from old.empresa_id then
    raise exception 'empresa_id não pode mudar';
  end if;
  return new;
end $$;

-- Histórico automático de criar, editar e apagar.
create or replace function registrar_auditoria() returns trigger
language plpgsql security definer set search_path = public as $$
declare linha jsonb := to_jsonb(coalesce(new, old));
begin
  insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, resumo)
  values (
    (linha->>'empresa_id')::uuid,
    auth.uid(),
    case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'editou' else 'apagou' end,
    tg_table_name,
    (linha->>'id')::uuid,
    coalesce(linha->>'nome', linha->>'titulo', '#' || (linha->>'numero'), '')
  );
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['contatos','funis','etapas','negocios','produtos','movimentos','vendas','venda_itens','conversas','mensagens','tarefas','configs','membros']
  loop
    execute format('create trigger %1$s_trava before update on %1$I for each row execute function trava_empresa()', t);
  end loop;
  foreach t in array array['contatos','negocios','produtos','vendas','tarefas','membros','funis']
  loop
    execute format('create trigger %1$s_auditoria after insert or update or delete on %1$I for each row execute function registrar_auditoria()', t);
  end loop;
end $$;

-- =====================================================================
-- Teste rápido de vazamento (rodar no SQL Editor depois de criar 2 empresas de teste):
--   set local role authenticated;
--   set local request.jwt.claims = '{"sub":"<id de um usuário da empresa A>"}';
--   select count(*) from contatos where empresa_id = '<id da empresa B>';  -- tem que dar 0
--   update contatos set nome = 'x' where empresa_id = '<id da empresa B>'; -- tem que mudar 0 linhas
-- =====================================================================
