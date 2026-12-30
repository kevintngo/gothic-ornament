#!/bin/sh
set -eu
cd "$(dirname "$0")"

usage="usage: ./build.sh [all | page | pictures [KIND-NUMBER ...]]"
pieces="cathedral-304 cathedral-4 doorway-15 doorway-305 window-310 window-305 city-26 city-306 stairs-23 stairs-310 vault-12 vault-303 folds-9 folds-315 rose-4 rose-8 labyrinth-309 labyrinth-22"
blood=$(command -v blood || echo "$HOME/.blood/bin/blood")
linker=$PWD/.tools/lld/bin/wasm-ld
bake=.tools/bake

what=${1:-all}
[ $# -gt 0 ] && shift
case $what in all | page | pictures) ;; *) echo "$usage" >&2; exit 2 ;; esac

mkdir -p .tools page pictures/small
BLOOD_CPU=native "$blood" build ornament.bake.main -o "$bake"

if [ "$what" != pictures ]; then
    [ -x "$linker" ] && export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$linker}"
    "$blood" build ornament.web --target wasm32-unknown-unknown --emit cdylib -o .tools/pen.wasm
    "$bake" pack .tools/pen.wasm page/pen.js
    "$bake" icon page/icon.png
    "$bake" share page/share.jpg city 306 folds 315 stairs 23 vault 303 rose 8
fi

if [ "$what" != page ]; then
    for piece in ${*:-$pieces}; do
        "$bake" "${piece%-*}" "${piece##*-}" "pictures/$piece.jpg" 2600 1.5754 1100
        "$bake" "${piece%-*}" "${piece##*-}" "pictures/small/$piece.jpg" 1440 0.5 1100
    done
    [ $# -gt 0 ] || "$bake" sheet pictures/nine-kinds.jpg 3 1365 city 306 stairs 23 folds 315 vault 303 cathedral 304 window 310 labyrinth 309 rose 8 doorway 305
fi

chmod -R a+rX page pictures
