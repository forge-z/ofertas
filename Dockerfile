# Site estatico de ofertas. O HTML e gerado do JSON; no start do container o
# catalogo e baixado de novo e as paginas sao reescritas, e a tarefa agendada
# repete isso a cada 15 min. Sem servico extra, sem banco na VPS.
FROM node:22-alpine AS build
WORKDIR /app
COPY gerar.mjs estilo.css vitrine.js ofertas.json logo.svg listas.json grupos.json ./
RUN node gerar.mjs ofertas.json public

FROM nginx:1.27-alpine
# node para regerar o HTML, curl para baixar o catalogo
RUN apk add --no-cache nodejs curl
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/public /usr/share/nginx/html
WORKDIR /app
COPY gerar.mjs estilo.css vitrine.js logo.svg listas.json grupos.json ofertas.json ./
COPY atualizar.sh /usr/local/bin/atualizar-site.sh
COPY docker-entrypoint.d/40-atualizar.sh /docker-entrypoint.d/40-atualizar.sh
RUN chmod +x /usr/local/bin/atualizar-site.sh /docker-entrypoint.d/40-atualizar.sh
