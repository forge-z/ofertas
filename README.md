# ofertas

Site publico de ofertas do Festaz, publicado em https://ofertas.festaz.com.br.

## Como funciona

Nao ha servico nem banco nesta imagem: `ofertas.json` entra e sai HTML estatico.

1. O app `afiliado` (homelab) exporta o catalogo em `GET /api/vitrine.json` — so oferta `pronta`, com preco e link, apenas campos publicos.
2. Esse JSON e gravado aqui como `ofertas.json`.
3. O build roda `node gerar.mjs ofertas.json public` e o nginx serve `public/`.

Paginas geradas: home, uma por nicho (`/nicho/<slug>/`), uma por oferta (`/oferta/<id>/`), `sitemap.xml` e `robots.txt`.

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
