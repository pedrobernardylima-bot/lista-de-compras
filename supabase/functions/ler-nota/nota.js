// Leitura da página pública de consulta da NFC-e do Paraná.
// Extrai só mercado, data, itens e total. CPF e nome do consumidor nunca são lidos.

const HOSTS = ["www.fazenda.pr.gov.br"];

/** Valida o endereço do QR code. Devolve a URL ou lança Error. */
export function validarUrl(texto) {
  let url;
  try {
    url = new URL(String(texto).trim());
  } catch {
    throw new Error("O código lido não é um endereço de nota.");
  }
  if (url.protocol === "http:") url.protocol = "https:";
  const ok = url.protocol === "https:" && HOSTS.includes(url.hostname) && !url.port &&
    !url.username && !url.password && url.pathname === "/nfce/qrcode" &&
    /^\d{44}\|/.test(url.searchParams.get("p") ?? "");
  if (!ok) throw new Error("Só leio o QR code de NFC-e do Paraná.");
  return url;
}

const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

const limpar = (s) =>
  s.replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&(\w+);/g, (m, n) => ENTIDADES[n] ?? m)
    .replace(/\s+/g, " ")
    .trim();

const numero = (s) => Number(s.replace(/\./g, "").replace(",", "."));

function campo(bloco, classe) {
  const m = bloco.match(new RegExp(`<span class="${classe}"[^>]*>([\\s\\S]*?)</span>`));
  return m ? limpar(m[1]) : "";
}

/** Unidade real e tamanho da embalagem: a coluna "UN" da nota vem sempre "un". */
export function medida(nome, quantidade) {
  const caixa = nome.match(/\b(\d+)x1\b/i);
  if (caixa) return { unidade: "un", porEmbalagem: Number(caixa[1]) };
  const t = nome.match(/(\d+(?:[.,]\d+)?)\s?(kg|g|ml|lt|l)\b/i);
  if (t) {
    const u = t[2].toLowerCase();
    const valor = Number(t[1].replace(",", "."));
    if (u === "g") return { unidade: "kg", porEmbalagem: valor / 1000 };
    if (u === "kg") return { unidade: "kg", porEmbalagem: valor };
    if (u === "ml") return { unidade: "l", porEmbalagem: valor / 1000 };
    return { unidade: "l", porEmbalagem: valor };
  }
  if (/\bkg\b/i.test(nome) || !Number.isInteger(quantidade)) {
    return { unidade: "kg", porEmbalagem: 1 };
  }
  return { unidade: "un", porEmbalagem: 1 };
}

const arred = (n, casas) => Math.round(n * 10 ** casas) / 10 ** casas;

/** Soma as linhas repetidas do mesmo código. */
export function agrupar(linhas) {
  const porCodigo = new Map();
  for (const l of linhas) {
    const chave = l.codigo || l.nome;
    const atual = porCodigo.get(chave);
    if (atual) {
      atual.quantidade = arred(atual.quantidade + l.quantidade, 3);
      atual.total = arred(atual.total + l.total, 2);
    } else {
      porCodigo.set(chave, { ...l });
    }
  }
  return [...porCodigo.values()].map((i) => {
    const m = medida(i.nome, i.quantidade);
    return { ...i, unidade: m.unidade, consumo: arred(i.quantidade * m.porEmbalagem, 3) };
  });
}

export function lerNota(html) {
  const linhas = [];
  for (const [, bloco] of html.matchAll(/<tr id="Item \+ \d+"[^>]*>([\s\S]*?)<\/tr>/g)) {
    const depois = (classe) => campo(bloco.replace(/<strong>[\s\S]*?<\/strong>/g, ""), classe);
    const linha = {
      nome: campo(bloco, "txtTit2"),
      codigo: campo(bloco, "RCod").replace(/\D/g, ""),
      quantidade: numero(depois("Rqtd")),
      total: numero(campo(bloco, "valor")),
    };
    if (!linha.nome || !(linha.quantidade > 0) || !Number.isFinite(linha.total)) {
      throw new Error("Não entendi uma das linhas da nota.");
    }
    linhas.push(linha);
  }
  if (!linhas.length) throw new Error("A página não mostrou nenhum item.");

  const rotulo = (texto) => {
    const m = html.match(new RegExp(`${texto}[^<]*</label>\\s*<span[^>]*>([^<]*)</span>`));
    return m ? numero(limpar(m[1])) : null;
  };
  const data = limpar(html).match(/Emissão: (\d{2})\/(\d{2})\/(\d{4})/);
  const mercado = html.match(/class="txtTopo"[^>]*>([\s\S]*?)<\/div>/);
  const linhasEsperadas = rotulo("Qtd\\. total de itens");
  if (linhasEsperadas !== null && linhasEsperadas !== linhas.length) {
    throw new Error(`A nota tem ${linhasEsperadas} itens, mas só li ${linhas.length}.`);
  }

  return {
    mercado: mercado ? limpar(mercado[1]) : "",
    data: data ? `${data[3]}-${data[2]}-${data[1]}` : null,
    linhas: linhas.length,
    somaDosItens: arred(linhas.reduce((s, l) => s + l.total, 0), 2),
    valorAPagar: rotulo("Valor a pagar"),
    itens: agrupar(linhas),
  };
}
