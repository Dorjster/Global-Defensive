# Credits

Global Defensive is created by **Darja**. Copyright (c) 2026 Dorjster; all rights reserved except the third-party parts
below, which keep their own licences ([LICENSE](LICENSE)).

The sections "Arena weapon models" to "Map surface textures" are carried unchanged from Infra Simulator's
MODEL-SOURCES.md (Global Defensive's part of it, as of Infra Simulator 53.0.1). "Arena" is Global Defensive's name inside
the code.

## Arena weapon models

- Guns, grenades and C4: ["Guns & Explosives" by 3dmodelscc0](https://3dmodelscc0.itch.io/) — CC0 (public domain). Converted by `tools/pack-weapons.mjs` to `dist/models/weapons/`.
- Karambit: ["Karambit" by Diamonddogkz](https://sketchfab.com/3d-models/karambit-dfd7606f189a413681305a39b8841ce8) — [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed: converted to the game's format, metal parts repainted in an original ruby finish, textures resized.
- First-person arms: "FPS Character Animation Pack Ak-47", "…Pistol" and "…Saps-12" by [Cristian David Duque Camacho (DuqueCD7)](https://sketchfab.com/DuqueCD7) — [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) ([AK-47](https://sketchfab.com/3d-models/fps-character-animation-pack-ak-47-b95778a564094fc3a49d1d6a3b6a30ab), [Pistol](https://sketchfab.com/3d-models/e2815a5bea3a4e3895b3c29a2586e671), [Saps-12](https://sketchfab.com/3d-models/3e5ebbd4ace24f2e92eadb7252927b31)). Changed: textures reduced to 1024 px JPEG; other guns, knives, grenades and the bomb held in these arms; fingers curled for knives; left arm posed for one-handed items. In `dist/models/fp/`.
- 18 more guns (P250, USP-S, Five-SeveN, Desert Eagle, MP9, MP7, MAC-10, UMP-45, MP5, P90, AUG, FAMAS, SG 553, Galil AR, M4A1-S, M249, XM1014, SSG 08): ["Ultimate Gun Pack" by Quaternius](https://quaternius.com/) — CC0 (public domain). OBJ/MTL in `dist/models/qguns/`; suppressors, scopes and the box magazine are added in `dist/weapon-models.js`.
- Default knife and fallbacks: original procedural models (`dist/weapon-models.js`).
- Player models: original (the game's own character in T / CT gear, `dist/gd-soldiers.js`). Counter-Strike 1.6 characters are never shipped: they are Valve's, and only load from a copy the player imports on their own computer.

## Arena sounds (`dist/sounds/`, built by `tools/pack-gunshots.mjs`, `tools/pack-effects.mjs` and `tools/pack-sounds.mjs`)

- Gunshots: ["The Free Firearm Sound Library"](https://opengameart.org/content/the-free-firearm-sound-library) — CC0. Every weapon has its own real gun, recorded close up and from mid distance: Glock → Walther PPQ, USP-S → Bersa .380, P250 → S&W 642, Five-SeveN → Ruger Mark III, Desert Eagle → 1911, revolver → Ruger Single Six, MAC-10 / MP7 / MP5 → Carl Gustav M45, MP9 / P90 / UMP-45 → PPSh, Nova → Nova, XM1014 → Charles Daly, AK-47 / Galil → AK-47, SG 553 → SKS, FAMAS → AR-15, M4A4 → Savage .300 Blackout, M4A1-S → Model 1894, AUG → Marlin 336, SSG 08 → Tikka, AWP → Mosin-Nagant, M249 → Springfield 1917 (guns sharing a firearm use different takes).
- The shipped files are the project owner's enhanced versions of all of these (October 2026: "enhanced-sound-effects", "upgraded-sound-effects", "upgraded-footsteps"); running the pack tools again would replace them with the plain cuts.
- Reloads: ["Gun Reload Sounds" by SpringySpringo](https://opengameart.org/content/gun-reload-sounds) — CC0.
- Footsteps, breaking glass, grenade bounces, brass casings, bullet and body impacts: [Kenney "Impact Sounds"](https://kenney.nl/assets/impact-sounds) — CC0.
- Explosions (HE, flashbang, bomb) and the molotov burn: [Kenney "Sci-Fi Sounds"](https://kenney.nl/assets/sci-fi-sounds) — CC0.
- Epidemic Sound recordings (October 2026, `tools/pack-epidemic.mjs`): the project owner's Epidemic Sound downloads, cut into each gun's close, second, third and distant takes, the per-class reload sequences, knife, grenades, hits, death, footsteps and landing (the freeze-time jazz was removed in v51: freeze time is silent). **Licence for redistribution in a public repository or a downloadable app has not been confirmed**; the GitHub repository is public.

## Imported on the player's computer (never shipped, never committed)

- Map files (`user-maps/`, the desktop app's `maps/`): Counter-Strike 1.6 maps (BSP 30) and Source ports (VBSP: CS:S / CS:GO) the player downloaded — Valve's designs, made by their community porters; their packed textures and models stay inside the file.
- Models (`user-assets/`, the desktop app's `assets/`): Counter-Strike 2 agents, guns, knives, the C4, the defuse kit and the karambit view model the player downloaded (e.g. Sketchfab uploads of CS2's own models) — Valve's, converted locally by `tools/import-cs2-models.mjs`.
- Shared only with players in the same LAN room (the room serves them); the one-file asset pack is for the player's own other computers.

## Classic Defuse maps (`dist/cs-maps/`, built by `tools/maps/extract-nav.mjs`)

Full notices: `dist/cs-maps/LICENSES.md`.

- Heights, floors, place names and connections: [awpy](https://github.com/pnxenopoulos/awpy) navigation data, commit a5434abc06 — MIT, Peter Xenopoulos.
- Floor / wall / cover outline: radar overviews from Lexogrine's [csgo-react-hud](https://github.com/lexogrine/csgo-react-hud) (commit 2c6bbaa31e) — MIT, Lexogrine, all eight maps (earlier builds sampled boltobserv's GPL-3.0 copies for six maps; replaced).
- The layouts are Valve's Counter-Strike designs; the reference data is derived from Valve's game files.

## Map surface textures (`dist/textures/`)

CC0 photo textures from [ambientCG](https://ambientcg.com) (1K JPG colour maps, resaved at quality 80): Ground079S (sand), Ground079L (tunnel floor), Plaster002 (plaster: Dust II and Mirage walls, tunnels), Tiles143 (stone), Tiles142 (sandstone), Concrete034 (concrete), CorrugatedSteel007A (blue metal), PavingStones138 (Ancient paving), Planks037A (crates), WoodFloor043 (wood), RoofingTiles012A (Inferno roof ledges), Bricks094 (brick), PaintedMetal006 (green metal), Bricks075A (Ancient fieldstone walls).

## Weapon and kill-feed pictures (`dist/icons/w-*.png`)

Rendered by `tools/render-weapon-icons.mjs` from the game's own built-in models listed above (never from imported CS2
models).

## Fonts (`dist/fonts/`)

- [Barlow Semi Condensed](https://github.com/jpt/barlow) (SemiBold 600, Bold 700), the HUD font: Copyright 2017 The Barlow
  Project Authors — [SIL Open Font License 1.1](https://openfontlicense.org). Unchanged TrueType files from
  [google/fonts](https://github.com/google/fonts/tree/main/ofl/barlowsemicondensed); licence text in
  `dist/fonts/OFL-BarlowSemiCondensed.txt`.

## Code libraries

- [three.js](https://threejs.org) (`dist/three.module.js`, `dist/three.core.js`, and the add-ons in `dist/post/`:
  EffectComposer and its passes and shaders, GLTFLoader, OBJLoader, MTLLoader and the other files there from three.js'
  examples) — MIT, Copyright © 2010-2025 three.js authors. Licence text: `dist/THREE-LICENSE.txt`.
- [meshoptimizer](https://github.com/zeux/meshoptimizer) decoder (`dist/post/meshopt_decoder.module.js`) — MIT,
  Copyright (C) 2016-2024 Arseny Kapoulkine (notice at the top of the file).
- The desktop app runs on [Electron](https://www.electronjs.org) (MIT), packaged with Electron Forge (MIT); they are
  installed by npm, not kept in this repository.

## Classic map reference data: full notices

The text below is `dist/cs-maps/LICENSES.md`, unchanged except that its headings are one level lower.

### Third-party data in the classic maps

The files `*-nav.js` here are generated by `tools/maps/extract-nav.mjs` from two MIT-licensed sources:

1. **awpy navigation data** (heights, floors, place names, connections) — github.com/pnxenopoulos/awpy, commit a5434abc06, `awpy/data/nav/nav_info.csv`, `de_<map>.txt`, `awpy/data/map/map_data.json`. MIT, Peter Xenopoulos.
2. **Lexogrine radar overviews** (sampled into the per-cell floor / wall / cover / site mask; the images themselves are not shipped) — github.com/lexogrine/csgo-react-hud, commit 2c6bbaa31e (2024-10-16), `src/HUD/Radar/LexoRadar/maps/de_<map>/radar.png` and `index.ts` (the image transform; Nuke's upper and lower levels). MIT, Lexogrine — all eight maps.

The map layouts themselves are Valve's designs (Counter-Strike: Global Offensive); the navigation meshes and overviews above are derived from Valve's game files.

### awpy

```
MIT License

Copyright (c) 2020-2022 Peter Xenopoulos

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Lexogrine

```
MIT License

Copyright (c) 2021 Lexogrine

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
