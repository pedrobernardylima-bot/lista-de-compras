// Tela "O que comprar".
import { CATEGORIAS, montarLista } from "./previsao.js";
import { registrar } from "./erros.js";

const $ = (id) => document.getElementById(id);
let banco = null;
let casa = null;
let aberta = false;
let pedido = 0;

const hoje = () => new Date().toLocaleDateString("sv"); // AAAA-MM-DD no fuso do aparelho
const numero = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const aviso = (texto) => ($("sugestao-aviso").textContent = texto);

export function definirCasa(cliente, dados) {
  banco = cliente;
  casa = dados;
  $("o-que-comprar").hidden = !casa;
  if (!casa) {
    aberta = false;
    pedido++;
    $("sugestao").hidden = true;
  } else if (aberta) carregar();
}

export function comprasMudaram() {
  if (aberta && casa) carregar();
}

async function gravar(consulta, depois) {
  const { error } = await consulta;
  if (error) return aviso("Não consegui gravar. Tente de novo.");
  depois?.();
  await carregar();
}

const botao = (texto, aoTocar) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "pequeno";
  b.textContent = texto;
  b.addEventListener("click", () => {
    b.disabled = true;
    aoTocar();
  });
  return b;
};

function linha(p, direita, detalhe, botoes) {
  const li = document.createElement("li");
  const nome = document.createElement("span");
  const valor = document.createElement("strong");
  const info = document.createElement("small");
  const acoes = document.createElement("div");
  nome.textContent = p.nome;
  valor.textContent = direita;
  info.textContent = detalhe;
  acoes.className = "linha";
  acoes.append(...botoes);
  li.append(nome, valor, info, acoes);
  return li;
}

// `avaliacao` diz se o toque mostrou que a sugestão acertou ou errou (ou nada).
const marcar = (p, tipo, avaliacao) => () => gravar(
  banco.from("marcas").insert({ produto: p.chave, tipo, data: hoje() }),
  avaliacao && (() => registrar(avaliacao, { produto: p.chave, nome: p.nome })),
);
const esconder = (p, oculto) => () =>
  gravar(banco.from("ajustes").upsert({ chave: p.chave, oculto }, { onConflict: "casa_id,chave" }));

const prazo = (dias) => (dias === 0 ? "já deve ter acabado" : dias === 1 ? "acaba em 1 dia" : `acaba em ${dias} dias`);

function seletor(p) {
  const s = document.createElement("select");
  s.setAttribute("aria-label", `Que tipo de produto é ${p.nome}?`);
  s.append(new Option("É um…", ""), ...CATEGORIAS.filter((c) => c.unidade === p.unidade).map((c) => new Option(c.nome, c.id)));
  s.addEventListener("change", () => s.value && gravar(
    banco.from("ajustes").upsert({ chave: p.porNome, categoria: s.value }, { onConflict: "casa_id,chave" })));
  return s;
}

function preencher(id, itens) {
  $(`${id}-lista`).replaceChildren(...itens);
  $(id).hidden = !itens.length;
  $(`${id}-total`).textContent = itens.length;
}

async function todas(tabela, colunas, ordem) {
  const { data, error } = await banco.from(tabela).select(colunas).order(ordem, { ascending: false }).limit(1000);
  if (error) throw error;
  return data;
}

async function carregar() {
  const meu = ++pedido;
  $("sugestao").hidden = false;
  $("moradores").hidden = Boolean(casa.adultos);
  if (!casa.adultos) {
    $("sugestao-listas").hidden = true;
    return aviso("Para estimar o consumo, quantas pessoas moram na casa?");
  }
  aviso("Calculando…");
  let notas, manuais, marcas, ajustes;
  try {
    [notas, manuais, marcas, ajustes] = await Promise.all([
      todas("notas", "data, itens(nome, unidade, consumo)", "data"),
      todas("manuais", "nome, unidade, consumo, data", "data"),
      todas("marcas", "produto, tipo, data", "data"),
      todas("ajustes", "chave, categoria, oculto", "chave"),
    ]);
  } catch {
    return aviso("Não consegui carregar. Tente de novo.");
  }
  if (meu !== pedido) return;
  const compras = [
    ...notas.flatMap((n) => n.itens.map((i) => ({ ...i, data: n.data }))),
    ...manuais.map((m) => ({ ...m, manual: true })),
  ];
  const l = montarLista({ compras, marcas, ajustes, adultos: casa.adultos, criancas: casa.criancas, hoje: hoje() });
  $("sugestao-listas").hidden = false;
  aviso(!compras.length
    ? "Salve uma nota para receber sugestões."
    : l.comprar.length
      ? `Para durar os próximos ${l.intervalo} dias:`
      : `Nada deve acabar nos próximos ${l.intervalo} dias.`);

  $("comprar").replaceChildren(...l.comprar.map((p) => linha(
    p, `${numero(p.levar)} ${p.unidade}`,
    `${prazo(p.dias)}${p.inicial ? " · estimativa inicial" : ""}`,
    [
      // Só é erro quando o app disse que já tinha acabado; "acaba em 3 dias" e ainda ter é esperado.
      botao("Ainda tenho", marcar(p, "tenho", p.dias === 0 ? "sobrou" : null)),
      botao("Já acabou", marcar(p, "acabou", "acerto")),
      botao("Esconder", esconder(p, true)),
    ],
  )));
  preencher("tem", l.tem.map((p) => linha(
    p, `${numero(p.estoque)} ${p.unidade}`, `${prazo(p.dias)}${p.inicial ? " · estimativa inicial" : ""}`,
    [botao("Já acabou", marcar(p, "acabou", "faltou")), botao("Esconder", esconder(p, true))],
  )));
  preencher("sem", l.semEstimativa.map((p) => linha(
    p, "", "Diga o que é, ou aguarde a próxima compra dele.", [seletor(p), botao("Esconder", esconder(p, true))],
  )));
  preencher("escondidos", l.escondidos.map((p) => linha(p, "", "", [botao("Mostrar", esconder(p, false))])));
}

$("o-que-comprar").addEventListener("click", () => {
  aberta = true;
  carregar();
});

$("moradores").addEventListener("submit", async (e) => {
  e.preventDefault();
  const adultos = Number($("adultos").value);
  const criancas = Number($("criancas").value);
  const { error } = await banco.rpc("definir_moradores", { adultos, criancas });
  if (error) return aviso("Não consegui gravar. Tente de novo.");
  Object.assign(casa, { adultos, criancas });
  carregar();
});

$("mudar-moradores").addEventListener("click", () => {
  $("adultos").value = casa.adultos;
  $("criancas").value = casa.criancas;
  $("moradores").hidden = false;
});

$("manual").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  await gravar(banco.from("manuais").insert({
    nome: $("manual-nome").value.trim(),
    consumo: Number($("manual-qtd").value),
    unidade: $("manual-unidade").value,
    data: hoje(),
  }));
  form.reset();
});
