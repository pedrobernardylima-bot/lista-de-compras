import test from "node:test";
import assert from "node:assert/strict";
import { resumir } from "../docs/indicador.js";

test("calcula o indicador só com os últimos 30 dias", () => {
  const r = (data, tipo) => ({ data, tipo });
  const s = resumir([
    r("2026-03-30", "acerto"), r("2026-03-20", "acerto"), r("2026-03-10", "acerto"), r("2026-03-05", "sobrou"),
    r("2026-03-02", "faltou"), r("2026-02-01", "sobrou"),
  ], "2026-03-30");
  assert.equal(s.certas, 75);
  assert.equal(s.conferidas, 4);
  assert.equal(s.faltou, 1);
  assert.equal(resumir([], "2026-03-30").certas, null);
});
