# Salve (CRM)

CRM web multiempresa da T2C. Endereço: salvecrm.online (marca em `app/marca/LEIA-ME.md`). Cada empresa entra com login próprio e só vê os próprios dados.

- `index.html` (raiz): o CRM pronto, em um arquivo só. É o que o GitHub Pages publica. Também abre com dois cliques.
- `app/`: código-fonte (React + TypeScript + Tailwind). Veja `app/README.md`.
- `app/supabase/schema.sql`: banco real com isolamento por empresa (ainda não ligado).

Contas de demonstração (senha `demo123`): marina@aurora.demo (dono), rafael@aurora.demo (gerente), bianca@aurora.demo (vendedor), carlos@vertice.demo (outra empresa), admin@t2c.demo (equipe T2C).

Dados fictícios, salvos só no navegador de quem abre. WhatsApp, chatbot e banco na nuvem ainda não estão ligados.

## Atualizar o site depois de mexer no código
```
cd app
npm install
npm test
npm run build
cp dist/index.html ../index.html
```
