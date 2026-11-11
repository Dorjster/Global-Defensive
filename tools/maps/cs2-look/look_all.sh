#!/bin/zsh
# look_all.sh <map ids…>: each CS2 map's world exported (textures with their alpha) and converted for the game → render/<id>.glb
# (paths: env.sh). GD 1.1, two looks a map:
#   render/<id>.glb      the full look, Medium and up: TEX (1024) px, its largest surfaces at twice it (2048, CS2's own
#                        size); TRIS (3000000: twice v53's 1.5M, so only the densest maps — Inferno, Ancient: 8–9M as
#                        exported — lose detail, and that in their far, finest pieces first; 0 = none, flat stretches merged only);
#                        normal / roughness maps kept (KEEP_MAPS 1) for the game's normal-map pass (CS2_NM, Medium and up)
#   (GD 1.1 b5: the full look's largest surfaces — 75% of the map's area, at most 128 materials (BIG_SHARE, BIG_N) — at
#   twice TEX, up from 50% / 64, its pictures WebP quality 88 (IMG_Q, was 80); the light look's as before. Both: open borders held while simplifying (no cracks), decals
#   kept apart and set flush on their surface, CS2's second texture layer and the flat colours' AO — convert_world.py.
#   OUT: write the looks to another folder than render/ — a trial build that leaves the installed pipeline's output alone.)
#   render/<id>_low.glb  the light look, Low and Very Low (models.maps.<id>.low): LOW_TRIS (500000) triangles, LOW_TEX (512)
#                        px, no normal maps. LOW=0: not made (Low then draws the full look, capped at 1024 px)
# Needs the map's light exported first (lightmaps.sh: the vertex-lit pieces read its irradiance) and its collision map
# ($CS2_MAPS/<id>.bsp: the play area's box, what lies far outside it is dropped).
source ${0:A:h}/env.sh; TEX=${TEX:-1024}; TRIS=${TRIS:-3000000}; KEEP_MAPS=${KEEP_MAPS:-1}; LOW=${LOW:-1}; LOW_TRIS=${LOW_TRIS:-500000}; LOW_TEX=${LOW_TEX:-512}
# (b5 integrate: the dense maps' light look — 4.5–9M triangles as exported — can't be both 500k and gap-free: at 500k Dust II
#  Low showed see-through cracks at 47 of 160 sampled spots, at 1.19M at 5. LOW_DENSE maps get LOW_DENSE_TRIS unless the
#  triangle count was chosen by hand (LOW_TRIS_FIXED=1: import-cs2-maplook.mjs --low-tris / env LOW_TRIS).)
LOW_DENSE=${LOW_DENSE:-dust2 inferno ancient}; LOW_DENSE_TRIS=${LOW_DENSE_TRIS:-1200000}; LOW_BASE=$LOW_TRIS
for id in "$@"; do
  LOW_TRIS=$LOW_BASE; [ -z "$LOW_TRIS_FIXED" ] && [[ " $LOW_DENSE " == *" $id "* ]] && LOW_TRIS=$LOW_DENSE_TRIS
  O=$H/export/$id/world2; mkdir -p $O
  [ -f $MAPS/$id.bsp ] || { echo "== $id: no $MAPS/$id.bsp (its collision map: tools/maps/import-cs2-map.mjs) — skipped"; continue; }
  [ -f $O/world.glb ] || $X -i $G/maps/de_$id.vpk --game $G/gameinfo.gi -f maps/de_$id/world.vwrld_c -o $O/world.glb -d --gltf_export_format glb --gltf_export_materials > $O/log.txt 2>&1
  BOX=$(MAPFILE=$MAPS/$id.bsp node -e "
const b=require('fs').readFileSync(process.env.MAPFILE),hl=b.readUInt32LE(8),H=JSON.parse(b.subarray(12,12+hl));const P=H.entities.filter(e=>e.origin&&!e.model).map(e=>e.origin.split(' ').map(Number));for(const e of H.entities)if(e.model&&e.classname!=='env_cs_place'){const m=H.models[+e.model.slice(1)];P.push(m.mins,m.maxs)}
const lo=[0,1].map(k=>Math.min(...P.map(p=>p[k]))),hi=[0,1].map(k=>Math.max(...P.map(p=>p[k])));console.log([lo[0]-1500,hi[0]+1500,lo[1]-1500,hi[1]+1500].map(Math.round).join(','))")
  echo "== $id box $BOX"
  F="dropped|kept|placed|merged|split along|simplified|textures|vertex light|decals|borders|two-layer|WROTE|rror|Traceback"
  rm -f ${OUT:-$H/render}/$id.glb ${OUT:-$H/render}/${id}_low.glb   # (a failed conversion leaves no file, never an old one the install would take for new)
  echo "-- $id full: $TEX px, triangles $TRIS (0: all, as exported), normal maps $KEEP_MAPS"
  BIG_N=${BIG_N:-128} BIG_SHARE=${BIG_SHARE:-.75} IMG_Q=${IMG_Q:-88} $B -b --factory-startup -P $HERE/convert_world.py -- $O/world.glb ${OUT:-$H/render}/$id.glb $BOX $TRIS $TEX $H/export/$id $KEEP_MAPS 2>&1 | grep -E "$F"
  if [ "$LOW" != 0 ]; then
    echo "-- $id low: $LOW_TEX px, $LOW_TRIS triangles"
    BIG_N=64 BIG_SHARE=.5 IMG_Q=80 $B -b --factory-startup -P $HERE/convert_world.py -- $O/world.glb ${OUT:-$H/render}/${id}_low.glb $BOX $LOW_TRIS $LOW_TEX $H/export/$id 0 2>&1 | grep -E "$F"
    rm -f ${OUT:-$H/render}/${id}_low_sun.json   # (the sun is the full look's: render/<id>_sun.json)
  else rm -f ${OUT:-$H/render}/${id}_low.glb; fi
done
