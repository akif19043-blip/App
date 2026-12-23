#!/bin/sh
# Tum senaryolari ayni anda calistirir. LUNE=lune ikilisinin yolu
cd "$(dirname "$0")/.." || exit 1
LUNE=${LUNE:-lune}; out=$(mktemp -d); fail=0; pids=""
for s in dongu kodlar sans satin_alma bekci pvp tam_oyun harita arayuz; do
  timeout 100 "$LUNE" run tests/run.luau "$s" >"$out/$s" 2>&1 & pids="$pids $!"
done
for p in $pids; do wait "$p" || fail=1; done
cat "$out"/*; rm -rf "$out"; exit $fail
