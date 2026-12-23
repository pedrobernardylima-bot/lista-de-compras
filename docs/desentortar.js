// Recupera QR codes de cupom que os leitores não localizam (impressão granulada,
// papel curvo): acha os três quadrados dos cantos, ajusta uma grade flexível aos
// quadrados de alinhamento e redesenha o código limpo para o ZXing decifrar.

// Posições dos quadrados de alinhamento por versão do QR code (ISO/IEC 18004).
const ALINHAMENTO = {
  2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42],
  9: [6, 26, 46], 10: [6, 28, 50], 11: [6, 30, 54], 12: [6, 32, 58], 13: [6, 34, 62],
};

function mediaLocal(v, w, h, raio) {
  const soma = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let linha = 0;
    for (let x = 0; x < w; x++) {
      linha += v[y * w + x];
      soma[(y + 1) * (w + 1) + x + 1] = soma[y * (w + 1) + x + 1] + linha;
    }
  }
  const saida = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - raio), y1 = Math.min(h, y + raio + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - raio), x1 = Math.min(w, x + raio + 1);
      saida[y * w + x] = (soma[y1 * (w + 1) + x1] - soma[y0 * (w + 1) + x1] -
        soma[y1 * (w + 1) + x0] + soma[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    }
  }
  return saida;
}

/** Cinza reduzido, suavizado e centrado na claridade local: negativo é tinta. */
function preparar({ data, width, height }, lado, raio, area = { x: 0, y: 0, w: width, h: height }) {
  const escala = Math.min(1, lado / Math.max(area.w, area.h));
  const w = Math.round(area.w * escala), h = Math.round(area.h * escala);
  const soma = new Float32Array(w * h), n = new Uint32Array(w * h);
  for (let y = 0; y < area.h; y++) {
    const destino = Math.min(h - 1, Math.floor(y * escala)) * w;
    for (let x = 0; x < area.w; x++) {
      const i = ((area.y + y) * width + area.x + x) * 4, j = destino + Math.min(w - 1, Math.floor(x * escala));
      soma[j] += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      n[j]++;
    }
  }
  const cinza = soma.map((s, i) => s / n[i]);
  const suave = mediaLocal(mediaLocal(cinza, w, h, raio), w, h, raio);
  const fundo = mediaLocal(cinza, w, h, Math.round(lado / 12));
  return { v: suave.map((s, i) => s - fundo[i]), w, h, escala, area };
}

function manchas({ v, w, h }, corte) {
  const visto = new Uint8Array(w * h), pilha = new Int32Array(w * h), lista = [];
  for (let inicio = 0; inicio < w * h; inicio++) {
    if (visto[inicio] || v[inicio] >= corte) continue;
    let topo = 0, area = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    pilha[topo++] = inicio;
    visto[inicio] = 1;
    while (topo) {
      const p = pilha[--topo], x = p % w, y = (p - x) / w;
      area++;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < w * h && !visto[q] && v[q] < corte) {
          visto[q] = 1;
          pilha[topo++] = q;
        }
      }
    }
    const largura = x1 - x0 + 1, altura = y1 - y0 + 1;
    if (area >= 9 && largura >= 3 && altura >= 3) {
      lista.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, largura, altura, area, cheio: area / (largura * altura) });
    }
  }
  return lista;
}

/**
 * Quadrado de canto: miolo cheio de 3 módulos, anel claro a 2 módulos do centro
 * e anel escuro a 3. O anel de fora pode estar colado em sombra ou fundo escuro.
 * Os anéis são testados em vários ângulos, para aceitar a foto inclinada.
 */
function cantos(imagem, corte) {
  const achados = [];
  for (const m of manchas(imagem, corte)) {
    const forma = m.largura / m.altura;
    if (m.cheio < 0.45 || m.area < 36 || forma < 0.55 || forma > 1.8) continue;
    const modulo = Math.sqrt(m.area) / 3;
    let nota = 0;
    for (let grau = -42; grau <= 45; grau += 7) {
      const cos = Math.cos(grau * Math.PI / 180) * modulo, sen = Math.sin(grau * Math.PI / 180) * modulo;
      const escuros = (r) => {
        let n = 0;
        for (let i = -4; i < 4; i++) {
          const t = (i / 4) * r;
          for (const [x, y] of [[t, -r], [r, t], [-t, r], [-r, -t]]) {
            if (valor(imagem, m.x + x * cos - y * sen, m.y + x * sen + y * cos) < corte / 2) n++;
          }
        }
        return n / 32;
      };
      nota = Math.max(nota, escuros(3) - escuros(2));
      if (nota > 0.85) break;
    }
    if (nota > 0.5) achados.push({ x: m.x, y: m.y, modulo, nota });
  }
  return achados.sort((a, b) => b.nota - a.nota).slice(0, 12);
}

/** Entre os candidatos, o trio que forma um esquadro: [alto-esq, alto-dir, baixo-esq]. */
function esquadro(pontos) {
  let melhor = null;
  for (const a of pontos) {
    for (const b of pontos) {
      for (const c of pontos) {
        if (a === b || a === c || b === c) continue;
        const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - a.x, vy = c.y - a.y;
        if (ux * vy - uy * vx <= 0) continue;
        const u = Math.hypot(ux, uy), v = Math.hypot(vx, vy);
        const modulo = (a.modulo + b.modulo + c.modulo) / 3;
        if (u < 14 * modulo) continue;
        const erro = Math.abs(ux * vx + uy * vy) / (u * v) + Math.abs(u - v) / Math.max(u, v);
        if (erro < 0.45 && (!melhor || erro < melhor.erro)) {
          melhor = { erro, pontos: [a, b, c], modulo, distancia: (u + v) / 2 };
        }
      }
    }
  }
  return melhor;
}

function inverter(m) {
  const n = m.length;
  const a = m.map((linha, i) => [...linha, ...Array.from({ length: n }, (_, j) => Number(i === j))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let l = c + 1; l < n; l++) if (Math.abs(a[l][c]) > Math.abs(a[p][c])) p = l;
    [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c];
    for (let j = 0; j < 2 * n; j++) a[c][j] /= d;
    for (let l = 0; l < n; l++) {
      if (l === c) continue;
      const f = a[l][c];
      for (let j = 0; j < 2 * n; j++) a[l][j] -= f * a[c][j];
    }
  }
  return a.map((linha) => linha.slice(n));
}

const nucleo = (a, b) => {
  const r2 = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  return r2 ? r2 * Math.log(r2) / 2 : 0;
};

/** Spline de placa fina: cada ponto consultado é uma soma ponderada dos controles. */
function pesos(controle, consultas) {
  const n = controle.length;
  const sistema = Array.from({ length: n + 3 }, () => new Array(n + 3).fill(0));
  controle.forEach((p, i) => {
    controle.forEach((q, j) => (sistema[i][j] = nucleo(p, q)));
    [1, p[0], p[1]].forEach((t, k) => (sistema[i][n + k] = sistema[n + k][i] = t));
  });
  const inversa = inverter(sistema);
  return consultas.map((q) => {
    const base = [...controle.map((p) => nucleo(q, p)), 1, q[0], q[1]];
    return Float64Array.from({ length: n }, (_, j) => base.reduce((s, b, k) => s + b * inversa[k][j], 0));
  });
}

function valor({ v, w, h }, x, y) {
  x = Math.max(0, Math.min(w - 1.001, x));
  y = Math.max(0, Math.min(h - 1.001, y));
  const i = x | 0, j = y | 0, fx = x - i, fy = y - j, p = j * w + i;
  return v[p] * (1 - fx) * (1 - fy) + v[p + 1] * fx * (1 - fy) + v[p + w] * (1 - fx) * fy + v[p + w + 1] * fx * fy;
}

/** Módulos fixos de todo QR code, com a cor esperada (true = escuro). */
function fixos(n, posicoes) {
  const mapa = new Map();
  const por = (l, c, escuro) => mapa.set(l * n + c, escuro);
  for (let l = 0; l < 8; l++) {
    for (let c = 0; c < 8; c++) {
      const escuro = l < 7 && c < 7 && (l === 0 || l === 6 || c === 0 || c === 6 || (l >= 2 && l <= 4 && c >= 2 && c <= 4));
      por(l, c, escuro); por(l, n - 1 - c, escuro); por(n - 1 - l, c, escuro);
    }
  }
  for (let i = 8; i < n - 8; i++) { por(6, i, i % 2 === 0); por(i, 6, i % 2 === 0); }
  const alinhamentos = [];
  const fim = posicoes.at(-1);
  for (const l of posicoes) {
    for (const c of posicoes) {
      if ((l === 6 && c === 6) || (l === 6 && c === fim) || (l === fim && c === 6)) continue;
      alinhamentos.push([c + 0.5, l + 0.5]);
      for (let dl = -2; dl <= 2; dl++) {
        for (let dc = -2; dc <= 2; dc++) por(l + dl, c + dc, Math.max(Math.abs(dl), Math.abs(dc)) !== 1);
      }
    }
  }
  return { mapa, alinhamentos };
}

/** Ajusta a grade de uma versão e devolve a posição de cada módulo na foto. */
function ajustar(imagem, trio, versao) {
  const n = 17 + 4 * versao;
  const { mapa, alinhamentos } = fixos(n, ALINHAMENTO[versao]);
  const [a, b, c] = trio.pontos;
  const controle = [[3.5, 3.5], [n - 3.5, 3.5], [3.5, n - 3.5]];
  const foto = [a, b, c].map((p) => [p.x, p.y]);
  const passoU = [(b.x - a.x) / (n - 7), (b.y - a.y) / (n - 7)];
  const passoV = [(c.x - a.x) / (n - 7), (c.y - a.y) / (n - 7)];

  // Procura um alinhamento de cada vez, do mais perto do canto ao mais distante,
  // prevendo a posição a partir dos pontos já achados.
  for (const alvo of [...alinhamentos].sort((p, q) => p[0] + p[1] - q[0] - q[1])) {
    let previsto;
    if (controle.length === 3) {
      previsto = [0, 1].map((k) => foto[0][k] + passoU[k] * (alvo[0] - 3.5) + passoV[k] * (alvo[1] - 3.5));
    } else {
      const [w] = pesos(controle, [alvo]);
      previsto = [0, 1].map((k) => w.reduce((s, x, i) => s + x * foto[i][k], 0));
    }
    let melhor = -Infinity, onde = previsto;
    const alcance = Math.ceil(trio.modulo * 2);
    for (let dy = -alcance; dy <= alcance; dy++) {
      for (let dx = -alcance; dx <= alcance; dx++) {
        let nota = -(dx * dx + dy * dy) / (trio.modulo * trio.modulo);
        for (let l = -2; l <= 2; l++) {
          for (let k = -2; k <= 2; k++) {
            const escuro = Math.max(Math.abs(l), Math.abs(k)) !== 1;
            const x = previsto[0] + dx + k * passoU[0] + l * passoV[0];
            const y = previsto[1] + dy + k * passoU[1] + l * passoV[1];
            nota += Math.max(-40, Math.min(40, valor(imagem, x, y) * (escuro ? -1 : 1))) / 25;
          }
        }
        if (nota > melhor) { melhor = nota; onde = [previsto[0] + dx, previsto[1] + dy]; }
      }
    }
    controle.push(alvo);
    foto.push(onde);
  }

  // Refino conjunto: move cada ponto enquanto os módulos fixos melhorarem.
  const consultas = [...mapa.keys()].map((k) => [(k % n) + 0.5, Math.floor(k / n) + 0.5]);
  const sinais = [...mapa.values()].map((escuro) => (escuro ? -1 : 1));
  const w = pesos(controle, consultas);
  const xs = w.map((p) => p.reduce((s, x, i) => s + x * foto[i][0], 0));
  const ys = w.map((p) => p.reduce((s, x, i) => s + x * foto[i][1], 0));
  const notaDe = (i, dx, dy) => {
    let s = 0;
    for (let q = 0; q < w.length; q++) {
      s += Math.max(-40, Math.min(40, valor(imagem, xs[q] + w[q][i] * dx, ys[q] + w[q][i] * dy) * sinais[q]));
    }
    return s / w.length;
  };
  let nota = notaDe(0, 0, 0);
  for (const passo of [8, 5, 3, 2, 1, 0.5]) {
    for (let volta = 0, mudou = true; mudou && volta < 20; volta++) {
      mudou = false;
      for (let i = 0; i < controle.length; i++) {
        for (const [dx, dy] of [[passo, 0], [-passo, 0], [0, passo], [0, -passo]]) {
          const nova = notaDe(i, dx, dy);
          if (nova > nota + 0.001) {
            nota = nova;
            mudou = true;
            foto[i] = [foto[i][0] + dx, foto[i][1] + dy];
            for (let q = 0; q < w.length; q++) { xs[q] += w[q][i] * dx; ys[q] += w[q][i] * dy; }
          }
        }
      }
    }
  }
  return { n, mapa, controle, foto, nota };
}

/** Lê cada módulo na grade ajustada e desenha o código limpo. */
function redesenhar(imagem, { n, mapa, controle, foto }, raio, corte) {
  const consultas = [];
  for (let l = 0; l < n; l++) {
    for (let c = 0; c < n; c++) {
      for (const dy of [-raio, 0, raio]) for (const dx of [-raio, 0, raio]) consultas.push([c + 0.5 + dx, l + 0.5 + dy]);
    }
  }
  const w = pesos(controle, consultas);
  const escala = 6, borda = 4, lado = (n + 2 * borda) * escala;
  const data = new Uint8ClampedArray(lado * lado * 4).fill(255);
  for (let m = 0; m < n * n; m++) {
    let soma = 0;
    for (let a = 0; a < 9; a++) {
      let x = 0, y = 0;
      w[m * 9 + a].forEach((p, i) => { x += p * foto[i][0]; y += p * foto[i][1]; });
      soma += valor(imagem, x, y);
    }
    if (!(mapa.get(m) ?? soma / 9 < corte)) continue;
    const l = Math.floor(m / n) + borda, c = (m % n) + borda;
    for (let y = l * escala; y < (l + 1) * escala; y++) {
      for (let x = c * escala; x < (c + 1) * escala; x++) data.fill(0, (y * lado + x) * 4, (y * lado + x) * 4 + 3);
    }
  }
  return { data, width: lado, height: lado };
}

/** Recorte da foto original em volta do código achado, com folga. */
function recorte({ escala, area }, { pontos: [a, b, c], modulo }, { width, height }) {
  const quatro = [a, b, c, { x: b.x + c.x - a.x, y: b.y + c.y - a.y }];
  const folga = 7 * modulo;
  const de = (v, inicio) => inicio + v / escala;
  const x0 = Math.max(0, Math.floor(de(Math.min(...quatro.map((p) => p.x)) - folga, area.x)));
  const y0 = Math.max(0, Math.floor(de(Math.min(...quatro.map((p) => p.y)) - folga, area.y)));
  const x1 = Math.min(width, Math.ceil(de(Math.max(...quatro.map((p) => p.x)) + folga, area.x)));
  const y1 = Math.min(height, Math.ceil(de(Math.max(...quatro.map((p) => p.y)) + folga, area.y)));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

async function decifrar(imagem, trio, ler) {
  const estimada = Math.round((trio.distancia / trio.modulo + 7 - 17) / 4);
  const ajustes = Object.keys(ALINHAMENTO).map(Number)
    .filter((v) => Math.abs(v - estimada) <= 2)
    .map((v) => ajustar(imagem, trio, v))
    .sort((p, q) => q.nota - p.nota);
  for (const ajuste of ajustes.slice(0, 2)) {
    for (const amostra of [0.15, 0.3]) {
      for (const limiar of [-6, 0, -14, 6]) {
        const texto = await ler(redesenhar(imagem, ajuste, amostra, limiar));
        if (texto) return texto;
      }
    }
  }
  return null;
}

/**
 * Tenta recuperar o QR code de uma imagem ({ data RGBA, width, height }).
 * `ler(imagemLimpa)` deve devolver o texto ou null.
 */
export async function desentortar(original, ler) {
  let decifragens = 0;
  for (const [lado, raio, corte] of [[1000, 3, -8], [800, 2, -8], [1000, 2, 0], [700, 1, -8], [1200, 4, -12], [1400, 1, -8]]) {
    const inteira = preparar(original, lado, raio);
    const achado = esquadro(cantos(inteira, corte));
    if (!achado) continue;
    // Com o código localizado, refaz a preparação só nele: a distância da foto deixa de importar.
    const area = recorte(inteira, achado, original);
    for (const [l, r, c] of [[900, 3, -8], [700, 2, -8], [900, 2, 0]]) {
      const perto = preparar(original, l, r, area);
      const trio = esquadro(cantos(perto, c));
      if (!trio) continue;
      const texto = await decifrar(perto, trio, ler);
      if (texto) return texto;
      if (++decifragens >= 5) return null;
    }
  }
  return null;
}
