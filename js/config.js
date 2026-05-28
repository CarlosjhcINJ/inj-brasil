// =====================================================================
// Configuração Supabase — Sistema INJ Brasil
// =====================================================================
// ⚠️  SUBSTITUA os dois valores abaixo com as credenciais do SEU projeto
//     Supabase Dashboard → Settings → API
// =====================================================================

const SUPABASE_URL  = 'https://ldndrbqhmkndhthioyul.supabase.co';
const SUPABASE_ANON = 'sb_publishable_l402pz7DPG-Zi8nFdO24iA_0_64nbJS';

// Cria o cliente Supabase (disponível globalmente como "supabase")
// Usa var para garantir disponibilidade global em todos os scripts
var supabase = (window.supabase.createClient || window.supabase.default?.createClient)(SUPABASE_URL, SUPABASE_ANON, {
  auth: {
    persistSession: false,   // Não salvar sessão — sempre pedir login ao abrir
    autoRefreshToken: false,
  }
});
