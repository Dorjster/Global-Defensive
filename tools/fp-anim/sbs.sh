#!/bin/zsh
# sbs.sh <weapon> <out png> <title> <clip:video:start ...>: video frame | in-game capture per captured time, one sheet.
# Env: FPANIM_WORK (required: the work folder), VIDEO_A / VIDEO_B (the two CS2 reference videos; default in ~/Downloads).
S=${FPANIM_WORK:?set FPANIM_WORK to the work folder (renders, clips, tools2/sheet.mjs)}; w=$1; OUT=$2; TITLE=$3; shift 3; D=$S/clips/$w; items=()
for spec in "$@"; do clip=${spec%%:*}; rest=${spec#*:}; V=${rest%%:*}; st=${rest#*:}
  [ $V = A ] && VF=${VIDEO_A:-~/Downloads/"All NEW CS2 Weapon Animations - July 2025 update - RobuLuS (1080p, h264).mp4"} || VF=${VIDEO_B:-~/Downloads/"videoplayback (3).mp4"}
  for f in $D/${clip}_*.png(N); do t=${${f:t:r}#${clip}_}; vt=$(python3 -c "print(round($st+$t,2))")
    ffmpeg -v error -y -ss $vt -i "$VF" -frames:v 1 -vf scale=1280:-1 -q:v 3 $D/v_${clip}_$t.jpg
    items+=("$D/v_${clip}_$t.jpg::CS2 video · $clip t=$t s" "$f::ours in game · $clip t=$t s"); done; done
node $S/tools2/sheet.mjs $OUT "$TITLE" 2 "${items[@]}" >/dev/null && echo $OUT
