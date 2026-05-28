# Sistema INJ Brasil — Secretaria Nacional
## Guia de Configuração (Supabase — 100% Gratuito, sem cartão)

---

## PASSO 1 — Criar conta e projeto no Supabase

1. Acesse **https://supabase.com** → clique em **"Start your project"**
2. Faça login com GitHub, Google ou e-mail
3. Clique em **"New project"**
4. Preencha:
   - **Name:** `inj-brasil-secretaria`
   - **Database Password:** anote (pode usar qualquer senha forte)
   - **Region:** South America (São Paulo)
5. Clique em **"Create new project"** — aguarde ~2 minutos

---

## PASSO 2 — Criar o banco de dados

1. No painel Supabase → clique em **"SQL Editor"** (menu esquerdo)
2. Clique em **"New query"**
3. Abra o arquivo **`database.sql`** da pasta do projeto
4. Copie **todo** o conteúdo e cole no editor
5. Clique em **"Run"** (botão verde)
6. Resultado esperado: `Success. No rows returned`

---

## PASSO 3 — Desabilitar confirmação de e-mail

1. No menu esquerdo → **Authentication** → **Providers**
2. Clique em **Email**
3. Desative **"Confirm email"** (toggle desligado)
4. Clique em **"Save"**

---

## PASSO 4 — Copiar as credenciais

1. No menu esquerdo → **Settings** → **API**
2. Copie:
   - **Project URL** (ex: `https://abcdefgh.supabase.co`)
   - **anon / public** key (começa com `eyJ...`)

---

## PASSO 5 — Configurar o arquivo config.js

Abra **`js/config.js`** e substitua:

```javascript
const SUPABASE_URL  = 'https://SEU-PROJETO.supabase.co';  // <- sua URL
const SUPABASE_ANON = 'sua-chave-anonima-aqui';           // <- sua chave
```

Salve o arquivo.

---

## PASSO 6 — Publicar no Netlify

### Opção A — Arrastar e soltar (mais fácil):
1. Acesse **https://app.netlify.com**
2. Arraste a **pasta inteira** do projeto para a área de deploy
3. Aguarde e copie a URL gerada

### Opção B — Via GitHub:
1. Suba a pasta para um repositório GitHub
2. Netlify → **"New site from Git"** → selecione o repositório
3. Clique em **"Deploy site"**

---

## PASSO 7 — Primeiro acesso (criar o Supervisor Geral)

1. Abra o sistema no navegador
2. Clique na aba **"Primeiro Acesso"**
3. Preencha nome, e-mail e senha
4. Clique em **"Criar conta de administrador"**
5. O sistema abre automaticamente como **Supervisor Geral**

> ⚠️ Esta aba só funciona uma vez. Após criar o primeiro usuário, fica bloqueada.

---

## HIERARQUIA DE ACESSO

| Nível | Cargo | O que pode fazer |
|-------|-------|-----------------|
| **Supervisor Geral** | Autoridade máxima | Tudo — inclusive excluir |
| **Secretário Nacional** | Gestão nacional | Criar, editar, aprovar |
| **Auxiliar** | Apoio nacional | Criar e editar (sem excluir) |
| **Secretário Distrital** | Gestão do distrito | Apenas seu distrito |
| **Secretário Local** | Gestão da igreja | Apenas sua igreja |
| **Pendente** | Aguardando ativação | Sem acesso |

---

## CRIAR NOVOS USUÁRIOS

1. Entre como Supervisor Geral ou Secretário Nacional
2. Menu lateral → **Usuários**
3. Clique em **"Novo Usuário"**
4. Preencha: nome, e-mail, senha e nível de acesso
5. Clique em **"Salvar"**

O usuário pode entrar imediatamente com o e-mail e senha definidos.

---

## SINCRONIZAÇÃO EM TEMPO REAL

Quando um Secretário Local envia um relatório mensal, o Dashboard e
Estatísticas do Nacional/Distrital atualizam automaticamente — sem precisar
recarregar a página.

---

## SUPORTE

- Supabase: https://supabase.com/docs
- Netlify: https://docs.netlify.com
