# lista-de-compras

App que vai sugerir o que comprar no mercado a partir das notas fiscais e do consumo da casa.

## O que já faz

Lê o QR code de uma NFC-e do Paraná (câmera, foto ou link), extrai os itens, soma os repetidos e mostra a lista com peso ou volume. Nada é salvo.

Ainda não há: previsão de consumo, casa compartilhada, login e banco de dados.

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

1. Publique `supabase/functions/ler-nota` como Edge Function do Supabase.
2. Coloque o endereço da função e a chave anon em `docs/config.js`.
3. Ative o GitHub Pages na pasta `docs/` do branch `main`.

A função ainda não exige login: quem tiver a chave anon pode usá-la. Ela só consulta notas da Fazenda do Paraná.

## Privacidade

Este repositório é público. Não salve aqui notas reais, links de QR code, chaves de acesso ou CPF. O app não lê nem devolve o CPF.
