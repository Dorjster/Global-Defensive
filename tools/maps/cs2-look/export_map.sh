#!/bin/zsh
# export_map.sh <map id> : a CS2 map's physics mesh, entities and entity-model bounds → export/<id>/ (for import-cs2-map.mjs,
# export_ents.py and the look's sun, grading and sky). Paths: env.sh.
source ${0:A:h}/env.sh
id=$1; V=$G/maps/de_$id.vpk; O=$H/export/$id
mkdir -p $O/ents
$X -i $V -f maps/de_$id/world_physics.vmdl_c -o $O/world_physics.glb -d --gltf_export_format glb > $O/physics.log 2>&1
$X -i $V -f maps/de_$id/entities/default_ents.vents_c -o $O/ents.txt -d > $O/ents.log 2>&1
$X -i $V -f maps/de_$id/entities/ -e vmdl_c -o $O/ents -d --gltf_export_format glb > $O/ents/log.txt 2>&1
python3 -I $HERE/bounds.py $O/ents $O/ent_bounds.json | head -1
ls -la $O/world_physics_physics.glb $O/ents.txt 2>&1 | awk '{print $5, $9}'
