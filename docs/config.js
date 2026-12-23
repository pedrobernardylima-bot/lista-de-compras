// Endereço da função que lê a nota e chave anon do Supabase (pública por definição).
// No servidor local (npm run dev), usa a função local, sem chave.
window.CONFIG = location.hostname === "localhost"
  ? { endpoint: "ler-nota", chave: "" }
  : {
    endpoint: "https://uwukagrjbwyblwxmxbrt.supabase.co/functions/v1/ler-nota",
    chave: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV3dWthZ3JqYnd5Ymx3eG14YnJ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwNDIyNzcsImV4cCI6MjExMzYxODI3N30.d_4OJ_-5_67GnR_AR9NwaJTTfM8y_wFsYKkfExH0brE",
  };
