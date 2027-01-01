#!/bin/sh
# Kääntää kernel.c:n ja tallettaa tuloksen base64-tekstinä, jotta se kulkee sovelluksen koodin mukana.
set -e
cd "$(dirname "$0")"
tmp=$(mktemp)
clang --target=wasm32 -msimd128 -O3 -nostdlib -Wl,--no-entry -Wl,--import-memory -Wl,--strip-all -Wl,-z,stack-size=4096 -o "$tmp" kernel.c
{
  echo '// Luotu: tools/speech/build-kernel.sh tiedostosta kernel.c. Älä muokkaa käsin.'
  printf "export const KERNEL = '%s'\n" "$(base64 -w0 "$tmp")"
} > ../../src/lib/kernel.ts
rm "$tmp"
