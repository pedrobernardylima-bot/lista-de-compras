const $ = (id) => document.getElementById(id);
const { endpoint, chave } = window.CONFIG;
let fluxo = null;
let pedido = 0;

const status = (texto, erro = false) => {
  $("status").textContent = texto;
  $("status").classList.toggle("erro", erro);
};

const formato = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const reais = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

async function ler(url) {
  const meu = ++pedido;
  $("resultado").hidden = true;
  status("Lendo a nota…");
  try {
    const cabecalhos = { "content-type": "application/json" };
    if (chave) Object.assign(cabecalhos, { apikey: chave, authorization: `Bearer ${chave}` });
    const r = await fetch(endpoint, { method: "POST", headers: cabecalhos, body: JSON.stringify({ url }) });
    const nota = await r.json();
    if (!r.ok) throw new Error(nota.erro || "Não consegui ler a nota.");
    if (meu === pedido) mostrar(nota);
  } catch (e) {
    if (meu !== pedido) return;
    status(e instanceof TypeError || e instanceof SyntaxError ? "Sem resposta do servidor." : e.message, true);
  }
}

function mostrar(nota) {
  const data = nota.data ? nota.data.split("-").reverse().join("/") : "data não lida";
  $("mercado").textContent = nota.mercado || "Mercado";
  $("resumo").textContent =
    `${data} · ${nota.itens.length} itens (${nota.linhas} linhas) · ${reais(nota.somaDosItens)}`;
  $("itens").replaceChildren(...nota.itens.map((i) => {
    const li = document.createElement("li");
    const nome = document.createElement("span");
    const qtd = document.createElement("strong");
    nome.textContent = i.nome;
    qtd.textContent = `${formato(i.consumo)} ${i.unidade}`;
    li.append(nome, qtd);
    return li;
  }));
  $("resultado").hidden = false;
  const difere = nota.valorAPagar !== null && Math.abs(nota.valorAPagar - nota.somaDosItens) > 0.005;
  status(difere ? `Atenção: a nota cobra ${reais(nota.valorAPagar)}, diferente da soma dos itens.` : "Nota lida.");
}

const tela = document.createElement("canvas");
function decodificar(imagem, largura, altura) {
  const escala = Math.min(1, 1600 / Math.max(largura, altura));
  tela.width = Math.round(largura * escala);
  tela.height = Math.round(altura * escala);
  const ctx = tela.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(imagem, 0, 0, tela.width, tela.height);
  const { data } = ctx.getImageData(0, 0, tela.width, tela.height);
  return window.jsQR(data, tela.width, tela.height)?.data ?? null;
}

function parar() {
  fluxo?.getTracks().forEach((t) => t.stop());
  fluxo = null;
  $("video").hidden = $("parar").hidden = true;
  $("camera").hidden = false;
}

function procurar() {
  if (!fluxo) return;
  const v = $("video");
  const texto = v.videoWidth ? decodificar(v, v.videoWidth, v.videoHeight) : null;
  if (texto) {
    parar();
    ler(texto);
    return;
  }
  setTimeout(procurar, 150);
}

$("camera").addEventListener("click", async () => {
  $("camera").hidden = true;
  try {
    fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    $("video").srcObject = fluxo;
    $("video").hidden = $("parar").hidden = false;
    await $("video").play();
    status("Aponte para o QR code da nota.");
    procurar();
  } catch {
    parar();
    status("Não consegui abrir a câmera. Use uma foto ou o link.", true);
  }
});
$("parar").addEventListener("click", () => { parar(); status(""); });

$("foto").addEventListener("change", async (e) => {
  const arquivo = e.target.files[0];
  e.target.value = "";
  if (!arquivo) return;
  parar();
  try {
    const imagem = await createImageBitmap(arquivo);
    const texto = decodificar(imagem, imagem.width, imagem.height);
    if (!texto) return status("Não achei um QR code na foto.", true);
    ler(texto);
  } catch {
    status("Não consegui abrir essa foto.", true);
  }
});

$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  parar();
  ler($("link").value);
});
