-- =====================================================================
-- Sistema CRM T2C · banco de verdade (Supabase / Postgres) · versão 2
--
-- Como ligar: Supabase > SQL Editor > colar e rodar este arquivo inteiro (uma vez, em projeto novo).
-- Depois: rodar supabase/primeiro-admin.sql para criar a conta da equipe T2C.
--
-- Regra de ouro: toda tabela de dados tem empresa_id e Row Level Security (RLS).
-- O próprio Postgres só devolve e só aceita linhas da empresa de quem está logado.
-- Mesmo que o site tenha um bug, não vaza dado de uma empresa para outra.
-- A matriz de permissões é a mesma de src/lib/perm.ts (testada em supabase/teste-rls.sql).
--
-- As colunas têm os mesmos nomes dos campos do aplicativo (empresaId -> empresa_id).
-- Listas pequenas que vivem junto do registro (etapas do funil, itens da venda,
-- mensagens da conversa, tags) ficam em jsonb.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Empresas e pessoas ----------
create table empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) > 0),
  -- pedaço do endereço: dominio.com/slug
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 40),
  segmento text not null default '',
  cidade text not null default '',
  plano text not null default 'Essencial' check (plano in ('Essencial', 'Profissional', 'Completo')),
  ativo boolean not null default true,
  whatsapp text not null default '',
  criado_em timestamptz not null default now()
);

-- Perfil de cada login (auth.users). empresa_id nulo = equipe T2C (cargo admin).
-- Criar, apagar, trocar e-mail ou senha de outra pessoa: só pela função do servidor (functions/usuarios).
create table usuarios (
  id uuid primary key references auth.users on delete cascade,
  empresa_id uuid references empresas on delete cascade,
  nome text not null,
  email text not null unique,
  cargo text not null check (cargo in ('admin', 'dono', 'gerente', 'vendedor')),
  telefone text not null default '',
  meta_mensal numeric(12,2) not null default 0,
  comissao numeric(5,2) not null default 0,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  check ((cargo = 'admin') = (empresa_id is null))
);
create index on usuarios (empresa_id);

-- Empresa que a equipe T2C abriu em modo suporte (uma por vez).
create table suporte (
  user_id uuid primary key references usuarios on delete cascade,
  empresa_id uuid not null references empresas on delete cascade,
  aberto_em timestamptz not null default now()
);

-- ---------- Quem sou eu (rodam com privilégio, mas só leem o próprio usuário) ----------
create or replace function sou_t2c() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where id = auth.uid() and cargo = 'admin' and ativo)
$$;

create or replace function minha_empresa() returns uuid
language sql stable security definer set search_path = public as $$
  select case
    when u.cargo = 'admin' then (select s.empresa_id from suporte s where s.user_id = u.id)
    else (select e.id from empresas e where e.id = u.empresa_id and e.ativo)
  end
  from usuarios u where u.id = auth.uid() and u.ativo
$$;

-- Cargo dentro da empresa aberta. A equipe T2C em modo suporte age como dono (igual ao aplicativo).
create or replace function meu_cargo() returns text
language sql stable security definer set search_path = public as $$
  select case when u.cargo = 'admin' then case when exists (select 1 from suporte s where s.user_id = u.id) then 'dono' else 'admin' end else u.cargo end
  from usuarios u where u.id = auth.uid() and u.ativo
$$;

create or replace function sou_gestor() returns boolean
language sql stable as $$ select coalesce(meu_cargo() in ('dono', 'gerente'), false) $$;

-- ---------- Dados da empresa ----------
create table configs (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null unique references empresas on delete cascade,
  origens jsonb not null default '[]',
  tags jsonb not null default '[]',
  categorias jsonb not null default '[]',
  pagamentos jsonb not null default '[]',
  motivos_perda jsonb not null default '[]',
  inicio_feito boolean not null default false,
  criado_em timestamptz not null default now()
);

create table contatos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas on delete cascade,
  nome text not null,
  telefone text not null default '',
  email text not null default '',
  cidade text not null default '',
  origem text not null default '',
  status text not null default 'lead' check (status in ('lead', 'cliente', 'inativo')),
  tags jsonb not null default '[]',
  responsavel_id uuid references usuarios on delete set null,
  interesse text not null default '',
  resumo_ia text not null default '',
  observacoes text not null default '',
  importado boolean not null default false,
  ultimo_contato timestamptz not null default now(),
  criado_em timestamptz not null default now()
);
create index on contatos (empresa_id, ultimo_contato desc);

create table funis (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas on delete cascade,
  nome text not null,
  etapas jsonb not null default '[]', -- [{id, nome, tipo: aberta|ganho|perdido}]
  criado_em timestamptz not null default now()
);

create table negocios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas on delete cascade,
  funil_id uuid not null references funis on delete cascade,
  etapa_id text not null,
  titulo text not null,
  contato_id uuid references contatos on delete set null,
  valor numeric(12,2) not null default 0,
  responsavel_id uuid references usuarios on delete set null,
  previsao date,
  origem text not null default '',
  motivo_perda text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on negocios (empresa_id, funil_id);

create table produtos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas on delete cascade,
  nome text not null,
  sku text not null default '',
  categoria text not null default '',
  tipo text not null default 'produto' check (tipo in ('produto', 'servico')),
  preco numeric(12,2) not null default 0,
  custo numeric(12,2) not null default 0,
  estoque numeric(12,2) not null default 0,
  estoque_minimo numeric(12,2) not null default 0,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create index on produtos (empresa_id);

create table movimentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas on delete cascade,
  produto_id uuid not null references produtos on delete cascade,
  tipo text not null check (tipo in ('entrada', 'saida', 'ajuste')),
  quantidade numeric(12,2) not null,
  motivo text not null default '',
  usuario_id uuid references usuarios on delete set null,
  criado_em timestamptz not null default now()
);
create index on movimentos (empresa_id, produto_id);

create table vendas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas on delete cascade,
  numero integer not null,
  contato_id uuid references contatos on delete set null,
  vendedor_id uuid references usuarios on delete set null,
  itens jsonb not null default '[]', -- [{produtoId, quantidade, preco}]
  desconto numeric(12,2) not null default 0,
  pagamento text not null default '',
  canal text not null default '',
  status text not null default 'paga' check (status in ('paga', 'pendente', 'cancelada')),
  data date not null default current_date,
  criado_em timestamptz not null default now()
);
create index on vendas (empresa_id, data desc);

create table conversas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas on delete cascade,
  contato_id uuid not null references contatos on delete cascade,
  status text not null default 'bot' check (status in ('bot', 'aguardando', 'humano', 'encerrada')),
  atendente_id uuid references usuarios on delete set null,
  nao_lidas integer not null default 0,
  mensagens jsonb not null default '[]', -- [{id, de: cliente|bot|atendente, autorId, texto, em}]
  atualizada_em timestamptz not null default now(),
  criado_em timestamptz not null default now()
);
create index on conversas (empresa_id, atualizada_em desc);

create table tarefas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas on delete cascade,
  titulo text not null,
  contato_id uuid references contatos on delete set null,
  responsavel_id uuid references usuarios on delete set null,
  vence date not null default current_date,
  prioridade text not null default 'media' check (prioridade in ('baixa', 'media', 'alta')),
  feita boolean not null default false,
  criado_em timestamptz not null default now()
);
create index on tarefas (empresa_id, vence);

create table auditoria (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references empresas on delete cascade,
  usuario_id uuid references usuarios on delete set null,
  acao text not null check (acao in ('criou', 'editou', 'apagou', 'entrou', 'exportou', 'importou', 'restaurou')),
  entidade text not null,
  entidade_id text,
  resumo text not null default '',
  criado_em timestamptz not null default now()
);
create index on auditoria (empresa_id, criado_em desc);

-- ---------- Row Level Security ----------
alter table empresas enable row level security;
alter table usuarios enable row level security;
alter table suporte enable row level security;
alter table configs enable row level security;
alter table contatos enable row level security;
alter table funis enable row level security;
alter table negocios enable row level security;
alter table produtos enable row level security;
alter table movimentos enable row level security;
alter table vendas enable row level security;
alter table conversas enable row level security;
alter table tarefas enable row level security;
alter table auditoria enable row level security;

-- Empresas: cada um vê a sua; só a T2C cria e apaga; o dono edita nome, segmento, cidade e WhatsApp.
create policy empresas_ler on empresas for select using (id = minha_empresa() or sou_t2c());
create policy empresas_criar on empresas for insert with check (sou_t2c());
create policy empresas_editar on empresas for update using (sou_t2c() or (id = minha_empresa() and meu_cargo() = 'dono')) with check (sou_t2c() or (id = minha_empresa() and meu_cargo() = 'dono'));
create policy empresas_apagar on empresas for delete using (sou_t2c());

-- Pessoas: vê a equipe da empresa aberta (a T2C vê todas). Criar e apagar só pela função do servidor.
create policy usuarios_ler on usuarios for select using (id = auth.uid() or empresa_id = minha_empresa() or sou_t2c());
create policy usuarios_editar on usuarios for update
  using (
    sou_t2c()
    or id = auth.uid()
    or (empresa_id = minha_empresa() and meu_cargo() = 'dono')
    or (empresa_id = minha_empresa() and meu_cargo() = 'gerente' and cargo <> 'dono')
  )
  with check (
    sou_t2c()
    or id = auth.uid()
    or (empresa_id = minha_empresa() and meu_cargo() = 'dono' and cargo <> 'admin')
    or (empresa_id = minha_empresa() and meu_cargo() = 'gerente' and cargo in ('gerente', 'vendedor'))
  );

create policy suporte_ler on suporte for select using (user_id = auth.uid());

-- Dados: só da empresa aberta. Vendedor vê só o que é dele; conversa é de todos (é o mesmo WhatsApp).
-- ler
create policy configs_ler on configs for select using (empresa_id = minha_empresa());
create policy funis_ler on funis for select using (empresa_id = minha_empresa());
create policy produtos_ler on produtos for select using (empresa_id = minha_empresa());
create policy conversas_ler on conversas for select using (empresa_id = minha_empresa());
create policy movimentos_ler on movimentos for select using (empresa_id = minha_empresa() and sou_gestor());
create policy vendas_ler on vendas for select using (empresa_id = minha_empresa() and (sou_gestor() or vendedor_id = auth.uid()));
create policy negocios_ler on negocios for select using (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid()));
create policy tarefas_ler on tarefas for select using (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid()));
create policy contatos_ler on contatos for select using (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid() or responsavel_id is null or exists (select 1 from conversas c where c.contato_id = contatos.id and c.empresa_id = contatos.empresa_id)));
create policy auditoria_ler on auditoria for select using ((empresa_id = minha_empresa() and sou_gestor()) or sou_t2c());

-- criar (a T2C cria o funil e as listas padrão de uma empresa nova)
create policy configs_criar on configs for insert with check ((empresa_id = minha_empresa() and sou_gestor()) or sou_t2c());
create policy funis_criar on funis for insert with check ((empresa_id = minha_empresa() and sou_gestor()) or sou_t2c());
create policy produtos_criar on produtos for insert with check (empresa_id = minha_empresa() and sou_gestor());
create policy movimentos_criar on movimentos for insert with check (empresa_id = minha_empresa() and sou_gestor());
create policy conversas_criar on conversas for insert with check (empresa_id = minha_empresa());
create policy vendas_criar on vendas for insert with check (empresa_id = minha_empresa() and (sou_gestor() or vendedor_id = auth.uid()));
create policy negocios_criar on negocios for insert with check (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid()));
create policy tarefas_criar on tarefas for insert with check (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid()));
create policy contatos_criar on contatos for insert with check (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid() or responsavel_id is null));
create policy auditoria_criar on auditoria for insert with check (usuario_id = auth.uid() and (empresa_id = minha_empresa() or sou_t2c()));

-- editar (empresa_id nunca muda: ver trava_empresa)
create policy configs_editar on configs for update using (empresa_id = minha_empresa() and sou_gestor());
create policy funis_editar on funis for update using (empresa_id = minha_empresa() and sou_gestor());
create policy produtos_editar on produtos for update using (empresa_id = minha_empresa() and sou_gestor());
create policy movimentos_editar on movimentos for update using (empresa_id = minha_empresa() and sou_gestor());
create policy conversas_editar on conversas for update using (empresa_id = minha_empresa());
create policy vendas_editar on vendas for update using (empresa_id = minha_empresa() and (sou_gestor() or vendedor_id = auth.uid() or vendedor_id is null)) with check (empresa_id = minha_empresa() and (sou_gestor() or vendedor_id = auth.uid()));
create policy negocios_editar on negocios for update using (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid() or responsavel_id is null)) with check (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid()));
create policy tarefas_editar on tarefas for update using (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid() or responsavel_id is null)) with check (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid()));
create policy contatos_editar on contatos for update using (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid() or responsavel_id is null)) with check (empresa_id = minha_empresa() and (sou_gestor() or responsavel_id = auth.uid() or responsavel_id is null));

-- apagar: só dono e gerente
create policy configs_apagar on configs for delete using (empresa_id = minha_empresa() and sou_gestor());
create policy funis_apagar on funis for delete using (empresa_id = minha_empresa() and sou_gestor());
create policy produtos_apagar on produtos for delete using (empresa_id = minha_empresa() and sou_gestor());
create policy movimentos_apagar on movimentos for delete using (empresa_id = minha_empresa() and sou_gestor());
create policy conversas_apagar on conversas for delete using (empresa_id = minha_empresa() and sou_gestor());
create policy vendas_apagar on vendas for delete using (empresa_id = minha_empresa() and sou_gestor());
create policy negocios_apagar on negocios for delete using (empresa_id = minha_empresa() and sou_gestor());
create policy tarefas_apagar on tarefas for delete using (empresa_id = minha_empresa() and sou_gestor());
create policy contatos_apagar on contatos for delete using (empresa_id = minha_empresa() and sou_gestor());

-- ---------- Regras que valem mesmo para quem tem permissão ----------
-- Registro nunca muda de empresa.
create or replace function trava_empresa() returns trigger language plpgsql as $$
begin
  if new.empresa_id is distinct from old.empresa_id and not sou_t2c() then
    raise exception 'Não é permitido mover registro para outra empresa';
  end if;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['usuarios','configs','contatos','funis','negocios','produtos','movimentos','vendas','conversas','tarefas'] loop
    execute format('create trigger %1$s_trava before update on %1$I for each row execute function trava_empresa()', t);
  end loop;
end $$;

-- Dono não muda plano, suspensão nem endereço da própria empresa: isso é com a T2C.
create or replace function trava_empresa_campos() returns trigger language plpgsql as $$
begin
  if not sou_t2c() then
    new.plano := old.plano; new.ativo := old.ativo; new.slug := old.slug;
  end if;
  return new;
end $$;
create trigger empresas_campos before update on empresas for each row execute function trava_empresa_campos();

-- Quem não é gestor só muda nome e telefone do próprio perfil. E-mail muda só pela função do servidor.
create or replace function trava_usuario_campos() returns trigger language plpgsql as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then return new; end if;
  new.email := old.email;
  if not sou_t2c() and not sou_gestor() then
    new.cargo := old.cargo; new.meta_mensal := old.meta_mensal; new.comissao := old.comissao; new.ativo := old.ativo;
  end if;
  if new.id = auth.uid() and not sou_t2c() then
    new.cargo := old.cargo; new.ativo := old.ativo; -- ninguém se promove nem se desativa
  end if;
  return new;
end $$;
create trigger usuarios_campos before update on usuarios for each row execute function trava_usuario_campos();

-- ---------- Funções chamadas pelo aplicativo ----------
-- Página de login de uma empresa: só nome e se está ativa. Funciona sem estar logado.
create or replace function empresa_publica(p_slug text) returns table (id uuid, nome text, slug text, ativo boolean)
language sql stable security definer set search_path = public as $$
  select e.id, e.nome, e.slug, e.ativo from empresas e where e.slug = lower(p_slug)
$$;
grant execute on function empresa_publica(text) to anon, authenticated;

-- Equipe T2C abre (ou fecha, com null) uma empresa em modo suporte. Fica no histórico da empresa.
create or replace function abrir_suporte(p_empresa uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not sou_t2c() then raise exception 'Só a equipe T2C'; end if;
  delete from suporte where user_id = auth.uid();
  if p_empresa is not null then
    insert into suporte (user_id, empresa_id) values (auth.uid(), p_empresa);
    insert into auditoria (empresa_id, usuario_id, acao, entidade, resumo) values (p_empresa, auth.uid(), 'entrou', 'suporte', 'Equipe T2C abriu a empresa em modo suporte');
  end if;
end $$;

-- Baixa e devolução de estoque por venda. Roda como regra do sistema: o vendedor vende sem poder editar produtos.
-- p_itens: [{produtoId, delta, movimentoId}]
create or replace function ajustar_estoque(p_itens jsonb, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare i jsonb; emp uuid := minha_empresa(); d numeric;
begin
  if emp is null then raise exception 'Sem empresa aberta'; end if;
  for i in select * from jsonb_array_elements(p_itens) loop
    d := (i->>'delta')::numeric;
    if d = 0 then continue; end if;
    update produtos set estoque = estoque + d where id = (i->>'produtoId')::uuid and empresa_id = emp and tipo = 'produto';
    if found then
      insert into movimentos (id, empresa_id, produto_id, tipo, quantidade, motivo, usuario_id)
      values (coalesce((i->>'movimentoId')::uuid, gen_random_uuid()), emp, (i->>'produtoId')::uuid, case when d < 0 then 'saida' else 'entrada' end, abs(d), p_motivo, auth.uid());
    end if;
  end loop;
end $$;

grant execute on function abrir_suporte(uuid), ajustar_estoque(jsonb, text) to authenticated;
revoke execute on function abrir_suporte(uuid), ajustar_estoque(jsonb, text) from anon;

-- ---------- Acesso às tabelas ----------
-- Projetos novos do Supabase não liberam as tabelas sozinhos. Quem está logado pode tentar ler e gravar;
-- as regras acima (RLS) decidem linha por linha. Sem login: nada, só a função empresa_publica.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role; -- a função do servidor (cadastro de pessoas)
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;
grant execute on function minha_empresa(), meu_cargo(), sou_gestor(), sou_t2c() to authenticated;
