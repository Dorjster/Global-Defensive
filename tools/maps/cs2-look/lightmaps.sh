#!/bin/zsh
# lightmaps.sh <map ids…>: each CS2 map's baked light exported (irradiance, the sun's shadow mask; GD 1.1 maps Phase 2: its
# directional light map, directional_irradiance — the bounce light's main direction a texel, for the game's normal-map
# pass) and packed → render/<id>_lm.png, render/<id>_lmdir.png (paths: env.sh). LM_SIZE (8192): the packed light map's
# size — CS2's own; halving it ran small charts into their neighbours and the gutters (lm_pack.py). Each file is dumped
# once (a map re-run only fetches what it lacks). CUBEMAPS=1: also dumps the map's reflection probes
# (cubemaps/env_cubemap_array: one EXR a face, ~6 MB each, ~60–400 a map) into export/<id>/cubemaps for the reflections
# pass to come (maps audit Phase 3) — nothing reads them yet, so off by default.
source ${0:A:h}/env.sh; LM_SIZE=${LM_SIZE:-8192}
for id in "$@"; do
  O=$H/export/$id/light; mkdir -p $O
  for f in irradiance direct_light_shadows directional_irradiance; do
    [ -f $O/$f.exr -o -f $O/$f.png ] || $X -i $G/maps/de_$id.vpk --game $G/gameinfo.gi -f maps/de_$id/lightmaps/$f.vtex_c -o $O -d > $O/$f.log 2>&1
    for e in exr png; do [ -f $O/maps/de_$id/lightmaps/$f.$e ] && mv $O/maps/de_$id/lightmaps/$f.$e $O/$f.$e; done   # (the dump keeps the file's own folders)
    # (an older Source 2 Viewer named the HDR irradiance .png though it wrote EXR)
    if [ -f $O/$f.png ] && [ "$(head -c 4 $O/$f.png | xxd -p)" = "762f3101" ]; then mv $O/$f.png $O/$f.exr; fi
  done
  C=$H/export/$id/cubemaps; c=($C/*.exr(N))
  if [ "${CUBEMAPS:-0}" != 0 ] && (( ! $#c )); then mkdir -p $C
    $X -i $G/maps/de_$id.vpk --game $G/gameinfo.gi -f maps/de_$id/cubemaps/env_cubemap_array.vtex_c -o $C -d > $C/dump.log 2>&1
    [ -d $C/maps/de_$id/cubemaps ] && mv $C/maps/de_$id/cubemaps/* $C/ && rm -rf $C/maps; c=($C/*.exr(N)); echo "$id cubemaps: $#c faces"; fi
  $PY -I $HERE/lm_pack.py $id $LM_SIZE | tail -2
done
