#!/bin/zsh
# rebuild_looks.sh <assets dir> <map ids…>: each CS2 map's look again from its exports — converted (convert_world.py via
# look_all.sh: the sun as fitted, sun_fit.json, for the vertex-lit pieces), its light map packed at full size (lightmaps.sh
# → lm_pack.py; GD 1.1: with CS2's directional light map, dumped first if missing)
# and installed into <assets dir> (the game's user-assets, or the desktop app's assets folder), losslessly compressed.
# Paths: env.sh. tools/import-cs2-maplook.mjs runs the whole chain (exports, grading, sky) and finds the assets folders.
source ${0:A:h}/env.sh; A=$1; shift
[ -d "$A" ] || { echo "usage: rebuild_looks.sh <assets dir> <map ids…>"; exit 1; }
for id in "$@"; do
  echo "=== $id $(date +%T)"
  zsh $HERE/look_all.sh $id
  zsh $HERE/lightmaps.sh $id   # (GD 1.1: the light exported again only where a file is missing — the directional map, on a look built before it — then packed at full size)
  [ -f $H/render/$id.glb ] && python3 -I $HERE/install_look.py $H/render/$id.glb $id "$A"
  [ -f $H/render/$id.glb ] && $PY -I $HERE/compress_installed.py "$A" $id 2>&1 | grep -E "^$id|stopping"   # (installed losslessly smaller: meshopt look, WebP light map + sun mask)
  echo "=== $id done $(date +%T)"
done
