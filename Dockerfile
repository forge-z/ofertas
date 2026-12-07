# Site estatico de ofertas. O JSON entra aqui e vira HTML no build:
# sem servico rodando, sem banco na VPS, sem framework.
FROM node:22-alpine AS build
WORKDIR /app
COPY gerar.mjs estilo.css vitrine.js ofertas.json logo.svg listas.json ./
RUN node gerar.mjs ofertas.json public

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/public /usr/share/nginx/html
