# Como ligar o CRM no banco de verdade

Sem estes passos o CRM continua funcionando como demonstração (dados só no navegador).
Leva uns 20 minutos. Tudo no plano grátis.

## 1. Supabase (banco e logins)

1. Criar conta em supabase.com e um projeto novo. Região: **São Paulo**. Guarde a senha do banco.
2. **SQL Editor > New query**: colar todo o arquivo `schema.sql` e clicar em **Run**.
3. **Authentication > Users > Add user > Create new user**: seu e-mail e uma senha forte, marcar **Auto Confirm User**.
4. **SQL Editor**: colar `primeiro-admin.sql`, trocar o e-mail pelo seu e rodar. Essa é a conta da equipe T2C.
5. **Authentication > Sign In / Providers**: desligar **Allow new users to sign up**. Só a T2C e as empresas cadastram pessoas, pelo próprio CRM.
6. **Project Settings > API Keys**, aba **Publishable and secret API keys**: se aparecer **Create new API keys**, clicar. Isso cria a chave pública nova (`sb_publishable_...`) e a secreta (`sb_secret_...`). As antigas (anon e service_role) vão ser aposentadas pelo Supabase; o CRM já usa as novas.
7. **Edge Functions > Deploy a new function > Via Editor**: nome `usuarios`, colar `functions/usuarios/index.ts` e clicar em **Deploy**. Depois, nos detalhes da função, **desligar "Verify JWT"** (a própria função confere quem está logado; com as chaves novas essa opção precisa ficar desligada). A função acha a chave secreta sozinha: não precisa copiar nada.
8. Copiar o **Project URL** (em Project Settings > Data API) e a **publishable key** (`sb_publishable_...`). As duas são públicas (vão dentro do site). A **secret key** NUNCA sai do Supabase.

## 2. Cloudflare (site no ar com o seu domínio)

1. **Workers & Pages > Create > Import a repository**: escolher `CRM-T2C`.
2. Em **Path**, escrever `app`. Não precisa preencher variáveis: o endereço do banco e a chave pública já estão em `app/.env.production`, e o comando de build está em `app/wrangler.jsonc`.
3. Depois do primeiro deploy, em **Settings > Domains & Routes**, clicar em **Add > Custom domain** e escrever `salvecrm.online`. O domínio precisa estar na mesma conta da Cloudflare (**Domains > Add a domain**, plano Free, e trocar os servidores DNS onde ele foi comprado). Os links das empresas ficam `salvecrm.online/nome-da-empresa`.

Para a versão de demonstração (GitHub Pages e arquivo de dois cliques), gerar com `npm run build:demo`.

## 3. Conferir antes de dar o link aos clientes

Num projeto de teste (não no de verdade), rodar:

    SUPABASE_URL=... SUPABASE_PUBLISHABLE_KEY=... ADMIN_EMAIL=... ADMIN_SENHA=... node supabase/teste-seguranca.mjs

Tem que sair tudo OK (36 linhas). Se sair FALHA, não publique.

## Limites conhecidos desta versão

- Conversas ainda não chegam sozinhas do WhatsApp (próxima etapa: n8n grava na tabela `conversas`).
- Os dados de cada aba atualizam ao entrar e ao voltar para a aba, não a cada segundo.
- Importação grande de planilha é gravada em partes: se a internet cair no meio, parte pode ficar salva.
- "Esqueci minha senha": por enquanto o dono troca a senha da pessoa em Equipe (e a T2C troca a do dono).
- Plano grátis do Supabase pausa o projeto depois de 7 dias sem uso e não tem backup. Com cliente pagando: plano Pro (US$ 25 por mês).
