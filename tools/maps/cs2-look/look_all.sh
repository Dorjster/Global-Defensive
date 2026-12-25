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
# (GD 1.5 mapfix: Nuke, Anubis, Overpass and Cache too — their earlier looks had no light look, so Low drew the full one,
#  ~1.5M triangles: Nuke's Low at 500k (its 3.1M cut by 85%) showed see-through spots at 23 of 160 points against 2 before;
#  at 1.2M still fewer triangles than before. Mirage alone keeps 500k: its world is 1.2M.)
# (GD 1.5 mapfix3: every map, Mirage too, at LOW_DENSE_TRIS 1.5M — the user's cap for Low — cut by the seam simplifier
#  below: Mirage's 1.16M is under it and is not cut at all (every box, rack and cart as on High); the dense maps are cut
#  only as far as no seam opens and thin pieces keep their section — Inferno and Ancient may stay a little over, said in
#  the log, rather than open a gap.)
LOW_DENSE=${LOW_DENSE:-dust2 mirage inferno ancient nuke anubis overpass cache}; LOW_DENSE_TRIS=${LOW_DENSE_TRIS:-1500000}; LOW_BASE=$LOW_TRIS
# (GD 1.5 mapfix: the simplifier. b5's held pass — weld, hold the plain pieces, collapse the rest — smeared the textures and
#  opened white strips and see-through gaps along curbs and trims on Inferno, Nuke, Anubis, Ancient, Overpass and Cache
#  (gd-plans/mapfix/fix.md). Only the maps listed in SIMP_HELD (Dust II, Mirage) keep it, and then only for a light cut
#  (convert_world.py simp_mode, HELD_MAX .4: Dust II's full look, Mirage's light look at LOW_MID_TRIS); a deeper cut
#  (Dust II's light look) is 'plain': the plain pieces held, the rest collapsed unwelded in one pass — held's weld and
#  second pass tore their crate tarps and emptied pots, barrels and shell racks (gd-plans/mapfix-boxes). Every other
#  map gets the pre-b5 single collapse of the unwelded map. SIMP_HELD="" : none.)
# (GD 1.5 mapfix-boxes: Mirage's light look at LOW_MID_TRIS, 800k — a light cut of its 1.16M, held clean: see-through
#  1/160 probe points with every shell rack, cart and barrel whole; at 500k the collapse showed 18/160, 'plain' 1/160 but
#  its A-site shells faceted.)
# (GD 1.5 mapfix3: none by default now — LOW_MID="<ids>" still gives those maps LOW_MID_TRIS.)
LOW_MID=${LOW_MID-}; LOW_MID_TRIS=${LOW_MID_TRIS:-800000}
# (GD 1.5 mapfix3: the seam simplifier — meshoptimizer, nothing welded or moved, every UV / light-map / material seam
#  kept, thin pieces held to their section: convert_world.py SIMP=seam, seam_simplify.mjs — cuts every map's light look
#  (SIMP_LOW) and the full look of every map not in SIMP_HELD (SIMP_FULL: Inferno, Ancient, Nuke — the others are under
#  TRIS and not cut). Dust II's full look keeps b5's held pass (byte for byte the look the user calls good); Mirage's is
#  never cut. Blender's collapse opened the gaps at curbs, stairs, arches and door frames, and read the light map across
#  its chart seams (the blotchy, banded light on Inferno's B site, Low).)
SIMP_HELD=${SIMP_HELD-dust2 mirage}; SIMP_FULL=${SIMP_FULL:-seam}; SIMP_LOW=${SIMP_LOW:-seam}
# (1.9.14: the Windows Medium look — render/<id>_mid.glb, models.maps.<id>.mid. The owner's Latitude (Intel graphics) holds 60
#  on Medium on Mirage, whose full look is 1.16–1.23M triangles, and drops to 37 on Dust II's 3M (its own log: CPU 7 ms, the
#  empty scene 60 — the triangles). MID_MAPS each get one at MID_TRIS (1.2M) with the full look's pictures (TEX, its big
#  surfaces at twice), normal maps (KEEP_MAPS) and WebP quality, cut by the seam simplifier (SIMP_MID: no seam opened —
#  a map may stay a little over, said in the log). Mirage is not in the list: its full look is already that light.
#  MID=0: none made. FULL=0 LOW=0: only the mid look made again.)
MID=${MID:-1}; MID_TRIS=${MID_TRIS:-1200000}; MID_MAPS=${MID_MAPS-dust2 inferno ancient nuke anubis overpass cache}; SIMP_MID=${SIMP_MID:-seam}
for id in "$@"; do
  LOW_TRIS=$LOW_BASE; [ -z "$LOW_TRIS_FIXED" ] && [[ " $LOW_DENSE " == *" $id "* ]] && LOW_TRIS=$LOW_DENSE_TRIS
  [ -z "$LOW_TRIS_FIXED" ] && [[ " $LOW_MID " == *" $id "* ]] && LOW_TRIS=$LOW_MID_TRIS
  SIMP=$SIMP_FULL; [[ " $SIMP_HELD " == *" $id "* ]] && SIMP=held; export SIMP
  O=$H/export/$id/world2; mkdir -p $O
  [ -f $MAPS/$id.bsp ] || { echo "== $id: no $MAPS/$id.bsp (its collision map: tools/maps/import-cs2-map.mjs) — skipped"; continue; }
  [ -f $O/world.glb ] || $X -i $G/maps/de_$id.vpk --game $G/gameinfo.gi -f maps/de_$id/world.vwrld_c -o $O/world.glb -d --gltf_export_format glb --gltf_export_materials > $O/log.txt 2>&1
  BOX=$(MAPFILE=$MAPS/$id.bsp node -e "
const b=require('fs').readFileSync(process.env.MAPFILE),hl=b.readUInt32LE(8),H=JSON.parse(b.subarray(12,12+hl));const P=H.entities.filter(e=>e.origin&&!e.model).map(e=>e.origin.split(' ').map(Number));for(const e of H.entities)if(e.model&&e.classname!=='env_cs_place'){const m=H.models[+e.model.slice(1)];P.push(m.mins,m.maxs)}
const lo=[0,1].map(k=>Math.min(...P.map(p=>p[k]))),hi=[0,1].map(k=>Math.max(...P.map(p=>p[k])));console.log([lo[0]-1500,hi[0]+1500,lo[1]-1500,hi[1]+1500].map(Math.round).join(','))")
  echo "== $id box $BOX"
  F="dropped|kept|placed|merged|split along|simplified|simplifier|seam|weld|released|textures|vertex light|decals|borders|two-layer|WROTE|rror|Traceback"
  [ "${FULL:-1}" != 0 ] && rm -f ${OUT:-$H/render}/$id.glb; rm -f ${OUT:-$H/render}/${id}_low.glb   # (a failed conversion leaves no file, never an old one the install would take for new; FULL=0 — only the light look made again — keeps the full look that is there)
  echo "-- $id full: $TEX px, triangles $TRIS (0: all, as exported), normal maps $KEEP_MAPS, simplifier $SIMP"
  [ "${FULL:-1}" != 0 ] && BIG_N=${BIG_N:-128} BIG_SHARE=${BIG_SHARE:-.75} IMG_Q=${IMG_Q:-88} $B -b --factory-startup -P $HERE/convert_world.py -- $O/world.glb ${OUT:-$H/render}/$id.glb $BOX $TRIS $TEX $H/export/$id $KEEP_MAPS 2>&1 | grep -E "$F"
  if [ "$LOW" != 0 ]; then
    echo "-- $id low: $LOW_TEX px, $LOW_TRIS triangles, simplifier $SIMP_LOW"
    # (1.9.5: the light look's own seam knobs — LOW_SEAM_EMAX (m, .05), LOW_SEAM_THIN_K (.35), LOW_SEAM_PRUNE (m, .03: pieces smaller
    #  than this left out, smallest first, only while the look is over its triangles) — the full look keeps SEAM_*'s; unset: as before)
    SEAM_EMAX=${LOW_SEAM_EMAX:-$SEAM_EMAX} SEAM_THIN_K=${LOW_SEAM_THIN_K:-$SEAM_THIN_K} SEAM_PRUNE=${LOW_SEAM_PRUNE:-$SEAM_PRUNE} SIMP=$SIMP_LOW BIG_N=64 BIG_SHARE=.5 IMG_Q=80 $B -b --factory-startup -P $HERE/convert_world.py -- $O/world.glb ${OUT:-$H/render}/${id}_low.glb $BOX $LOW_TRIS $LOW_TEX $H/export/$id 0 2>&1 | grep -E "$F"
    rm -f ${OUT:-$H/render}/${id}_low_sun.json   # (the sun is the full look's: render/<id>_sun.json)
  else rm -f ${OUT:-$H/render}/${id}_low.glb; fi
  rm -f ${OUT:-$H/render}/${id}_mid.glb
  if [ "$MID" != 0 ] && [[ " $MID_MAPS " == *" $id "* ]]; then
    echo "-- $id mid (Windows Medium): $TEX px, $MID_TRIS triangles, normal maps $KEEP_MAPS, simplifier $SIMP_MID"
    SIMP=$SIMP_MID BIG_N=${BIG_N:-128} BIG_SHARE=${BIG_SHARE:-.75} IMG_Q=${IMG_Q:-88} $B -b --factory-startup -P $HERE/convert_world.py -- $O/world.glb ${OUT:-$H/render}/${id}_mid.glb $BOX $MID_TRIS $TEX $H/export/$id $KEEP_MAPS 2>&1 | grep -E "$F"
    rm -f ${OUT:-$H/render}/${id}_mid_sun.json   # (the sun is the full look's: render/<id>_sun.json)
  fi
done
