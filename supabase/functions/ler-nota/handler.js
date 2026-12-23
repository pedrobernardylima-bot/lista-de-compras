import { lerNota, validarUrl } from "./nota.js";

const ORIGENS = [
  "https://pedrobernardylima-bot.github.io",
  "http://localhost:8000",
];

export async function handle(req, buscar = fetch) {
  const origem = req.headers.get("origin") ?? "";
  const cabecalhos = {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": ORIGENS.includes(origem) ? origem : ORIGENS[0],
    "access-control-allow-headers": "authorization, apikey, content-type",
    "access-control-allow-methods": "POST, OPTIONS",
    "cache-control": "no-store",
    vary: "origin",
  };
  const responder = (status, corpo) =>
    new Response(JSON.stringify(corpo), { status, headers: cabecalhos });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cabecalhos });
  if (req.method !== "POST") return responder(405, { erro: "Use POST." });

  let url;
  try {
    url = validarUrl((await req.json()).url);
  } catch (e) {
    return responder(400, { erro: e instanceof SyntaxError ? "Pedido inválido." : e.message });
  }

  // O endereço dá acesso à nota (e ao CPF): não registrar em log.
  try {
    const r = await buscar(url, { redirect: "manual", signal: AbortSignal.timeout(20000) });
    if (!r.ok) return responder(502, { erro: "O site da Fazenda não respondeu." });
    return responder(200, lerNota(await r.text()));
  } catch {
    return responder(502, { erro: "Não consegui ler a nota. Tente de novo." });
  }
}
