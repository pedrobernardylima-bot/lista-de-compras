// Previsão de consumo: o que a casa ainda tem e o que deve acabar antes da próxima ida ao mercado.

// ano = consumo por adulto em um ano, na unidade indicada. validade = dias até estragar.
// Fonte: IBGE, POF 2017-2018, Tabela 6 (aquisição por pessoa no domicílio, média do Brasil):
// leite (kg lido como litro), arroz, feijão, açúcar (cristal + refinado), macarrão, farinha de
// trigo, ovos (3,328 kg, supondo 55 g por ovo), pão francês, carnes bovina e suína, frango,
// banana, tomate, cebola e batata. https://biblioteca.ibge.gov.br/visualizacao/livros/liv101704.pdf
// Os demais valores, as validades e o peso de 0,6 por criança são aproximações.
// Tudo é corrigido pelas compras e pelos toques "ainda tenho" e "já acabou".
// A ordem importa: "Bisc Maca" é biscoito, não fruta.
export const CATEGORIAS = [
  { id: "biscoito", nome: "Biscoito", unidade: "kg", ano: 5, validade: 60, busca: /\b(bisc|biscoito|bolacha)/ },
  { id: "leite", nome: "Leite", unidade: "l", ano: 25.808, validade: 90, busca: /^(?!.*\b(cond|condensado|po|doce|coco)\b).*\b(leite|lte)\b/ },
  { id: "cafe", nome: "Café", unidade: "kg", ano: 3, busca: /\bcafe\b/ },
  { id: "arroz", nome: "Arroz", unidade: "kg", ano: 19.763, busca: /\b(arroz|arz)\b/ },
  { id: "feijao", nome: "Feijão", unidade: "kg", ano: 5.908, busca: /\bfeij/ },
  { id: "acucar", nome: "Açúcar", unidade: "kg", ano: 9.752, busca: /\bacucar\b/ },
  { id: "sal", nome: "Sal", unidade: "kg", ano: 2, busca: /^sal\b/ },
  { id: "oleo", nome: "Óleo", unidade: "l", ano: 5, busca: /\boleo\b/ },
  { id: "macarrao", nome: "Macarrão", unidade: "kg", ano: 3.117, busca: /\b(macarrao|mac|espaguete)\b/ },
  { id: "farinha", nome: "Farinha de trigo", unidade: "kg", ano: 2.229, busca: /\bfar(inha)? (de )?trigo/ },
  { id: "molho", nome: "Molho de tomate", unidade: "kg", ano: 3, busca: /\b(molho|extrato)\b.*tom/ },
  { id: "ovos", nome: "Ovos", unidade: "un", ano: 61, validade: 30, busca: /\bovos?\b/ },
  { id: "pao", nome: "Pão", unidade: "kg", ano: 9.491, validade: 5, busca: /\bpao\b/ },
  { id: "bovina", nome: "Carne bovina", unidade: "kg", ano: 13.352, validade: 30, busca: /\b(patinho|alcatra|coxao|acem|contra ?file|picanha|maminha|bov|bovin[ao])\b/ },
  { id: "suina", nome: "Carne suína", unidade: "kg", ano: 4.88, validade: 30, busca: /\b(suin[ao]|bisteca|lombo|pernil)\b/ },
  { id: "frango", nome: "Frango", unidade: "kg", ano: 12.24, validade: 30, busca: /\b(frango|fgo|sobrecoxa)\b/ },
  { id: "banana", nome: "Banana", unidade: "kg", ano: 7.078, validade: 7, busca: /\bbanana\b/ },
  { id: "tomate", nome: "Tomate", unidade: "kg", ano: 4.209, validade: 8, busca: /\btomate\b/ },
  { id: "cebola", nome: "Cebola", unidade: "kg", ano: 3.104, validade: 30, busca: /\bcebola\b/ },
  { id: "batata", nome: "Batata", unidade: "kg", ano: 4.017, validade: 30, busca: /\bbatata\b/ },
  { id: "queijo", nome: "Queijo", unidade: "kg", ano: 3, validade: 20, busca: /\b(qjo|queijo|muss)/ },
  { id: "manteiga", nome: "Manteiga", unidade: "kg", ano: 1, validade: 60, busca: /\bmanteiga\b/ },
  { id: "requeijao", nome: "Requeijão", unidade: "kg", ano: 1.5, validade: 15, busca: /\breq(ueijao)?\b/ },
  { id: "fruta", nome: "Outras frutas", unidade: "kg", ano: 15, validade: 8, busca: /\b(melao|mamao|maca|laranja|melancia|abacaxi|uva|pera|manga)\b/ },
  { id: "sabonete", nome: "Sabonete líquido", unidade: "l", ano: 1.5, busca: /\bsab(onete)? liq/ },
  { id: "detergente", nome: "Detergente", unidade: "l", ano: 6, busca: /\bdeterg/ },
];
const PORID = new Map(CATEGORIAS.map((c) => [c.id, c]));

export const normalizar = (nome) =>
  nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export const categorizar = (nome) => CATEGORIAS.find((c) => c.busca.test(normalizar(nome)))?.id ?? null;

const dia = (iso) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86400000);

/** Intervalo médio entre idas ao mercado, entre 3 e 30 dias (7 sem histórico). */
export function intervaloDeCompras(datas) {
  const dias = [...new Set(datas)].map(dia).sort((a, b) => a - b);
  if (dias.length < 2) return 7;
  return Math.min(30, Math.max(3, Math.round((dias.at(-1) - dias[0]) / (dias.length - 1))));
}

/** Estima um produto. `compras`: [{data, consumo}]; `marcas`: [{data, tipo}]. */
export function estimar({ compras, marcas = [], categoria, unidade, adultos, criancas, hoje }) {
  const cat = PORID.get(categoria);
  const base = cat && cat.unidade === unidade ? (cat.ano / 365) * (adultos + 0.6 * criancas) : null;

  const eventos = [
    ...compras.map((c) => ({ dia: dia(c.data), ordem: 0, qtd: c.consumo })),
    ...marcas.map((m) => ({ dia: dia(m.data), ordem: 1, tipo: m.tipo })),
  ].sort((a, b) => a.dia - b.dia || a.ordem - b.ordem);

  // O consumo observado vai da primeira compra até a última compra ou o último "já acabou".
  const primeiro = Math.min(...compras.map((c) => dia(c.data)));
  const fins = new Set([
    ...compras.map((c) => dia(c.data)),
    ...marcas.filter((m) => m.tipo === "acabou").map((m) => dia(m.data)),
  ].filter((d) => d > primeiro));
  const fim = Math.max(primeiro, ...fins);
  const acabouNoFim = marcas.some((m) => m.tipo === "acabou" && dia(m.data) === fim);
  const usado = compras.filter((c) => dia(c.data) < fim || (acabouNoFim && dia(c.data) === fim))
    .reduce((s, c) => s + c.consumo, 0);
  const visto = fim - primeiro >= 3 ? usado / (fim - primeiro) : null;
  const peso = fins.size / (fins.size + 1);
  let porDia = visto && base ? (1 - peso) * base + peso * visto : visto ?? base;
  if (!porDia) return null;

  let lotes = [];
  let ultima = 0;
  let anterior = eventos[0].dia;
  const passar = (ate) => {
    let consumir = porDia * (ate - anterior);
    for (const lote of lotes) {
      const tirou = Math.min(lote.qtd, consumir);
      lote.qtd -= tirou;
      consumir -= tirou;
    }
    lotes = lotes.filter((l) => l.qtd > 1e-9 && !(cat?.validade && ate - l.dia > cat.validade));
    anterior = ate;
  };
  const estoqueAtual = () => lotes.reduce((s, l) => s + l.qtd, 0);
  for (const e of eventos) {
    passar(e.dia);
    if (e.tipo === "acabou") lotes = [];
    else if (e.tipo === "tenho") {
      if (estoqueAtual() < ultima / 2) {
        lotes = [{ qtd: ultima / 2, dia: e.dia }];
        porDia *= 0.85; // sobrou mais do que o previsto: a casa consome menos
      }
    } else {
      lotes.push({ qtd: e.qtd, dia: e.dia });
      ultima = e.qtd;
    }
  }
  passar(Math.max(dia(hoje), anterior));
  const estoque = estoqueAtual();
  let dias = estoque / porDia;
  if (cat?.validade && lotes.length) dias = Math.min(dias, lotes.at(-1).dia + cat.validade - dia(hoje));
  return { porDia, estoque, dias: Math.max(0, Math.floor(dias)), ultima, inicial: fins.size === 0 };
}

/** Quanto levar para durar até a ida seguinte. */
export function quantidade({ porDia, estoque }, intervalo, unidade) {
  const falta = Math.max(0, porDia * intervalo - estoque);
  return unidade === "un" ? Math.max(1, Math.ceil(falta)) : Math.max(0.1, Math.ceil(falta * 10) / 10);
}

/** Junta compras, itens manuais, marcas e ajustes numa lista por tipo de produto. */
export function montarLista({ compras, marcas, ajustes, adultos, criancas, hoje }) {
  const ajuste = new Map(ajustes.map((a) => [a.chave, a]));
  const produtos = new Map();
  for (const c of compras) {
    const porNome = `nome:${normalizar(c.nome)}`;
    const categoria = ajuste.get(porNome)?.categoria ?? categorizar(c.nome);
    const chave = `${categoria ?? porNome}|${c.unidade}`;
    let p = produtos.get(chave);
    if (!p) {
      p = { chave, porNome, categoria, unidade: c.unidade, nome: PORID.get(categoria)?.nome ?? c.nome, compras: [] };
      produtos.set(chave, p);
    }
    p.compras.push({ data: c.data, consumo: Number(c.consumo) });
  }
  const intervalo = intervaloDeCompras(compras.filter((c) => !c.manual).map((c) => c.data));
  const lista = { intervalo, comprar: [], tem: [], semEstimativa: [], escondidos: [] };
  for (const p of produtos.values()) {
    if (ajuste.get(p.chave)?.oculto) {
      lista.escondidos.push(p);
      continue;
    }
    const e = estimar({
      compras: p.compras, marcas: marcas.filter((m) => m.produto === p.chave),
      categoria: p.categoria, unidade: p.unidade, adultos, criancas, hoje,
    });
    if (!e) lista.semEstimativa.push(p);
    else if (e.dias < intervalo) lista.comprar.push({ ...p, ...e, levar: quantidade(e, intervalo, p.unidade) });
    else lista.tem.push({ ...p, ...e });
  }
  lista.comprar.sort((a, b) => a.dias - b.dias || a.nome.localeCompare(b.nome));
  lista.tem.sort((a, b) => a.dias - b.dias);
  return lista;
}
