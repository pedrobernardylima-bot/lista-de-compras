# lista-de-compras

App que vai sugerir o que comprar no mercado a partir das notas fiscais e do consumo da casa.

## O que já faz

- Lê o QR code de uma NFC-e do Paraná (câmera, foto ou link; `docs/desentortar.js` recupera cupom granulado ou curvo), soma os repetidos e mostra a lista com peso ou volume.
- Com login, salva a compra numa casa compartilhada (convite por link), recusa nota repetida e compara o preço por kg, litro ou unidade com a compra anterior no mesmo mercado.
- **O que comprar:** estima o que ainda há em casa pelo número de moradores e pelas compras, e lista o que deve acabar antes da próxima ida ao mercado (`docs/previsao.js`). Boa parte dos valores iniciais vem da POF 2017-2018 do IBGE; o resto é aproximação.
- **Erros e acertos:** registra quando um toque mostra que a sugestão errou ou acertou, falhas de leitura e anotações à mão, com indicador dos últimos 30 dias (`docs/indicador.js`).

## Rodar

Precisa de Node 22 ou mais novo, sem dependências para instalar.

```bash
npm test
```

```bash
npm run dev
```

Abra http://localhost:8000.

## Publicar

A função `ler-nota` está no projeto Supabase `lista-de-compras`, e `docs/config.js` já aponta para ela. Depois de mudar `supabase/functions/ler-nota`, publique de novo.

Para abrir no celular, ative o GitHub Pages: Settings, Pages, "Deploy from a branch", branch `main`, pasta `/docs`.

A função de leitura não exige login: quem tiver a chave anon pode usá-la. Ela só consulta notas da Fazenda do Paraná. Os dados salvos são protegidos por casa no banco (`supabase/migrations`).

## Login com Google

1. No console do Google, crie um cliente OAuth do tipo "Aplicativo da Web", com origem `https://pedrobernardylima-bot.github.io` e redirecionamento `https://uwukagrjbwyblwxmxbrt.supabase.co/auth/v1/callback`.
2. No Supabase, em Authentication, ative o provedor Google com o ID e o segredo do cliente. O segredo nunca entra neste repositório.
3. Em URL Configuration, use `https://pedrobernardylima-bot.github.io/lista-de-compras/` como Site URL e Redirect URL.

## Privacidade

Este repositório é público. Não salve aqui notas reais, links de QR code, chaves de acesso ou CPF. O app não lê nem devolve o CPF.
