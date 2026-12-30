// Conta acertos e erros da sugestão. Meta combinada: 8 certas em cada 10 e nenhum essencial faltando.
export const TIPOS = {
  acerto: "Sugestão certa",
  sobrou: "Sugeriu, mas ainda tinha",
  faltou: "Faltou sem aviso",
  leitura: "Nota não foi lida",
  outro: "Outro erro",
};

export function resumir(registros, hoje, dias = 30) {
  const inicio = new Date(Date.parse(`${hoje}T00:00:00Z`) - (dias - 1) * 86400000).toISOString().slice(0, 10);
  const conta = Object.fromEntries(Object.keys(TIPOS).map((t) => [t, 0]));
  for (const r of registros) if (r.data >= inicio && r.data <= hoje) conta[r.tipo]++;
  const conferidas = conta.acerto + conta.sobrou;
  return { ...conta, conferidas, certas: conferidas ? Math.round((conta.acerto / conferidas) * 100) : null };
}
