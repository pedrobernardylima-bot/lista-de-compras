// Login, casa compartilhada, compras salvas e histórico de preço.
import { comparar, dataBr, precoPor } from "./preco.js";
import { comprasMudaram, definirCasa } from "./sugestao.js";
import { definirCasaErros } from "./erros.js";

const { supabaseUrl, anon } = window.CONFIG;
const $ = (id) => document.getElementById(id);
const banco = window.supabase.createClient(supabaseUrl, anon, { auth: { flowType: "pkce" } });

let casa = null;
let atual = null; // { nota, chave } da nota na tela

const convite = new URLSearchParams(location.search).get("convite");
if (convite) localStorage.setItem("convite", convite);

const aviso = (texto) => ($("conta-texto").textContent = texto);
const falhou = (erro) => aviso(erro.code === "P0001" ? erro.message : "Não deu certo. Tente de novo.");

function botaoSalvar() {
  $("salvar").hidden = !(casa && atual);
  $("salvar").disabled = false;
}

export function notaLida(nota, url) {
  let chave = "";
  try {
    chave = (new URL(url.trim()).searchParams.get("p") ?? "").slice(0, 44);
  } catch {
    // sem chave, não há como salvar
  }
  atual = /^\d{44}$/.test(chave) && nota.data ? { nota, chave } : null;
  botaoSalvar();
}

export function notaDescartada() {
  atual = null;
  botaoSalvar();
}

async function listarCompras() {
  const { data, error } = await banco.from("notas").select("mercado, data, total")
    .order("data", { ascending: false }).limit(30);
  if (error) return falhou(error);
  $("lista-compras").replaceChildren(...data.map((n) => {
    const li = document.createElement("li");
    const onde = document.createElement("span");
    const quanto = document.createElement("strong");
    onde.textContent = `${dataBr(n.data)} · ${n.mercado}`;
    quanto.textContent = Number(n.total).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    li.append(onde, quanto);
    return li;
  }));
  $("compras").hidden = !data.length;
}

async function atualizar(sessao) {
  casa = null;
  definirCasa(banco, null);
  definirCasaErros(banco, null);
  $("conta").hidden = false;
  $("entrar").hidden = $("nova-casa").hidden = $("acoes-conta").hidden = $("compras").hidden = true;
  if (!sessao) {
    aviso(localStorage.getItem("convite") ? "Entre para aceitar o convite." : "Entre para salvar as compras.");
    const ajustes = await fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: anon } })
      .then((r) => r.json()).catch(() => null);
    if (ajustes?.external?.google) $("entrar").hidden = false;
    else aviso("Salvar compras estará disponível quando o login for configurado.");
    botaoSalvar();
    return;
  }

  $("acoes-conta").hidden = false;
  const pendente = localStorage.getItem("convite");
  if (pendente) {
    const { error } = await banco.rpc("entrar_na_casa", { convite: pendente });
    if (!error || error.code === "P0001" || error.code === "22P02") {
      localStorage.removeItem("convite");
      history.replaceState(null, "", location.pathname);
    }
    if (error) alert(error.code === "P0001" ? error.message : "Convite inválido.");
  }
  const { data, error } = await banco.from("casas").select("id, nome, adultos, criancas").maybeSingle();
  if (error) return falhou(error);
  casa = data;
  $("nova-casa").hidden = Boolean(casa);
  $("convidar").hidden = !casa;
  aviso(casa ? `Casa: ${casa.nome}` : "Crie a sua casa para salvar as compras.");
  botaoSalvar();
  definirCasa(banco, casa);
  definirCasaErros(banco, casa);
  if (casa) await listarCompras();
}

$("entrar").addEventListener("click", async () => {
  const { error } = await banco.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: location.origin + location.pathname },
  });
  if (error) falhou(error);
});

$("sair").addEventListener("click", () => banco.auth.signOut());

$("nova-casa").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { error } = await banco.rpc("criar_casa", { nome: $("nome-casa").value });
  if (error) return falhou(error);
  const { data } = await banco.auth.getSession();
  atualizar(data.session);
});

$("convidar").addEventListener("click", async () => {
  const { data, error } = await banco.rpc("criar_convite");
  if (error) return falhou(error);
  const link = `${location.origin}${location.pathname}?convite=${data}`;
  try {
    if (navigator.share) await navigator.share({ title: "Lista de compras", url: link });
    else {
      await navigator.clipboard.writeText(link);
      aviso("Link de convite copiado. Vale por 7 dias.");
    }
  } catch {
    aviso(`Envie este link (vale 7 dias): ${link}`);
  }
});

function anotar(li, texto, classe = "") {
  li.querySelector("small")?.remove();
  const p = document.createElement("small");
  p.textContent = texto;
  p.className = classe;
  li.append(p);
}

$("salvar").addEventListener("click", async () => {
  if (!atual) return;
  const { nota, chave } = atual;
  $("salvar").disabled = true;
  const { data, error } = await banco.rpc("salvar_nota", {
    chave,
    mercado: nota.mercado,
    data: nota.data,
    total: nota.valorAPagar ?? nota.somaDosItens,
    itens: nota.itens.map(({ codigo, nome, unidade, consumo, total }) => ({ codigo, nome, unidade, consumo, total })),
  });
  if (atual?.chave !== chave) return;
  if (error) {
    $("salvar").disabled = false;
    $("status").textContent = error.code === "P0001" ? error.message : "Não consegui salvar. Tente de novo.";
    return;
  }
  $("salvar").hidden = true;
  $("status").textContent = data.length
    ? `Compra salva. ${data.length === 1 ? "1 item tem" : `${data.length} itens têm`} preço anterior.`
    : "Compra salva. A comparação aparece a partir da próxima compra neste mercado.";
  const antes = new Map(data.map((d) => [d.codigo, d]));
  for (const li of $("itens").children) {
    const item = nota.itens.find((i) => i.codigo === li.dataset.codigo);
    const d = antes.get(li.dataset.codigo);
    if (!item) continue;
    const preco = item.total / item.consumo;
    if (d) {
      const c = comparar(preco, Number(d.preco_anterior), item.unidade, d.data_anterior);
      anotar(li, c.texto, c.classe);
    } else {
      anotar(li, precoPor(preco, item.unidade));
    }
  }
  listarCompras();
  comprasMudaram();
});

// Tocar num item mostra as compras anteriores dele no mesmo mercado.
$("itens").addEventListener("click", async (e) => {
  const li = e.target.closest("li[data-codigo]");
  if (!li || !casa || !atual) return;
  const { data, error } = await banco.from("itens")
    .select("preco, unidade, notas!inner(data, cnpj)")
    .eq("codigo", li.dataset.codigo)
    .eq("notas.cnpj", atual.chave.slice(6, 20));
  if (error) return falhou(error);
  const linhas = data.sort((a, b) => b.notas.data.localeCompare(a.notas.data)).slice(0, 8)
    .map((i) => `${dataBr(i.notas.data)}: ${precoPor(Number(i.preco), i.unidade)}`);
  anotar(li, linhas.length ? linhas.join("\n") : "Ainda sem compras salvas deste item.");
});

// setTimeout: o supabase-js não permite chamar o banco de dentro do próprio aviso de sessão.
banco.auth.onAuthStateChange((evento, sessao) => {
  if (["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT"].includes(evento)) setTimeout(atualizar, 0, sessao);
});
