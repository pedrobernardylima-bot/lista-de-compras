// Registro de erros: anota, mostra o indicador e permite copiar para consultar depois.
import { resumir, TIPOS } from "./indicador.js";

const $ = (id) => document.getElementById(id);
let banco = null;
let casa = null;
let registros = [];

const hoje = () => new Date().toLocaleDateString("sv");
const versao = () => document.querySelector(".versao").textContent.replace("versão ", "");
const dataBr = (iso) => iso.split("-").reverse().join("/");
const aviso = (texto) => ($("erros-aviso").textContent = texto);
const descrever = (r) => [dataBr(r.data), TIPOS[r.tipo], r.nome, r.detalhe, r.versao && `v${r.versao}`].filter(Boolean).join(" · ");

export function definirCasaErros(cliente, dados) {
  banco = cliente;
  casa = dados;
  $("erros").hidden = !casa;
  if (casa && $("erros").open) carregar();
}

/** Grava sem atrapalhar quem está usando: sem casa ou sem rede, apenas não registra. */
export async function registrar(tipo, { produto = null, nome = null, detalhe = null } = {}) {
  if (!casa) return false;
  const { error } = await banco.from("registros").upsert(
    { data: hoje(), tipo, produto, nome, detalhe, versao: versao() },
    { onConflict: "casa_id,data,tipo,produto", ignoreDuplicates: true },
  );
  if (!error && $("erros").open) carregar();
  return !error;
}

async function carregar() {
  const { data, error } = await banco.from("registros").select("id, data, tipo, nome, detalhe, versao")
    .order("data", { ascending: false }).order("id", { ascending: false }).limit(1000);
  if (error) return aviso("Não consegui carregar o registro.");
  registros = data;
  const r = resumir(registros, hoje());
  $("indicador").textContent = [
    r.certas === null
      ? "Sugestões certas: ainda sem toques para medir"
      : `Sugestões certas: ${r.certas}% (${r.acerto} de ${r.conferidas}) · meta 80%`,
    `Faltou sem aviso: ${r.faltou} · meta 0`,
    `Notas não lidas: ${r.leitura} · Outros erros: ${r.outro}`,
  ].join("\n");
  $("copiar-erros").hidden = !registros.length;
  $("lista-erros").replaceChildren(...registros.slice(0, 30).map((item) => {
    const li = document.createElement("li");
    const texto = document.createElement("span");
    const apagar = document.createElement("button");
    texto.textContent = descrever(item);
    apagar.type = "button";
    apagar.className = "pequeno";
    apagar.textContent = "Apagar";
    apagar.addEventListener("click", async () => {
      apagar.disabled = true;
      const { error } = await banco.from("registros").delete().eq("id", item.id);
      if (error) aviso("Não consegui apagar.");
      carregar();
    });
    li.append(texto, apagar);
    return li;
  }));
}

$("erros").addEventListener("toggle", () => $("erros").open && casa && carregar());

$("anotar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const ok = await registrar($("erro-tipo").value, { detalhe: $("erro-texto").value.trim() });
  aviso(ok ? "Anotado." : "Não consegui anotar. Tente de novo.");
  if (ok) form.reset();
});

$("copiar-erros").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(registros.map(descrever).join("\n"));
    aviso("Registro copiado.");
  } catch {
    aviso("Não consegui copiar.");
  }
});
