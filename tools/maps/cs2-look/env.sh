#!/bin/zsh
# env.sh (sourced by the other scripts): where the CS2 map-look pipeline finds things. Every one can be set from the
# environment; tools/import-cs2-maplook.mjs sets them from its options. Nothing here is Valve's: the game's files are
# read from the player's own install (CS2_GAME) and everything made goes to the work folder, never into the repo.
#   CS2_EXTRACT  the work folder: export/<id>/ (Source 2 Viewer dumps), render/ (converted looks), staged-maps/ (~/CS2-extract)
#   CS2_GAME     CS2's csgo folder: maps/de_<id>.vpk, pak01_dir.vpk, gameinfo.gi ($CS2_EXTRACT/game/game/csgo)
#   CS2_MAPS     the converted collision maps (<id>.bsp, tools/maps/import-cs2-map.mjs): the look's box ($CS2_EXTRACT/staged-maps)
#   S2V          Source 2 Viewer's CLI ($CS2_EXTRACT/tools/s2v/Source2Viewer-CLI)
#   BLENDER      Blender (/Applications/Blender.app/Contents/MacOS/Blender)
#   BLENDER_PY   Blender's own Python, for OpenImageIO + numpy (the newest Resources/<ver>/python/bin/python3.* beside $BLENDER)
H=${CS2_EXTRACT:-$HOME/CS2-extract}; G=${CS2_GAME:-$H/game/game/csgo}; MAPS=${CS2_MAPS:-$H/staged-maps}
X=${S2V:-$H/tools/s2v/Source2Viewer-CLI}; B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
PY=${BLENDER_PY:-$(ls -d ${B:h:h}/Resources/*/python/bin/python3.<->(N) 2>/dev/null | sort -V | tail -1)}
HERE=${${(%):-%x}:A:h}   # (this folder: the scripts beside env.sh)
mkdir -p $H/render
