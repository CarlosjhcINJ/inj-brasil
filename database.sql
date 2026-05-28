-- =====================================================================
-- Sistema INJ Brasil — Secretaria Nacional
-- Schema PostgreSQL para Supabase
-- =====================================================================
-- INSTRUÇÕES:
--   1. Abra o seu projeto em https://supabase.com
--   2. Vá em "SQL Editor" (menu lateral)
--   3. Cole TODO este conteúdo e clique em "Run"
-- =====================================================================

-- Extensão de UUID (já habilitada por padrão no Supabase)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================================
-- TABELAS
-- =====================================================================

-- Perfis de usuário (vinculados a auth.users)
CREATE TABLE IF NOT EXISTS usuarios (
  id          uuid PRIMARY KEY,           -- igual ao auth.users.id
  name        text NOT NULL,
  email       text,
  role        text NOT NULL DEFAULT 'pendente',
  "districtId" text DEFAULT '',
  "churchId"   text DEFAULT '',
  "createdAt" timestamptz DEFAULT now(),
  "updatedAt" timestamptz DEFAULT now()
);

-- Distritos
CREATE TABLE IF NOT EXISTS distritos (
  id          uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  nome        text NOT NULL,
  supervisor  text,
  obs         text,
  "createdAt" timestamptz DEFAULT now(),
  "updatedAt" timestamptz DEFAULT now()
);

-- Igrejas
CREATE TABLE IF NOT EXISTS igrejas (
  id           uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  nome         text NOT NULL,
  cidade       text,
  estado       text,
  endereco     text,
  "districtId" text,
  "pastorId"   text,
  fundacao     date,
  status       text DEFAULT 'ativa',
  "createdAt"  timestamptz DEFAULT now(),
  "updatedAt"  timestamptz DEFAULT now()
);

-- Pastores
CREATE TABLE IF NOT EXISTS pastores (
  id           uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  nome         text NOT NULL,
  cpf          text,
  nascimento   date,
  telefone     text,
  email        text,
  "districtId" text,
  "churchId"   text,
  licenca      text,
  obs          text,
  "createdAt"  timestamptz DEFAULT now(),
  "updatedAt"  timestamptz DEFAULT now()
);

-- Membros
CREATE TABLE IF NOT EXISTS membros (
  id           uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  nome         text NOT NULL,
  "churchId"   text,
  "districtId" text,
  tipo         text DEFAULT 'membro',
  batismo      date,
  telefone     text,
  email        text,
  endereco     text,
  "createdAt"  timestamptz DEFAULT now(),
  "updatedAt"  timestamptz DEFAULT now()
);

-- Licenças ministeriais
CREATE TABLE IF NOT EXISTS licencas (
  id             uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  "pastorId"     text,
  "pastorNome"   text,
  "tipoLicenca"  text,
  "districtId"   text,
  "churchId"     text,
  justificativa  text,
  "driveUrl"     text,
  status         text DEFAULT 'pendente',
  "solicitadoPor" text,
  "aprovadoPor"  text,
  "aprovadoEm"   timestamptz,
  "rejeitadoPor" text,
  "rejeitadoEm"  timestamptz,
  "createdAt"    timestamptz DEFAULT now()
);

-- Transferências
CREATE TABLE IF NOT EXISTS transferencias (
  id                uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  "pastorId"        text,
  "pastorNome"      text,
  "igrejaOrigemId"  text,
  "igrejaDestinoId" text,
  motivo            text,
  status            text DEFAULT 'pendente',
  "solicitadoPor"   text,
  "aprovadoPor"     text,
  "aprovadoEm"      timestamptz,
  "rejeitadoPor"    text,
  "rejeitadoEm"     timestamptz,
  "createdAt"       timestamptz DEFAULT now()
);

-- Estatísticas mensais (id = "2025-01_<uuid-da-igreja>")
CREATE TABLE IF NOT EXISTS estatisticas (
  id              text PRIMARY KEY,
  "churchId"      text,
  "districtId"    text,
  periodo         text,
  membros         integer DEFAULT 0,
  congregados     integer DEFAULT 0,
  batismos        integer DEFAULT 0,
  reconciliacoes  integer DEFAULT 0,
  "presencaMedia" integer DEFAULT 0,
  convertidos     integer DEFAULT 0,
  "enviadoPor"    text,
  "createdAt"     timestamptz DEFAULT now()
);

-- Atas e assembleias
CREATE TABLE IF NOT EXISTS atas (
  id           uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  titulo       text NOT NULL,
  tipo         text,
  data         date,
  "districtId" text,
  "churchId"   text,
  resumo       text,
  "driveUrl"   text,
  "criadoPor"  text,
  "createdAt"  timestamptz DEFAULT now()
);

-- Propriedades
CREATE TABLE IF NOT EXISTS propriedades (
  id           uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  nome         text NOT NULL,
  tipo         text,
  situacao     text,
  "districtId" text,
  cidade       text,
  endereco     text,
  "driveUrl"   text,
  obs          text,
  "createdAt"  timestamptz DEFAULT now(),
  "updatedAt"  timestamptz DEFAULT now()
);

-- Casos especiais
CREATE TABLE IF NOT EXISTS casos (
  id             uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  assunto        text NOT NULL,
  envolvido      text,
  "districtId"   text,
  "churchId"     text,
  descricao      text,
  confidencial   text DEFAULT 'normal',
  status         text DEFAULT 'aberto',
  "registradoPor" text,
  "resolvidoPor" text,
  "resolvidoEm"  timestamptz,
  "createdAt"    timestamptz DEFAULT now()
);

-- =====================================================================
-- FUNÇÕES AUXILIARES
-- =====================================================================

-- Retorna o role do usuário atual (usado nas políticas RLS)
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS text AS $$
  SELECT role FROM usuarios WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Retorna o districtId do usuário atual
CREATE OR REPLACE FUNCTION get_user_district()
RETURNS text AS $$
  SELECT "districtId" FROM usuarios WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Retorna o churchId do usuário atual
CREATE OR REPLACE FUNCTION get_user_church()
RETURNS text AS $$
  SELECT "churchId" FROM usuarios WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Verifica se o sistema já foi configurado (supervisor ou nacional existe)
-- Pode ser chamada sem autenticação (para a tela de Primeiro Acesso)
CREATE OR REPLACE FUNCTION is_system_setup()
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM usuarios WHERE role IN ('supervisor', 'nacional')
  );
$$ LANGUAGE sql SECURITY DEFINER;

-- =====================================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================================

ALTER TABLE usuarios      ENABLE ROW LEVEL SECURITY;
ALTER TABLE distritos     ENABLE ROW LEVEL SECURITY;
ALTER TABLE igrejas       ENABLE ROW LEVEL SECURITY;
ALTER TABLE pastores      ENABLE ROW LEVEL SECURITY;
ALTER TABLE membros       ENABLE ROW LEVEL SECURITY;
ALTER TABLE licencas      ENABLE ROW LEVEL SECURITY;
ALTER TABLE transferencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE estatisticas  ENABLE ROW LEVEL SECURITY;
ALTER TABLE atas          ENABLE ROW LEVEL SECURITY;
ALTER TABLE propriedades  ENABLE ROW LEVEL SECURITY;
ALTER TABLE casos         ENABLE ROW LEVEL SECURITY;

-- ---- Remover políticas existentes (para poder recriar sem erro) ----
DROP POLICY IF EXISTS "usuarios_select"       ON usuarios;
DROP POLICY IF EXISTS "usuarios_insert"       ON usuarios;
DROP POLICY IF EXISTS "usuarios_update"       ON usuarios;
DROP POLICY IF EXISTS "usuarios_delete"       ON usuarios;

DROP POLICY IF EXISTS "distritos_select"      ON distritos;
DROP POLICY IF EXISTS "distritos_insert"      ON distritos;
DROP POLICY IF EXISTS "distritos_update"      ON distritos;
DROP POLICY IF EXISTS "distritos_delete"      ON distritos;

DROP POLICY IF EXISTS "igrejas_select"        ON igrejas;
DROP POLICY IF EXISTS "igrejas_insert"        ON igrejas;
DROP POLICY IF EXISTS "igrejas_update"        ON igrejas;
DROP POLICY IF EXISTS "igrejas_delete"        ON igrejas;

DROP POLICY IF EXISTS "pastores_select"       ON pastores;
DROP POLICY IF EXISTS "pastores_insert"       ON pastores;
DROP POLICY IF EXISTS "pastores_update"       ON pastores;
DROP POLICY IF EXISTS "pastores_delete"       ON pastores;

DROP POLICY IF EXISTS "membros_select"        ON membros;
DROP POLICY IF EXISTS "membros_insert"        ON membros;
DROP POLICY IF EXISTS "membros_update"        ON membros;
DROP POLICY IF EXISTS "membros_delete"        ON membros;

DROP POLICY IF EXISTS "licencas_select"       ON licencas;
DROP POLICY IF EXISTS "licencas_insert"       ON licencas;
DROP POLICY IF EXISTS "licencas_update"       ON licencas;
DROP POLICY IF EXISTS "licencas_delete"       ON licencas;

DROP POLICY IF EXISTS "transferencias_select" ON transferencias;
DROP POLICY IF EXISTS "transferencias_insert" ON transferencias;
DROP POLICY IF EXISTS "transferencias_update" ON transferencias;
DROP POLICY IF EXISTS "transferencias_delete" ON transferencias;

DROP POLICY IF EXISTS "estatisticas_select"   ON estatisticas;
DROP POLICY IF EXISTS "estatisticas_insert"   ON estatisticas;
DROP POLICY IF EXISTS "estatisticas_update"   ON estatisticas;
DROP POLICY IF EXISTS "estatisticas_delete"   ON estatisticas;

DROP POLICY IF EXISTS "atas_select"           ON atas;
DROP POLICY IF EXISTS "atas_insert"           ON atas;
DROP POLICY IF EXISTS "atas_update"           ON atas;
DROP POLICY IF EXISTS "atas_delete"           ON atas;

DROP POLICY IF EXISTS "propriedades_select"   ON propriedades;
DROP POLICY IF EXISTS "propriedades_insert"   ON propriedades;
DROP POLICY IF EXISTS "propriedades_update"   ON propriedades;
DROP POLICY IF EXISTS "propriedades_delete"   ON propriedades;

DROP POLICY IF EXISTS "casos_select"          ON casos;
DROP POLICY IF EXISTS "casos_insert"          ON casos;
DROP POLICY IF EXISTS "casos_update"          ON casos;
DROP POLICY IF EXISTS "casos_delete"          ON casos;

-- ---- Usuários ----
CREATE POLICY "usuarios_select" ON usuarios FOR SELECT
  USING (auth.uid() IS NOT NULL AND (
    auth.uid() = id OR
    get_user_role() IN ('supervisor','nacional','auxiliar')
  ));

CREATE POLICY "usuarios_insert" ON usuarios FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "usuarios_update" ON usuarios FOR UPDATE
  USING (auth.uid() IS NOT NULL AND (
    auth.uid() = id OR
    get_user_role() IN ('supervisor','nacional')
  ));

CREATE POLICY "usuarios_delete" ON usuarios FOR DELETE
  USING (get_user_role() IN ('supervisor','nacional'));

-- ---- Distritos ----
CREATE POLICY "distritos_select" ON distritos FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "distritos_insert" ON distritos FOR INSERT
  WITH CHECK (get_user_role() IN ('supervisor','nacional','auxiliar'));

CREATE POLICY "distritos_update" ON distritos FOR UPDATE
  USING (get_user_role() IN ('supervisor','nacional','auxiliar'));

CREATE POLICY "distritos_delete" ON distritos FOR DELETE
  USING (get_user_role() IN ('supervisor','nacional'));

-- ---- Igrejas ----
CREATE POLICY "igrejas_select" ON igrejas FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "igrejas_insert" ON igrejas FOR INSERT
  WITH CHECK (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district())
  );

CREATE POLICY "igrejas_update" ON igrejas FOR UPDATE
  USING (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district())
  );

CREATE POLICY "igrejas_delete" ON igrejas FOR DELETE
  USING (get_user_role() IN ('supervisor','nacional'));

-- ---- Pastores ----
CREATE POLICY "pastores_select" ON pastores FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "pastores_insert" ON pastores FOR INSERT
  WITH CHECK (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district()) OR
    (get_user_role() = 'local'     AND "churchId"   = get_user_church())
  );

CREATE POLICY "pastores_update" ON pastores FOR UPDATE
  USING (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district()) OR
    (get_user_role() = 'local'     AND "churchId"   = get_user_church())
  );

CREATE POLICY "pastores_delete" ON pastores FOR DELETE
  USING (get_user_role() IN ('supervisor','nacional'));

-- ---- Membros ----
CREATE POLICY "membros_select" ON membros FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "membros_insert" ON membros FOR INSERT
  WITH CHECK (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district()) OR
    (get_user_role() = 'local'     AND "churchId"   = get_user_church())
  );

CREATE POLICY "membros_update" ON membros FOR UPDATE
  USING (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district()) OR
    (get_user_role() = 'local'     AND "churchId"   = get_user_church())
  );

CREATE POLICY "membros_delete" ON membros FOR DELETE
  USING (
    get_user_role() IN ('supervisor','nacional') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district())
  );

-- ---- Licenças ----
CREATE POLICY "licencas_select" ON licencas FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "licencas_insert" ON licencas FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "licencas_update" ON licencas FOR UPDATE
  USING (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district())
  );

CREATE POLICY "licencas_delete" ON licencas FOR DELETE
  USING (get_user_role() IN ('supervisor','nacional'));

-- ---- Transferências ----
CREATE POLICY "transferencias_select" ON transferencias FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "transferencias_insert" ON transferencias FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "transferencias_update" ON transferencias FOR UPDATE
  USING (get_user_role() IN ('supervisor','nacional'));

CREATE POLICY "transferencias_delete" ON transferencias FOR DELETE
  USING (get_user_role() IN ('supervisor','nacional'));

-- ---- Estatísticas ----
CREATE POLICY "estatisticas_select" ON estatisticas FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "estatisticas_insert" ON estatisticas FOR INSERT
  WITH CHECK (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district()) OR
    (get_user_role() = 'local'     AND "churchId"   = get_user_church())
  );

CREATE POLICY "estatisticas_update" ON estatisticas FOR UPDATE
  USING (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district()) OR
    (get_user_role() = 'local'     AND "churchId"   = get_user_church())
  );

CREATE POLICY "estatisticas_delete" ON estatisticas FOR DELETE
  USING (get_user_role() IN ('supervisor','nacional'));

-- ---- Atas ----
CREATE POLICY "atas_select" ON atas FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "atas_insert" ON atas FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "atas_update" ON atas FOR UPDATE
  USING (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district())
  );

CREATE POLICY "atas_delete" ON atas FOR DELETE
  USING (get_user_role() IN ('supervisor','nacional'));

-- ---- Propriedades ----
CREATE POLICY "propriedades_select" ON propriedades FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "propriedades_insert" ON propriedades FOR INSERT
  WITH CHECK (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district())
  );

CREATE POLICY "propriedades_update" ON propriedades FOR UPDATE
  USING (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district())
  );

CREATE POLICY "propriedades_delete" ON propriedades FOR DELETE
  USING (get_user_role() IN ('supervisor','nacional'));

-- ---- Casos ----
CREATE POLICY "casos_select" ON casos FOR SELECT
  USING (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district()) OR
    (get_user_role() = 'local'     AND "churchId"   = get_user_church())
  );

CREATE POLICY "casos_insert" ON casos FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "casos_update" ON casos FOR UPDATE
  USING (
    get_user_role() IN ('supervisor','nacional','auxiliar') OR
    (get_user_role() = 'distrital' AND "districtId" = get_user_district())
  );

CREATE POLICY "casos_delete" ON casos FOR DELETE
  USING (get_user_role() IN ('supervisor','nacional'));

-- =====================================================================
-- REALTIME (sincronização automática de estatísticas)
-- =====================================================================
-- Habilitar Realtime para a tabela de estatísticas:
-- No Supabase Dashboard → Database → Replication → adicionar "estatisticas"
-- OU executar:
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'estatisticas'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE estatisticas;
  END IF;
END $$;

-- =====================================================================
-- FIM DO SCRIPT
-- =====================================================================
