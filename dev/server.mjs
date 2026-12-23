// Servidor local: serve a pasta docs/ e a mesma função de leitura em /ler-nota.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { handle } from "../supabase/functions/ler-nota/handler.js";

const raiz = fileURLToPath(new URL("../docs/", import.meta.url));
const tipos = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".wasm": "application/wasm", ".css": "text/css",
  ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };

createServer(async (req, res) => {
  const caminho = new URL(req.url, "http://localhost").pathname;
  if (caminho === "/ler-nota") {
    let corpo = "";
    for await (const parte of req) {
      corpo += parte;
      if (corpo.length > 4096) return res.writeHead(413).end();
    }
    const r = await handle(new Request("http://localhost/ler-nota", {
      method: req.method, headers: req.headers, body: req.method === "POST" ? corpo : undefined,
    }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(await r.text());
  }
  const arquivo = normalize(join(raiz, caminho === "/" ? "index.html" : caminho));
  if (!arquivo.startsWith(raiz.endsWith(sep) ? raiz : raiz + sep)) return res.writeHead(404).end();
  try {
    const dados = await readFile(arquivo);
    res.writeHead(200, { "content-type": tipos[extname(arquivo)] ?? "application/octet-stream" }).end(dados);
  } catch {
    res.writeHead(404).end("Não encontrado");
  }
}).listen(8000, "127.0.0.1", () => console.log("http://localhost:8000"));
