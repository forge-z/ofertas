# ofertas

Site publico de ofertas do Festaz, publicado em https://ofertas.festaz.com.br.

## Como funciona

Nao ha servico nem banco nesta imagem: `ofertas.json` entra e sai HTML estatico.

1. O app `afiliado` (homelab) exporta o catalogo em `GET /api/vitrine.json` — so oferta `pronta`, com preco e link, apenas campos publicos.
2. Esse JSON e gravado aqui como `ofertas.json`.
3. O build roda `node gerar.mjs ofertas.json public` e o nginx serve `public/`.

Paginas geradas: home, uma por nicho (`/nicho/<slug>/`), uma por oferta (`/oferta/<id>/`), `sitemap.xml` e `robots.txt`.

Home e nicho levam no HTML so os 24 primeiros cards; o `vitrine.js` busca o resto em `/ofertas.json` conforme a rolagem (e a busca filtra sobre a lista completa). O HTML do card esta so no `vitrine.js` (`Vitrine.card`); o `gerar.mjs` executa esse arquivo com `node:vm` e usa a mesma funcao. Nos cards a foto da Amazon vira miniatura (`._AC_SL320_.`); a pagina da oferta usa a foto cheia.

`grupos.json`: link do grupo de WhatsApp (`padrao` para a home e `nichos.<nome>` por nicho). URL vazia = sem faixa; so vale `https://chat.whatsapp.com/...`. Todo arquivo lido pelo gerador precisa estar nas duas linhas `COPY` do `Dockerfile`.

## Regras de conteudo

- Todo link de oferta sai com `rel="sponsored nofollow"` e a tag de afiliado vem do proprio afiliado (`tag=festaz08-20`).
- Aviso de afiliado visivel em toda pagina.
- Preco de `preco_antigo` so aparece riscado quando e maior que o preco atual (`preco_antigo: 0` nunca vira "de/por").
- Oferta sem imagem entra com card "sem imagem" em vez de quebrar.

## Rodar local

```sh
node gerar.mjs ofertas.json public
python3 -m http.server -d public 8080
```
