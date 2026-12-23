// Endereços do Supabase e chave anon (pública por definição; o acesso é controlado no banco).
// No servidor local (npm run dev), a leitura da nota usa a função local.
const supabaseUrl = "https://uwukagrjbwyblwxmxbrt.supabase.co";
const anon = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV3dWthZ3JqYnd5Ymx3eG14YnJ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwNDIyNzcsImV4cCI6MjExMzYxODI3N30.d_4OJ_-5_67GnR_AR9NwaJTTfM8y_wFsYKkfExH0brE";
window.CONFIG = {
  supabaseUrl,
  anon,
  ...(location.hostname === "localhost"
    ? { endpoint: "ler-nota", chave: "" }
    : { endpoint: `${supabaseUrl}/functions/v1/ler-nota`, chave: anon }),
};
