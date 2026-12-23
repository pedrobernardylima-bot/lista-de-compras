import test from "node:test";
import assert from "node:assert/strict";
import { comparar } from "../docs/preco.js";

test("compara o preço por unidade com a compra anterior", () => {
  const alta = comparar(5.5, 5, "l", "2026-01-05");
  assert.equal(alta.classe, "subiu");
  assert.match(alta.texto, /10% acima de .*05\/01\/2026/);
  assert.equal(comparar(4, 5, "kg", "2026-01-05").classe, "caiu");
  assert.match(comparar(5.001, 5, "un", "2026-01-05").texto, /igual a/);
});
