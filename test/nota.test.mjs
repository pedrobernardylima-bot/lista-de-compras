import test from "node:test";
import assert from "node:assert/strict";
import { agrupar, lerNota, medida, validarUrl } from "../supabase/functions/ler-nota/nota.js";
import { handle } from "../supabase/functions/ler-nota/handler.js";
import { paginaFicticia } from "./ficticia.mjs";

const CHAVE = "41".padEnd(44, "0");
const URL_OK = `https://www.fazenda.pr.gov.br/nfce/qrcode?p=${CHAVE}%7C2%7C1%7C1%7Cabc`;

test("lê itens, soma repetidos e confere o total", () => {
  const n = lerNota(paginaFicticia);
  assert.equal(n.mercado, "Mercado Fictício & Cia");
  assert.equal(n.data, "2026-01-05");
  assert.equal(n.linhas, 4);
  assert.equal(n.itens.length, 3);
  assert.equal(n.somaDosItens, 43.53);
  assert.equal(n.valorAPagar, 43.53);
  const ovos = n.itens.find((i) => i.codigo === "2");
  assert.deepEqual([ovos.quantidade, ovos.consumo, ovos.unidade, ovos.total], [2, 40, "un", 20]);
});

test("não devolve CPF nem nome do consumidor", () => {
  assert.doesNotMatch(JSON.stringify(lerNota(paginaFicticia)), /000\.000\.000-00|Fulano/);
});

test("tira peso e volume do nome", () => {
  assert.deepEqual(medida("Amaciante 250ml", 1), { unidade: "l", porEmbalagem: 0.25 });
  assert.deepEqual(medida("Leite 1lt", 1), { unidade: "l", porEmbalagem: 1 });
  assert.deepEqual(medida("Polvilho 800g", 1), { unidade: "kg", porEmbalagem: 0.8 });
  assert.deepEqual(medida("Melancia Kg", 2.34), { unidade: "kg", porEmbalagem: 1 });
  assert.deepEqual(medida("Carne Cubo", 0.7), { unidade: "kg", porEmbalagem: 1 });
  assert.deepEqual(medida("Esponja", 2), { unidade: "un", porEmbalagem: 1 });
});

test("falha quando a contagem de itens não confere", () => {
  assert.throws(() => lerNota(paginaFicticia.replace(">4</span>", ">5</span>")), /só li 4/);
  assert.throws(() => lerNota("<html></html>"), /nenhum item/);
  assert.equal(agrupar([]).length, 0);
});

test("só aceita o endereço da Fazenda do Paraná", () => {
  assert.ok(validarUrl(URL_OK));
  for (const ruim of [
    "abc",
    URL_OK.replace("fazenda.pr.gov.br", "fazenda.pr.gov.br.exemplo.com"),
    URL_OK.replace("www.", "x@www."),
    URL_OK.replace(".br/", ".br:8443/"),
    URL_OK.replace("/nfce/qrcode", "/outra"),
  ]) assert.throws(() => validarUrl(ruim), undefined, ruim);
});

test("servidor responde a nota e recusa outros endereços", async () => {
  const pedir = (url) => new Request("http://x/ler-nota", { method: "POST", body: JSON.stringify({ url }) });
  const ok = await handle(pedir(URL_OK), async () => new Response(paginaFicticia));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).itens.length, 3);
  const ruim = await handle(pedir("https://exemplo.com"), () => assert.fail("não devia buscar"));
  assert.equal(ruim.status, 400);
});
