# First-person animation from reference video (Blender)

Work in progress (from Infra Simulator v46). Arms: the CS2_MultiRig .blend (kept on your own computer, never shipped).
Guns: CS2 model .glb files from your own asset folder ("Global Defensive Assets", or an older "Infra Simulator Assets"
folder). Output: user-assets/fp/cs2_<weapon>.glb (git-ignored, local only), picked up by dist/fp-view.js (loadAuthored)
in place of the old arms packs for that weapon.

- scene_usp.py / scene_kar.py: build a weapon scene (rig + gun + 58° camera) from the MultiRig .blend.
- author.py: key-pose specs (specs/*.json) → clips (idle, draw, fire, reload, inspect), preview renders or GLB export.
- pnp.py + grid.py: the gun's idle pose solved from landmark pixels in a video frame (OpenCV solvePnP).
- grip_opt2.py: both hands fitted on the gun (no interpenetration, fingers wrapped).
- compare.sh / sbs.sh: video frame vs Blender render / in-game capture sheets.
- install.py: copy a GLB into user-assets and list it in the manifest.

Paths (nothing in this folder points at one computer):
- `FPANIM_WORK`: the work folder for renders, clips, extracted textures (`usp-in/textures/`) and the sheet maker
  (`tools2/sheet.mjs`). compare.sh and sbs.sh need it.
- `VIDEO_A` / `VIDEO_B`: the two CS2 reference videos (default: their download names in ~/Downloads).
- specs/*.json `materials`: `$VARS` and `~` are expanded; a relative path is taken from the repo root (`GD_REPO`, default
  two folders above author.py), e.g. `user-assets/fp/glove.glb`.

Needs: Blender 5.2 (brew cask), ffmpeg (brew), a Python venv with numpy + opencv-python-headless.
