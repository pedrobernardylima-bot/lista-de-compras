import test from "node:test";
import assert from "node:assert/strict";
import { categorizar, estimar, intervaloDeCompras, montarLista } from "../docs/previsao.js";

const casa = { adultos: 2, criancas: 0, unidade: "kg" };
const cafe = (extra) => estimar({ ...casa, categoria: "cafe", compras: [{ data: "2026-01-01", consumo: 0.5 }], hoje: "2026-01-01", ...extra });

test("reconhece os nomes abreviados do cupom", () => {
  for (const [nome, id] of [
    ["Bisc Papapa 60g Maca Canel", "biscoito"], ["Leite Lv Parmalat 1lt Natu", "leite"], ["Leite Condensado 395g", null],
    ["Patinho Bov Quality Fat Kg", "bovina"], ["Bisteca Suina Carre Kg", "suina"], ["Qjo Muss Cruzila 300g Fat", "queijo"],
    ["Req Lider 180g Light", "requeijao"], ["Ovos Granja Feliz 20x1 Ext", "ovos"], ["Arz Tp1 5kg", "arroz"],
    ["Molho Tomate 340g", "molho"], ["Tomate Kg Saladete", "tomate"], ["Sab Liq Biofleur 450ml Flo", "sabonete"], ["Esponja", null],
  ]) assert.equal(categorizar(nome), id, nome);
});

test("o estoque cai com o tempo", () => {
  const hoje = cafe();
  const depois = cafe({ hoje: "2026-01-21" });
  assert.ok(hoje.inicial);
  assert.equal(hoje.estoque, 0.5);
  assert.ok(depois.estoque < 0.2 && depois.dias < hoje.dias);
});

test("já acabou zera e acelera; ainda tenho devolve e desacelera", () => {
  const acabou = cafe({ hoje: "2026-01-11", marcas: [{ data: "2026-01-11", tipo: "acabou" }] });
  assert.equal(acabou.estoque, 0);
  assert.ok(acabou.porDia > cafe().porDia);
  const tenho = cafe({ hoje: "2026-03-01", marcas: [{ data: "2026-03-01", tipo: "tenho" }] });
  assert.equal(tenho.estoque, 0.25);
  assert.ok(tenho.porDia < cafe().porDia);
});

test("perecível vencido não conta como estoque", () => {
  const e = estimar({ ...casa, categoria: "banana", compras: [{ data: "2026-01-01", consumo: 5 }], hoje: "2026-01-10" });
  assert.equal(e.estoque, 0);
});

test("sem categoria, só estima depois de duas compras", () => {
  const uma = { ...casa, unidade: "un", compras: [{ data: "2026-01-01", consumo: 2 }], hoje: "2026-01-11" };
  assert.equal(estimar(uma), null);
  const duas = estimar({ ...uma, compras: [...uma.compras, { data: "2026-01-11", consumo: 2 }] });
  assert.equal(duas.porDia, 0.2);
});

test("monta a lista, junta por tipo e respeita ajustes", () => {
  assert.equal(intervaloDeCompras(["2026-01-01"]), 7);
  assert.equal(intervaloDeCompras(["2026-01-01", "2026-01-11", "2026-01-21"]), 10);
  const compras = [
    { data: "2026-01-01", nome: "Patinho Bov Kg", unidade: "kg", consumo: 0.3 },
    { data: "2026-01-01", nome: "Alcatra Kg", unidade: "kg", consumo: 0.5 },
    { data: "2026-01-01", nome: "Esponja", unidade: "un", consumo: 3 },
    { data: "2026-01-01", nome: "Cafe 500g", unidade: "kg", consumo: 0.5 },
  ];
  const base = { compras, marcas: [], adultos: 2, criancas: 1, hoje: "2026-01-20" };
  const l = montarLista({ ...base, ajustes: [] });
  assert.equal(l.comprar.find((p) => p.categoria === "bovina").compras.length, 2);
  assert.deepEqual(l.semEstimativa.map((p) => p.nome), ["Esponja"]);
  const escondido = montarLista({ ...base, ajustes: [{ chave: "cafe|kg", oculto: true }] });
  assert.deepEqual(escondido.escondidos.map((p) => p.nome), ["Café"]);
});
