# Salve (CRM)

CRM web multiempresa da T2C. Endereço: salvecrm.online (marca em `marca/LEIA-ME.md`). Cada empresa entra com login próprio e só vê os próprios dados.

## Como abrir
- **Só ver:** abra `dist/index.html` com dois cliques (funciona sem internet e sem servidor).
- **GitHub Pages:** suba o `dist/index.html` na raiz do repositório e ligue o Pages na branch `main`.

Contas de demonstração (senha `demo123`): marina@aurora.demo (dono), rafael@aurora.demo (gerente), bianca@aurora.demo (vendedor), carlos@vertice.demo (dono de outra empresa), admin@t2c.demo (equipe T2C).

## Situação atual
- Dados **fictícios**, salvos no navegador de quem abre (localStorage). Cada navegador tem a sua cópia.
- WhatsApp, chatbot (n8n) e banco na nuvem **ainda não estão ligados** (ver Ajustes > Integrações).
- O banco real já está escrito em `supabase/schema.sql` (Postgres com RLS por empresa) e foi testado com `supabase/teste-isolamento.sql`.

## Para desenvolver
```
npm install
npm run dev      # servidor local
npm test         # testes de vazamento entre empresas e permissões
npm run build    # gera dist/index.html (arquivo único)
```

## Onde está cada coisa
- `src/lib/db.ts`: camada de dados. Para ligar no Supabase, só ela muda.
- `src/lib/perm.ts`: quem pode o quê (dono, gerente, vendedor, equipe T2C). A mesma regra está no `schema.sql`.
- `src/lib/seed.ts`: dados de exemplo (2 empresas inventadas).
- `src/pages/`: telas (Painel, Conversas, Contatos, Funil, Vendas, Produtos, Tarefas, Equipe, Relatórios, Ajustes, Painel T2C).
