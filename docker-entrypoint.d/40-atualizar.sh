#!/bin/sh
# 1) atualiza uma vez antes do nginx subir: o site ja nasce com o catalogo novo.
/usr/local/bin/atualizar-site.sh || true
# 2) e mantem atualizando de 15 em 15 minutos, sem depender de tarefa externa.
(
  while :; do
    sleep 900
    /usr/local/bin/atualizar-site.sh || true
  done
) &
