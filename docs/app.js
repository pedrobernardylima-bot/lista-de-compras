import { desentortar } from "./desentortar.js";
import { notaLida, notaDescartada } from "./conta.js";
import { registrar } from "./erros.js";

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
  notaDescartada();
  status("Lendo a nota…");
  try {
    const cabecalhos = { "content-type": "application/json" };
    if (chave) Object.assign(cabecalhos, { apikey: chave, authorization: `Bearer ${chave}` });
    const r = await fetch(endpoint, { method: "POST", headers: cabecalhos, body: JSON.stringify({ url }) });
    const nota = await r.json();
    if (!r.ok) throw new Error(nota.erro || "Não consegui ler a nota.");
    if (meu === pedido) {
      mostrar(nota);
      notaLida(nota, url);
    }
  } catch (e) {
    if (meu !== pedido) return;
    const motivo = e instanceof TypeError || e instanceof SyntaxError ? "Sem resposta do servidor." : e.message;
    status(motivo, true);
    registrar("leitura", { detalhe: motivo });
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
    li.dataset.codigo = i.codigo;
    li.append(nome, qtd);
    return li;
  }));
  $("resultado").hidden = false;
  const difere = nota.valorAPagar !== null && Math.abs(nota.valorAPagar - nota.somaDosItens) > 0.005;
  status(difere ? `Atenção: a nota cobra ${reais(nota.valorAPagar)}, diferente da soma dos itens.` : "Nota lida.");
}

const tela = document.createElement("canvas");
const detector = "BarcodeDetector" in window ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;

// Leitor ZXing servido pelo próprio app (sem CDN).
window.ZXingWASM.prepareZXingModule({
  overrides: { locateFile: (arquivo) => new URL(`vendor/${arquivo}`, document.baseURI).href },
});

async function tentar(imagem, x, y, largura, altura) {
  const escala = Math.min(1, 1600 / Math.max(largura, altura));
  tela.width = Math.round(largura * escala);
  tela.height = Math.round(altura * escala);
  const ctx = tela.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(imagem, x, y, largura, altura, 0, 0, tela.width, tela.height);
  const pixels = ctx.getImageData(0, 0, tela.width, tela.height);
  const [achado] = await window.ZXingWASM.readBarcodes(pixels, { formats: ["QRCode"], tryHarder: true });
  return achado?.text ?? null;
}

// O QR code da nota é denso: usa o leitor do aparelho, se houver, e depois o
// ZXing na imagem inteira e o centro dela em resolução maior.
async function decodificar(imagem, largura, altura) {
  try {
    const [achado] = (await detector?.detect(imagem)) ?? [];
    if (achado) return achado.rawValue;
  } catch {
    // Leitor do aparelho indisponível: segue com o ZXing.
  }
  const lado = Math.round(Math.min(largura, altura) * 0.7);
  return await tentar(imagem, 0, 0, largura, altura) ??
    await tentar(imagem, (largura - lado) / 2, (altura - lado) / 2, lado, lado);
}

async function lerLimpo(imagem) {
  const [achado] = await window.ZXingWASM.readBarcodes(imagem, { formats: ["QRCode"] });
  return achado?.text ?? null;
}

// Último recurso, para cupom granulado ou curvo: redesenha o código antes de ler.
function corrigir(imagem, largura, altura) {
  const escala = Math.min(1, 2600 / Math.max(largura, altura));
  tela.width = Math.round(largura * escala);
  tela.height = Math.round(altura * escala);
  const ctx = tela.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(imagem, 0, 0, tela.width, tela.height);
  return desentortar(ctx.getImageData(0, 0, tela.width, tela.height), lerLimpo);
}

function parar() {
  fluxo?.getTracks().forEach((t) => t.stop());
  fluxo = null;
  $("video").hidden = $("parar").hidden = true;
  $("camera").hidden = false;
}

async function procurar(atual, inicio, volta = 0) {
  if (fluxo !== atual) return;
  const v = $("video");
  let texto = null;
  try {
    if (v.videoWidth) {
      texto = await decodificar(v, v.videoWidth, v.videoHeight);
      // A correção é mais pesada: só a cada poucas voltas.
      if (!texto && volta % 8 === 4) texto = await corrigir(v, v.videoWidth, v.videoHeight);
    }
  } catch {
    parar();
    status("O leitor de QR code não carregou. Recarregue a página ou use o link.", true);
    return;
  }
  if (fluxo !== atual) return;
  if (texto) {
    parar();
    ler(texto);
    return;
  }
  if (Date.now() - inicio > 10000) {
    status(`Ainda não li (câmera ${v.videoWidth}×${v.videoHeight}). Encha a tela com o QR code, sem sombra, ou use uma foto.`);
  }
  setTimeout(procurar, 150, atual, inicio, volta + 1);
}

$("camera").addEventListener("click", async () => {
  $("camera").hidden = true;
  try {
    fluxo = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    $("video").srcObject = fluxo;
    $("video").hidden = $("parar").hidden = false;
    await $("video").play();
    status("Aponte para o QR code da nota.");
    procurar(fluxo, Date.now());
  } catch (e) {
    parar();
    status(`Não consegui abrir a câmera (${e.name}). Use uma foto ou o link.`, true);
  }
});
$("parar").addEventListener("click", () => { parar(); status(""); });

async function lerFoto(e) {
  const arquivo = e.target.files[0];
  e.target.value = "";
  if (!arquivo) return;
  parar();
  try {
    const imagem = await createImageBitmap(arquivo);
    status("Procurando o QR code…");
    const texto = await decodificar(imagem, imagem.width, imagem.height) ??
      await corrigir(imagem, imagem.width, imagem.height);
    if (!texto) {
      const motivo = `Não achei um QR code na foto (${imagem.width}×${imagem.height}).`;
      registrar("leitura", { detalhe: motivo });
      return status(motivo, true);
    }
    ler(texto);
  } catch {
    status("Não consegui abrir essa foto.", true);
  }
}
$("tirar").addEventListener("change", lerFoto);
$("foto").addEventListener("change", lerFoto);

$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  parar();
  ler($("link").value);
});

$("colar").addEventListener("click", async () => {
  parar();
  try {
    const texto = (await navigator.clipboard.readText()).trim();
    if (!texto) return status("Não há link copiado.", true);
    ler(texto);
  } catch {
    status("Não consegui colar. Use o campo abaixo.", true);
    $("link").focus();
  }
});

// Permite abrir o app já com a nota (atalho do celular): .../#nota=<link codificado>.
// Depois do "#" o link não é enviado ao servidor da página; é apagado da barra ao ler.
function lerDoEndereco() {
  if (!location.hash.startsWith("#nota=")) return;
  let link = location.hash.slice("#nota=".length);
  history.replaceState(null, "", location.pathname + location.search);
  try {
    if (!/^https?:\/\//i.test(link)) link = decodeURIComponent(link);
  } catch {
    return status("O link recebido está incompleto.", true);
  }
  ler(link);
}
window.addEventListener("hashchange", lerDoEndereco);
lerDoEndereco();
