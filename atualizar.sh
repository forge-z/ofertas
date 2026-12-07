#!/bin/sh
# Baixa o catalogo publicado pelo afiliado e regenera o HTML.
# Roda no start do container e na tarefa agendada (a cada 15 min).
# Falha nao derruba o site: mantem o HTML que ja esta no disco.
set -u
URL="${CATALOGO_URL:-https://raw.githubusercontent.com/forge-z/ofertas/main/ofertas.json}"
APP="${APP_DIR:-/app}"
DEST="${WEB_DIR:-/usr/share/nginx/html}"
# BusyBox (Alpine) nao aceita "mktemp -t nome.XXXX.json": usa caminho fixo com PID.
TMP="/tmp/ofertas.$$.json"

echo "[atualizar] baixando $URL"
if ! curl -fsS -m 60 "$URL" -o "$TMP"; then
  echo "[atualizar] download falhou; mantendo o site como esta"
  rm -f "$TMP"; exit 0
fi

if ! node -e 'const f=require(process.argv[1]); if(!Array.isArray(f.ofertas)||!f.ofertas.length) process.exit(1)' "$TMP" 2>/dev/null; then
  echo "[atualizar] json invalido ou vazio; mantendo o site como esta"
  rm -f "$TMP"; exit 0
fi

echo "[atualizar] gerando em $DEST"
if ! node "$APP/gerar.mjs" "$TMP" "$DEST"; then
  echo "[atualizar] geracao falhou; mantendo o site como esta"
  rm -f "$TMP"; exit 0
fi
rm -f "$TMP"
echo "[atualizar] ok"
