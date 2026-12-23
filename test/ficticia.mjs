// Nota inventada, com a mesma estrutura da página do Paraná. Nunca salve notas reais aqui.
const item = (n, nome, codigo, qtd, total) => `
<tr id="Item + ${n}"><td valign="top">
  <span class="txtTit2">${nome}</span> <span class="RCod">(Código: ${codigo})</span><br></br>
  <span class="Rqtd"><strong>Qtde.:</strong>${qtd}</span>
  <span class="RUN"><strong>UN: </strong>un</span>
  <span class="RvlUnit"><strong>Vl. Unit.:</strong> 1</span></td>
  <td align="right" class="txtTit3 noWrap">Vl. Total<br></br><span class="valor">${total}</span></td></tr>`;

export const paginaFicticia = `
<div id="u20" class="txtTopo">Mercado Fict&#237;cio &amp; Cia</div>
<table id="tabResult">
${item(1, "Melancia Exemplo Kg", 1, "2,340", "14,04")}
${item(2, "Ovos 20x1", 2, "1", "10,00")}
${item(3, "Ovos 20x1", 2, "1", "10,00")}
${item(4, "Cafe Exemplo 500g", 3, "1", "9,49")}
</table>
<div id="totalNota">
  <label>Qtd. total de itens:</label> <span class="totalNumb">4</span>
  <label>Valor a pagar R$:</label> <span class="totalNumb txtMax">43,53</span>
</div>
<li><strong> Emissão: </strong>05/01/2026 10:00:00</li>
<li><strong>CPF: </strong>000.000.000-00 <strong>Nome: </strong>Fulano</li>`;
