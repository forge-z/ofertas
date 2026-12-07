#!/bin/sh
# Roda antes do nginx subir: o site ja nasce com o catalogo mais recente.
/usr/local/bin/atualizar-site.sh || true
