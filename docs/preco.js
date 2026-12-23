const reais = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const dataBr = (iso) => iso.split("-").reverse().join("/");

export const precoPor = (preco, unidade) => `${reais(preco)}/${unidade}`;

/** Preço por kg, litro ou unidade desta compra contra o da anterior. */
export function comparar(atual, anterior, unidade, quando) {
  const agora = Math.round(atual * 100) / 100;
  const pct = Math.round(((agora - anterior) / anterior) * 100);
  const antes = `${precoPor(anterior, unidade)} em ${dataBr(quando)}`;
  if (!Number.isFinite(pct) || pct === 0) return { classe: "", texto: `${precoPor(agora, unidade)} · igual a ${antes}` };
  return {
    classe: pct > 0 ? "subiu" : "caiu",
    texto: `${precoPor(agora, unidade)} · ${Math.abs(pct)}% ${pct > 0 ? "acima" : "abaixo"} de ${antes}`,
  };
}
