# Global Defensive sounds

Every sound event of the game (`dist/gd-sounds.js` EVENTS: 463 events), the Counter-Strike 2 sound event it matches, and the
placeholder the game ships in `dist/sounds/` (see CREDITS.md for where those come from).

- **Shipped:** the placeholders only. Valve's audio is never committed or shipped.
- **Your own CS2 sounds:** `node tools/import-cs2-sounds.mjs` reads them from your own CS2 install (`--cs2 <dir>`), stores them in
  `user-assets/sounds/cs2/` (git-ignored) and lists them in `user-assets/manifest.json`. A LAN host serves them only to the players in its
  own room; an event without an imported file plays its placeholder.
- **This table on your computer:** `node tools/import-cs2-sounds.mjs --doc` rewrites everything below the marker with two more columns
  (CS2's own file for each event, and whether your import has it) and a list of what is missing. The table below is the shipped
  version, made from `dist/gd-sounds.js` alone.

- **Grenade-throw voice lines** (`vo.nade.<voice>`, CS2's "Fire in the hole!" / "Flashbang out!" …): `node tools/import-cs2-sounds.mjs --only vo.nade`
  imports them for this computer's agent voices and the sides' defaults; the rules (team radio, 1 s block per voice, takes) are in
  `dist/gd-nade-vo.js`. Without them a throw shows its radio chat line and says nothing.

- **Radio and bot chatter voice lines** (`vo.radio.<voice>`: CS2's 28 classic radio commands and its chat wheel; `vo.bot.<voice>`: the bots' chatter): `node tools/import-cs2-sounds.mjs --only vo.radio,vo.bot`
  (or `--only vo` for every voice line: round start, grenades, radio, bots) imports them for the same voices. The rules (who hears it,
  the one 1 s block per voice, takes, triggers) are in `dist/gd-radio.js`, `dist/gd-vo.js`, `dist/gd-radio-host.js`, `dist/gd-bot-chatter.js`.
  Never prewarmed: a line is decoded when first said and at most 24 (Low) / 64 decoded lines kept. Without them the radio prints its text and says nothing.

<!-- table -->
| Event | Category | CS2 event | Shipped placeholder | Tied to |
|---|---|---|---|---|
| `gun.pistol.fire` | world (yours 2D) | Weapon_Glock.Single | `shot-pistol` +2 |  |
| `gun.pistol.far` | world (yours 2D) | Weapon_Glock.SingleDistant | `shot-pistol-far` |  |
| `gun.pistol.reload` | world (yours 2D) | Weapon_Glock.Clipout | `reload-pistol-grab` +3 | clip `reload` |
| `gun.pistol.draw` | world (yours 2D) | Weapon_Glock.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.pistol.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.usps.fire` | world (yours 2D) | Weapon_USP.SilencedShot | `shot-usps` +2 |  |
| `gun.usps.reload` | world (yours 2D) | Weapon_USP.Clipout | `reload-pistol-grab` +3 | clip `reload` |
| `gun.usps.draw` | world (yours 2D) | Weapon_USP.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.usps.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.p250.fire` | world (yours 2D) | Weapon_P250.Single | `shot-p250` +2 |  |
| `gun.p250.far` | world (yours 2D) | Weapon_P250.SingleDistant | `shot-p250-far` |  |
| `gun.p250.reload` | world (yours 2D) | Weapon_P250.Clipout | `reload-pistol-grab` +3 | clip `reload` |
| `gun.p250.draw` | world (yours 2D) | Weapon_P250.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.p250.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.fiveseven.fire` | world (yours 2D) | Weapon_FiveSeven.Single | `shot-fiveseven` +2 |  |
| `gun.fiveseven.far` | world (yours 2D) | Weapon_FiveSeven.SingleDistant | `shot-fiveseven-far` |  |
| `gun.fiveseven.reload` | world (yours 2D) | Weapon_FiveSeven.Clipout | `reload-pistol-grab` +3 | clip `reload` |
| `gun.fiveseven.draw` | world (yours 2D) | Weapon_FiveSeven.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.fiveseven.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.cz75.fire` | world (yours 2D) | Weapon_CZ75A.Single | `shot-cz75` +2 |  |
| `gun.cz75.far` | world (yours 2D) | Weapon_CZ75A.SingleDistant | `shot-cz75-far` |  |
| `gun.cz75.reload` | world (yours 2D) | Weapon_CZ.Clipout | `reload-pistol-grab` +3 | clip `reload` |
| `gun.cz75.draw` | world (yours 2D) | Weapon_CZ.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.cz75.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.tec9.fire` | world (yours 2D) | Weapon_tec9.Single | `shot-tec9` +2 |  |
| `gun.tec9.far` | world (yours 2D) | Weapon_tec9.SingleDistant | `shot-tec9-far` |  |
| `gun.tec9.reload` | world (yours 2D) | Weapon_tec9.Clipout | `reload-pistol-grab` +3 | clip `reload` |
| `gun.tec9.draw` | world (yours 2D) | Weapon_tec9.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.tec9.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.deagle.fire` | world (yours 2D) | Weapon_DEagle.Single | `shot-deagle` +2 |  |
| `gun.deagle.far` | world (yours 2D) | Weapon_DEagle.SingleDistant | `shot-deagle-far` |  |
| `gun.deagle.reload` | world (yours 2D) | Weapon_DEagle.Clipout | `reload-pistol-grab` +3 | clip `reload` |
| `gun.deagle.draw` | world (yours 2D) | Weapon_DEagle.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.deagle.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.mac10.fire` | world (yours 2D) | Weapon_MAC10.Single | `shot-mac10` +2 |  |
| `gun.mac10.far` | world (yours 2D) | Weapon_MAC10.SingleDistant | `shot-mac10-far` |  |
| `gun.mac10.reload` | world (yours 2D) | Weapon_MAC10.Clipout | `reload-smg-grab` +3 | clip `reload` |
| `gun.mac10.draw` | world (yours 2D) | Weapon_MAC10.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.mac10.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.mp9.fire` | world (yours 2D) | Weapon_MP9.Single | `shot-mp9` +2 |  |
| `gun.mp9.far` | world (yours 2D) | Weapon_MP9.SingleDistant | `shot-mp9-far` |  |
| `gun.mp9.reload` | world (yours 2D) | Weapon_MP9.Clipout | `reload-smg-grab` +3 | clip `reload` |
| `gun.mp9.draw` | world (yours 2D) | Weapon_MP9.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.mp9.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.mp7.fire` | world (yours 2D) | Weapon_MP7.Single | `shot-mp7` +2 |  |
| `gun.mp7.far` | world (yours 2D) | Weapon_MP7.SingleDistant | `shot-mp7-far` |  |
| `gun.mp7.reload` | world (yours 2D) | Weapon_MP7.Clipout | `reload-smg-grab` +3 | clip `reload` |
| `gun.mp7.draw` | world (yours 2D) | Weapon_MP7.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.mp7.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.smg.fire` | world (yours 2D) | Weapon_MP5.Single | `shot-smg` +2 |  |
| `gun.smg.reload` | world (yours 2D) | Weapon_MP5.Clipout | `reload-smg-grab` +3 | clip `reload` |
| `gun.smg.draw` | world (yours 2D) | Weapon_MP5.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.smg.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.bizon.fire` | world (yours 2D) | Weapon_bizon.Single | `shot-bizon` +2 |  |
| `gun.bizon.far` | world (yours 2D) | Weapon_bizon.SingleDistant | `shot-bizon-far` |  |
| `gun.bizon.reload` | world (yours 2D) | Weapon_bizon.Clipout | `reload-smg-grab` +3 | clip `reload` |
| `gun.bizon.draw` | world (yours 2D) | Weapon_bizon.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.bizon.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.ump45.fire` | world (yours 2D) | Weapon_UMP45.Single | `shot-ump45` +2 |  |
| `gun.ump45.far` | world (yours 2D) | Weapon_UMP45.SingleDistant | `shot-ump45-far` |  |
| `gun.ump45.reload` | world (yours 2D) | Weapon_UMP45.Clipout | `reload-smg-grab` +3 | clip `reload` |
| `gun.ump45.draw` | world (yours 2D) | Weapon_UMP45.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.ump45.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.p90.fire` | world (yours 2D) | Weapon_P90.Single | `shot-p90` +2 |  |
| `gun.p90.far` | world (yours 2D) | Weapon_P90.SingleDistant | `shot-p90-far` |  |
| `gun.p90.reload` | world (yours 2D) | Weapon_P90.Clipout | `reload-smg-grab` +3 | clip `reload` |
| `gun.p90.draw` | world (yours 2D) | Weapon_P90.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.p90.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.shotgun.fire` | world (yours 2D) | Weapon_Nova.Single | `shot-shotgun` +2 |  |
| `gun.shotgun.far` | world (yours 2D) | Weapon_Nova.SingleDistant | `shot-shotgun-far` |  |
| `gun.shotgun.reload` | world (yours 2D) | Weapon_Nova.Insertshell | `reload-pump-grab` +3 | clip `reload` |
| `gun.shotgun.draw` | world (yours 2D) | Weapon_Nova.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.shotgun.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.shotgun.action` | world (yours 2D) | Weapon_Nova.Pump | `reload-pump-2` | clip `fire` |
| `gun.xm1014.fire` | world (yours 2D) | Weapon_XM1014.Single | `shot-xm1014` +2 |  |
| `gun.xm1014.far` | world (yours 2D) | Weapon_XM1014.SingleDistant | `shot-xm1014-far` |  |
| `gun.xm1014.reload` | world (yours 2D) | Weapon_XM1014.InsertShell | `reload-pump-grab` +3 | clip `reload` |
| `gun.xm1014.draw` | world (yours 2D) | Weapon_XM1014.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.xm1014.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.galil.fire` | world (yours 2D) | Weapon_GalilAR.Single | `shot-galil` +2 |  |
| `gun.galil.far` | world (yours 2D) | Weapon_GalilAR.SingleDistant | `shot-galil-far` |  |
| `gun.galil.reload` | world (yours 2D) | Weapon_GalilAR.Clipout | `reload-rifle-grab` +3 | clip `reload` |
| `gun.galil.draw` | world (yours 2D) | Weapon_GalilAR.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.galil.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.famas.fire` | world (yours 2D) | Weapon_FAMAS.Single | `shot-famas` +2 |  |
| `gun.famas.far` | world (yours 2D) | Weapon_FAMAS.SingleDistant | `shot-famas-far` |  |
| `gun.famas.reload` | world (yours 2D) | Weapon_FAMAS.Clipout | `reload-rifle-grab` +3 | clip `reload` |
| `gun.famas.draw` | world (yours 2D) | Weapon_FAMAS.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.famas.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.ak.fire` | world (yours 2D) | Weapon_AK47.Single | `shot-ak` +2 |  |
| `gun.ak.far` | world (yours 2D) | Weapon_AK47.SingleDistant | `shot-ak-far` |  |
| `gun.ak.reload` | world (yours 2D) | Weapon_AK47.Clipout | `reload-rifle-grab` +3 | clip `reload` |
| `gun.ak.draw` | world (yours 2D) | Weapon_AK47.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.ak.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.m4.fire` | world (yours 2D) | Weapon_M4A4.Single | `shot-m4` +2 |  |
| `gun.m4.far` | world (yours 2D) | Weapon_M4A4.SingleDistant | `shot-m4-far` |  |
| `gun.m4.reload` | world (yours 2D) | Weapon_M4A1.Clipout | `reload-rifle-grab` +3 | clip `reload` |
| `gun.m4.draw` | world (yours 2D) | Weapon_M4A1.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.m4.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.m4s.fire` | world (yours 2D) | Weapon_M4A1.Silenced | `shot-m4s` +2 |  |
| `gun.m4s.reload` | world (yours 2D) | Weapon_M4A1.Clipout | `reload-rifle-grab` +3 | clip `reload` |
| `gun.m4s.draw` | world (yours 2D) | Weapon_M4A1.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.m4s.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.sg553.fire` | world (yours 2D) | Weapon_sg556.Single | `shot-sg553` +2 |  |
| `gun.sg553.far` | world (yours 2D) | Weapon_sg556.SingleDistant | `shot-sg553-far` |  |
| `gun.sg553.reload` | world (yours 2D) | Weapon_sg556.Clipout | `reload-rifle-grab` +3 | clip `reload` |
| `gun.sg553.draw` | world (yours 2D) | Weapon_sg556.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.sg553.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.aug.fire` | world (yours 2D) | Weapon_AUG.Single | `shot-aug` +2 |  |
| `gun.aug.far` | world (yours 2D) | Weapon_AUG.SingleDistant | `shot-aug-far` |  |
| `gun.aug.reload` | world (yours 2D) | Weapon_AUG.Clipout | `reload-rifle-grab` +3 | clip `reload` |
| `gun.aug.draw` | world (yours 2D) | Weapon_AUG.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.aug.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.ssg08.fire` | world (yours 2D) | Weapon_SSG08.Single | `shot-ssg08` +2 |  |
| `gun.ssg08.far` | world (yours 2D) | Weapon_SSG08.SingleDistant | `shot-ssg08-far` |  |
| `gun.ssg08.reload` | world (yours 2D) | Weapon_SSG08.Clipout | `reload-bolt-grab` +3 | clip `reload` |
| `gun.ssg08.draw` | world (yours 2D) | Weapon_SSG08.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.ssg08.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.ssg08.action` | world (yours 2D) | Weapon_SSG08.BoltBack | `reload-bolt-2` | clip `fire` |
| `gun.sniper.fire` | world (yours 2D) | Weapon_AWP.Single | `shot-sniper` +2 |  |
| `gun.sniper.far` | world (yours 2D) | Weapon_AWP.SingleDistant | `shot-sniper-far` |  |
| `gun.sniper.reload` | world (yours 2D) | Weapon_AWP.Clipout | `reload-bolt-grab` +3 | clip `reload` |
| `gun.sniper.draw` | world (yours 2D) | Weapon_AWP.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.sniper.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.sniper.action` | world (yours 2D) | Weapon_AWP.BoltBack | `reload-bolt-2` | clip `fire` |
| `gun.lmg.fire` | world (yours 2D) | Weapon_M249.Single | `shot-lmg` +2 |  |
| `gun.lmg.far` | world (yours 2D) | Weapon_M249.SingleDistant | `shot-lmg-far` |  |
| `gun.lmg.reload` | world (yours 2D) | Weapon_M249.Boxout | `reload-lmg-grab` +3 | clip `reload` |
| `gun.lmg.draw` | world (yours 2D) | Weapon_M249.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.lmg.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.negev.fire` | world (yours 2D) | Weapon_Negev.Single | `shot-negev` +2 |  |
| `gun.negev.far` | world (yours 2D) | Weapon_Negev.SingleDistant | `shot-negev-far` |  |
| `gun.negev.reload` | world (yours 2D) | Weapon_Negev.Boxout | `reload-lmg-grab` +3 | clip `reload` |
| `gun.negev.draw` | world (yours 2D) | Weapon_Negev.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.negev.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.p2000.fire` | world (yours 2D) | Weapon_hkp2000.Single | `shot-p2000` +2 |  |
| `gun.p2000.far` | world (yours 2D) | Weapon_hkp2000.SingleDistant | `shot-p2000-far` |  |
| `gun.p2000.reload` | world (yours 2D) | Weapon_hkp2000.Clipout | `reload-pistol-grab` +3 | clip `reload` |
| `gun.p2000.draw` | world (yours 2D) | Weapon_hkp2000.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.p2000.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.elite.fire` | world (yours 2D) | Weapon_ELITE.Single | `shot-elite` +2 |  |
| `gun.elite.far` | world (yours 2D) | Weapon_ELITE.SingleDistant | `shot-elite-far` |  |
| `gun.elite.reload` | world (yours 2D) | Weapon_ELITE.Clipout | `reload-pistol-grab` +3 | clip `reload` |
| `gun.elite.draw` | world (yours 2D) | Weapon_ELITE.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.elite.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.revolver.fire` | world (yours 2D) | Weapon_Revolver.Single | `shot-revolver` +2 |  |
| `gun.revolver.far` | world (yours 2D) | Weapon_Revolver.SingleDistant | `shot-revolver-far` |  |
| `gun.revolver.reload` | world (yours 2D) | Weapon_Revolver.Clipout | `reload-pistol-grab` +3 | clip `reload` |
| `gun.revolver.draw` | world (yours 2D) | Weapon_Revolver.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.revolver.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.mag7.fire` | world (yours 2D) | Weapon_Mag7.Single | `shot-mag7` +2 |  |
| `gun.mag7.far` | world (yours 2D) | Weapon_Mag7.SingleDistant | `shot-mag7-far` |  |
| `gun.mag7.reload` | world (yours 2D) | Weapon_Mag7.Clipout | `reload-pump-grab` +3 | clip `reload` |
| `gun.mag7.draw` | world (yours 2D) | Weapon_Mag7.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.mag7.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.mag7.action` | world (yours 2D) | Weapon_Mag7.PumpBack | `reload-pump-2` | clip `fire` |
| `gun.sawedoff.fire` | world (yours 2D) | Weapon_Sawedoff.Single | `shot-sawedoff` +2 |  |
| `gun.sawedoff.far` | world (yours 2D) | Weapon_Sawedoff.SingleDistant | `shot-sawedoff-far` |  |
| `gun.sawedoff.reload` | world (yours 2D) | Weapon_Sawedoff.Insertshell | `reload-pump-grab` +3 | clip `reload` |
| `gun.sawedoff.draw` | world (yours 2D) | Weapon_Sawedoff.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.sawedoff.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.sawedoff.action` | world (yours 2D) | Weapon_Sawedoff.Pump | `reload-pump-2` | clip `fire` |
| `gun.scar20.fire` | world (yours 2D) | Weapon_SCAR20.Single | `shot-scar20` +2 |  |
| `gun.scar20.far` | world (yours 2D) | Weapon_SCAR20.SingleDistant | `shot-scar20-far` |  |
| `gun.scar20.reload` | world (yours 2D) | Weapon_SCAR20.Clipout | `reload-rifle-grab` +3 | clip `reload` |
| `gun.scar20.draw` | world (yours 2D) | Weapon_SCAR20.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.scar20.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.g3sg1.fire` | world (yours 2D) | Weapon_G3SG1.Single | `shot-g3sg1` +2 |  |
| `gun.g3sg1.far` | world (yours 2D) | Weapon_G3SG1.SingleDistant | `shot-g3sg1-far` |  |
| `gun.g3sg1.reload` | world (yours 2D) | Weapon_G3SG1.Clipout | `reload-rifle-grab` +3 | clip `reload` |
| `gun.g3sg1.draw` | world (yours 2D) | Weapon_G3SG1.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.g3sg1.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.dry.rifle` | world (yours 2D) | Default.ClipEmpty_Rifle | `fx-dry-0` |  |
| `gun.dry.pistol` | world (yours 2D) | Default.ClipEmpty_Pistol | `fx-dry-0` |  |
| `gun.scope` | world (yours 2D) | Weapon_AWP.Zoom | `fx-scope-0` |  |
| `gun.zeus.fire` | world (yours 2D) | Weapon_Taser.Single | `shot-pistol` +2 |  |
| `gun.zeus.draw` | world (yours 2D) | Weapon_Taser.Draw | `fx-draw-0` +1 | clip `draw` |
| `gun.zeus.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `gun.aug.zoom` | world (yours 2D) | Weapon_AUG.ZoomIn | `fx-scope-0` |  |
| `gun.aug.zoomout` | world (yours 2D) | Weapon_AUG.ZoomOut | `fx-scope-0` |  |
| `gun.sg553.zoom` | world (yours 2D) | Weapon_sg556.ZoomIn | `fx-scope-0` |  |
| `gun.sg553.zoomout` | world (yours 2D) | Weapon_sg556.ZoomOut | `fx-scope-0` |  |
| `gun.sniper.zoom` | world (yours 2D) | Weapon_AWP.Zoom | `fx-scope-0` |  |
| `gun.sniper.zoomout` | world (yours 2D) | Weapon_AWP.ZoomOut | `fx-scope-0` |  |
| `gun.ssg08.zoom` | world (yours 2D) | Weapon_SSG08.Zoom | `fx-scope-0` |  |
| `gun.ssg08.zoomout` | world (yours 2D) | Weapon_SSG08.Zoom | `fx-scope-0` |  |
| `gun.scar20.zoom` | world (yours 2D) | Weapon_SCAR20.Zoom | `fx-scope-0` |  |
| `gun.scar20.zoomout` | world (yours 2D) | Weapon_SCAR20.Zoom | `fx-scope-0` |  |
| `gun.g3sg1.zoom` | world (yours 2D) | Weapon_G3SG1.Zoom | `fx-scope-0` |  |
| `gun.g3sg1.zoomout` | world (yours 2D) | Weapon_G3SG1.ZoomOut | `fx-scope-0` |  |
| `gun.nearlyempty` | world (yours 2D) | Default.NearlyEmpty | `fx-dry-0` |  |
| `gun.negev.focused` | world (yours 2D) | Weapon_Negev.SingleFocused | `shot-negev` +2 |  |
| `gun.casing` | world (yours 2D) | Bounce.Shell | `fx-casing-0` +3 |  |
| `gun.casing.shotgun` | world (yours 2D) | Bounce.ShotgunShell | `fx-casing-0` +3 |  |
| `gun.move` | world (yours 2D) | Weapon.WeaponMove1 | silent |  |
| `knife.draw` | world (yours 2D) | Weapon_Knife.Deploy | `fx-knifedraw-0` | clip `draw` |
| `knife.slash` | world (yours 2D) | Weapon_Knife.Slash | `fx-slash-0` +2 | clip `light` |
| `knife.slash.heavy` | world (yours 2D) | Weapon_Knife.Swish.Heavy | `fx-slash-0` +2 | clip `heavy` |
| `knife.hit` | world (yours 2D) | Weapon_Knife.Hit | `fx-stab-0` +2 |  |
| `knife.stab` | world (yours 2D) | Weapon_Knife.Stab | `fx-stab-0` +2 |  |
| `knife.hitwall` | world (yours 2D) | Weapon_Knife.HitWall | `fx-wall-0` +2 |  |
| `knife.inspect` | world (yours 2D) | — | silent | clip `inspect` |
| `nade.he.draw` | world (yours 2D) | HEGrenade.Draw | silent | clip `draw` |
| `nade.he.pin` | world (yours 2D) | HEGrenade.PullPin | `fx-pin-0` | clip `prime` |
| `nade.he.throw` | world (yours 2D) | HEGrenade.Throw | synth: whoosh | clip `throw` |
| `nade.he.bounce` | world (yours 2D) | HEGrenade.Bounce | `fx-bounce-0` +2 |  |
| `nade.flash.draw` | world (yours 2D) | Flashbang.Draw | silent | clip `draw` |
| `nade.flash.pin` | world (yours 2D) | Flashbang.PullPin | `fx-pin-0` | clip `prime` |
| `nade.flash.throw` | world (yours 2D) | Flashbang.Throw | synth: whoosh | clip `throw` |
| `nade.flash.bounce` | world (yours 2D) | Flashbang.Bounce | `fx-bounce-0` +2 |  |
| `nade.smoke.draw` | world (yours 2D) | SmokeGrenade.Draw | silent | clip `draw` |
| `nade.smoke.pin` | world (yours 2D) | SmokeGrenade.PullPin | `fx-pin-0` | clip `prime` |
| `nade.smoke.throw` | world (yours 2D) | SmokeGrenade.Throw | synth: whoosh | clip `throw` |
| `nade.smoke.bounce` | world (yours 2D) | SmokeGrenade.Bounce | `fx-bounce-0` +2 |  |
| `nade.decoy.draw` | world (yours 2D) | Decoy.Draw | silent | clip `draw` |
| `nade.decoy.pin` | world (yours 2D) | Decoy.PullPin | `fx-pin-0` | clip `prime` |
| `nade.decoy.throw` | world (yours 2D) | Decoy.Throw | synth: whoosh | clip `throw` |
| `nade.decoy.bounce` | world (yours 2D) | Grenade.ImpactHard | `fx-bounce-0` +2 |  |
| `nade.molotov.draw` | world (yours 2D) | Molotov.Draw | silent | clip `draw` |
| `nade.molotov.pin` | world (yours 2D) | Molotov.PreThrow | `fx-pin-0` | clip `prime` |
| `nade.molotov.throw` | world (yours 2D) | Molotov.Throw | synth: whoosh | clip `throw` |
| `nade.molotov.bounce` | world (yours 2D) | Molotov.Bounce | `fx-bounce-0` +2 |  |
| `nade.incendiary.draw` | world (yours 2D) | IncGrenade.Draw | silent | clip `draw` |
| `nade.incendiary.pin` | world (yours 2D) | IncGrenade.PullPin | `fx-pin-0` | clip `prime` |
| `nade.incendiary.throw` | world (yours 2D) | IncGrenade.Throw | synth: whoosh | clip `throw` |
| `nade.incendiary.bounce` | world (yours 2D) | IncGrenade.Bounce | `fx-bounce-0` +2 |  |
| `nade.he.explode` | world (yours 2D) | BaseGrenade.Explode | `fx-he-0` +2 |  |
| `nade.he.effect` | world (yours 2D) | BaseExplosionEffect.Sound | silent |  |
| `nade.he.far` | world (yours 2D) | BaseGrenade.ExplodeDistant | `fx-low-0` |  |
| `nade.flash.explode` | world (yours 2D) | Flashbang.Explode | `fx-flash-0` |  |
| `nade.flash.far` | world (yours 2D) | Flashbang.ExplodeDistant | silent |  |
| `nade.flash.ring` | own 2D | Flashbang.Ring.Long | synth: ring |  |
| `nade.flash.ring.medium` | own 2D | Flashbang.Ring.Medium | synth: ring |  |
| `nade.flash.ring.short` | own 2D | Flashbang.Ring.Short | synth: ring |  |
| `nade.smoke.emit` | world (yours 2D) | BaseSmokeEffect.Sound | `fx-poof-0` +1 |  |
| `nade.smoke.far` | world (yours 2D) | BaseSmokeEffect.SoundDistant | silent |  |
| `nade.smoke.clear` | world (yours 2D) | SmokeGrenade.Clear | silent |  |
| `nade.decoy.pop` | world (yours 2D) | — | synth: pop |  |
| `nade.molotov.ignite` | world (yours 2D) | Molotov.Start | `fx-glass-0` +2 |  |
| `nade.molotov.far` | world (yours 2D) | Molotov.StartDistant | silent |  |
| `nade.molotov.smash` | world (yours 2D) | Molotov.Smash | silent |  |
| `nade.incendiary.ignite` | world (yours 2D) | IncGrenade.Start | synth: blast |  |
| `nade.incendiary.far` | world (yours 2D) | IncGrenade.Distant | silent |  |
| `nade.incendiary.pop` | world (yours 2D) | IncGrenade.Pop | silent |  |
| `nade.molotov.air` | world (yours 2D) | Molotov.StartFailed | `fx-glass-0` +2 |  |
| `nade.incendiary.air` | world (yours 2D) | IncGrenade.StartFailed | silent |  |
| `nade.fire.loop` | world (yours 2D) | Inferno.Loop | `fx-fire-0` |  |
| `nade.fire.crackle` | world (yours 2D) | Inferno.Fire.Ignite | synth: crackle |  |
| `nade.fire.fade` | world (yours 2D) | Inferno.FadeOut | silent |  |
| `nade.fire.out` | world (yours 2D) | Molotov.Extinguish | synth: douse |  |
| `step.concrete` | world (yours 2D) | CT_Concrete.StepLeft | `step-concrete-0` +4 |  |
| `land.concrete` | world (yours 2D) | Land_Concrete.StepLeft | `fx-land-0` +1 |  |
| `step.metal` | world (yours 2D) | CT_SolidMetal.StepLeft | `step-metal-0` +4 |  |
| `land.metal` | world (yours 2D) | Land_SolidMetal.StepLeft | `fx-land-0` +1 |  |
| `step.wood` | world (yours 2D) | CT_Wood.StepLeft | `step-wood-0` +4 |  |
| `land.wood` | world (yours 2D) | Land_Wood.StepLeft | `fx-land-0` +1 |  |
| `step.grass` | world (yours 2D) | CT_Grass.StepLeft | `step-grass-0` +4 |  |
| `land.grass` | world (yours 2D) | Land_Grass.StepLeft | `fx-land-0` +1 |  |
| `step.carpet` | world (yours 2D) | CT_Carpet.StepLeft | `step-carpet-0` +4 |  |
| `land.carpet` | world (yours 2D) | Land_Carpet.StepLeft | `fx-land-0` +1 |  |
| `step.ladder` | world (yours 2D) | CT_Ladder.StepLeft | `step-metal-0` +4 |  |
| `step.ladder.wood` | world (yours 2D) | CT_Wood_Ladder.StepLeft | `step-wood-0` +4 |  |
| `step.gear.ct` | world (yours 2D) | Gear.CT | silent |  |
| `step.gear.t` | world (yours 2D) | Gear.T | silent |  |
| `player.jump` | world (yours 2D) | Default.WalkJump | silent |  |
| `impact.concrete` | world (yours 2D) | Concrete.BulletImpact | `fx-wall-0` +2 |  |
| `impact.wood` | world (yours 2D) | Wood.BulletImpact | `fx-wall-0` +2 |  |
| `impact.metal` | world (yours 2D) | SolidMetal.BulletImpact | `fx-wall-0` +2 |  |
| `impact.glass` | world (yours 2D) | Glass.BulletImpact | `fx-glass-0` +2 |  |
| `impact.sand` | world (yours 2D) | Sand.BulletImpact | `fx-wall-0` +2 |  |
| `impact.dirt` | world (yours 2D) | Dirt.BulletImpact | `fx-wall-0` +2 |  |
| `impact.plaster` | world (yours 2D) | drywall.BulletImpact | `fx-wall-0` +2 |  |
| `impact.tile` | world (yours 2D) | Tile.BulletImpact | `fx-wall-0` +2 |  |
| `impact.flesh` | world (yours 2D) | Flesh.BulletImpact | `fx-flesh-0` +2 |  |
| `impact.ricochet` | world (yours 2D) | FX_RicochetSound.Ricochet | silent |  |
| `item.drop` | world (yours 2D) | weapon.Rifle.Impact | `fx-bounce-0` +2 |  |
| `item.drop.pistol` | world (yours 2D) | weapon.Pistol.Impact | `fx-bounce-0` +2 |  |
| `item.pickup` | world (yours 2D) | Player.PickupWeapon | `fx-pickup-0` |  |
| `item.pickup.c4` | world (yours 2D) | Player.PickupC4 | `fx-pickup-0` |  |
| `c4.initiate` | world (yours 2D) | c4.initiate | synth: beep |  |
| `c4.key` | world (yours 2D) | c4.keypressquiet | synth: key |  |
| `c4.beep` | world (yours 2D) | C4.PlantSound | synth: beep |  |
| `c4.warn` | world (yours 2D) | C4.10Seconds | silent |  |
| `c4.beep.b` | world (yours 2D) | C4.PlantSoundB | silent |  |
| `c4.beep.10` | world (yours 2D) | C4.PlantSound_10sec | synth: beep |  |
| `c4.beep.b10` | world (yours 2D) | C4.PlantSoundB_10sec | silent |  |
| `c4.flash` | world (yours 2D) | C4.LightFlash | silent |  |
| `c4.trip` | world (yours 2D) | C4.ExplodeTriggerTrip | silent |  |
| `c4.explodewarn` | world (yours 2D) | C4.ExplodeWarning | silent |  |
| `c4.disarm.start` | world (yours 2D) | c4.disarmstart | silent |  |
| `c4.disarm.finish` | world (yours 2D) | c4.disarmfinish | silent |  |
| `c4.explode` | world (yours 2D) | c4.explode | `fx-bomb-0` |  |
| `c4.explode.close` | world (yours 2D) | c4.explode.close | `fx-bomblow-0` |  |
| `c4.drop` | world (yours 2D) | weapon.C4.Impact | `fx-bounce-0` +2 |  |
| `player.death` | world (yours 2D) | Player.Death | `fx-death-0` |  |
| `hurt.fall` | world (yours 2D) | Player.DamageFall | `fx-land-0` +1 |  |
| `hurt.burn` | world (yours 2D) | Player.BurnDamage | silent |  |
| `hurt.body` | own 2D | Player.DamageBody.Victim | silent |  |
| `hurt.head` | own 2D | Player.DamageHeadShot.Victim | synth: hs.flesh |  |
| `hurt.head.helmet` | own 2D | Player.DamageHeadShotArmor.Victim | synth: hs.helmet |  |
| `hurt.body.onlooker` | world (yours 2D) | Player.DamageBody.Onlooker | `fx-flesh-0` +2 |  |
| `hurt.head.onlooker` | world (yours 2D) | Player.DamageHeadShot.Onlooker | `fx-flesh-0` +2 |  |
| `hurt.head.helmet.onlooker` | world (yours 2D) | Player.DamageHeadShotArmor.Onlooker | synth: hs.helmet |  |
| `hurt.head.kill` | own 2D | Player.DeathHeadShot.Victim | synth: hs.flesh |  |
| `hurt.head.helmet.kill` | own 2D | Player.DeathHeadShotArmor.Victim | synth: hs.helmet |  |
| `hurt.head.helmet.kill.dink` | own 2D | Player.DeathHeadShot.Victim.Dink | silent |  |
| `hurt.head.helmet.kill.flesh` | own 2D | Player.DeathHeadShot.Victim.Flesh | silent |  |
| `hurt.head.kill.onlooker` | world (yours 2D) | Player.DeathHeadShot.Onlooker | `fx-flesh-0` +2 |  |
| `hurt.head.helmet.kill.onlooker` | world (yours 2D) | Player.DeathHeadShotArmor.Onlooker | synth: hs.helmet |  |
| `hurt.head.helmet.kill.onlooker.dink` | world (yours 2D) | Player.DeathHeadShot.Dink | silent |  |
| `hurt.head.helmet.kill.onlooker.flesh` | world (yours 2D) | Player.DeathHeadShot.Flesh | silent |  |
| `ui.hit` | UI 2D | Player.DamageBody.AttackerFeedback | synth: hit.body |  |
| `ui.hit.head` | UI 2D | Player.DamageHeadShot.AttackerFeedback | synth: hs.flesh |  |
| `ui.hit.helmet` | UI 2D | Player.DamageHeadShotArmor.AttackerFeedback | synth: hs.helmet |  |
| `ui.hit.armor` | UI 2D | Player.DamageBodyArmor.AttackerFeedback | synth: hit.armor |  |
| `ui.hit.armor.flesh` | UI 2D | Player.DamageBodyArmor.AttackerFeedbackFlesh | silent |  |
| `ui.hit.knife` | UI 2D | Player.DamageBody.Knife.AttackerFeedback | silent |  |
| `ui.kill.armor` | UI 2D | Player.DeathBodyArmor.AttackerFeedback | `fx-kill-0` +1 |  |
| `ui.kill.armor.flesh` | UI 2D | Player.DeathBodyArmor.AttackerFeedbackFlesh | silent |  |
| `hurt.body.armor` | own 2D | Player.DamageBodyArmor.Victim | synth: hit.armor |  |
| `hurt.body.armor.kill` | own 2D | Player.DeathBodyArmor.Victim | synth: hit.armor |  |
| `hurt.body.armor.onlooker` | world (yours 2D) | Player.DamageBodyArmor.Onlooker | synth: hit.armor |  |
| `hurt.body.armor.onlooker.flesh` | world (yours 2D) | Player.DamageBodyArmor.OnlookerFlesh | silent |  |
| `hurt.body.armor.kill.onlooker` | world (yours 2D) | Player.DeathBodyArmor.Onlooker | synth: hit.armor |  |
| `hurt.body.kill` | own 2D | Player.DeathBody.Victim | silent |  |
| `hurt.body.kill.flesh` | own 2D | Player.DeathBody.Flesh | silent |  |
| `hurt.body.kill.onlooker` | world (yours 2D) | Player.DeathBody.Onlooker | `fx-flesh-0` +2 |  |
| `hurt.body.kill.onlooker.flesh` | world (yours 2D) | Player.DeathBody.Flesh | silent |  |
| `ui.kill` | UI 2D | Player.DeathBody.AttackerFeedback | `fx-kill-0` +1 |  |
| `ui.kill.head` | UI 2D | Player.DeathHeadShot.AttackerFeedback | synth: hs.kill |  |
| `ui.kill.head.helmet` | UI 2D | Player.DeathHeadShot.AttackerFeedback.Dink | synth: hs.kill.helmet |  |
| `ui.kill.head.helmet.flesh` | UI 2D | Player.DeathHeadShot.AttackerFeedback.Flesh | silent |  |
| `ui.buy` | UI 2D | UIPanorama.buymenu_purchase | silent |  |
| `ui.buy.fail` | UI 2D | UIPanorama.buymenu_failure | silent |  |
| `ui.menu` | UI 2D | UIPanorama.buymenu_select | silent |  |
| `ui.round.won` | UI 2D | UIPanorama.round_report_round_won | silent |  |
| `ui.round.lost` | UI 2D | UIPanorama.round_report_round_lost | silent |  |
| `world.glass.break` | world (yours 2D) | Glass.Break | `fx-glass-0` +2 |  |
| `world.break` | world (yours 2D) | Wood.Break | `fx-wall-0` +2 |  |
| `world.door.open` | world (yours 2D) | Door.wood_full_open | silent |  |
| `world.door.close` | world (yours 2D) | Door.wood_full_close | silent |  |
| `music.won` | music 2D | Music.WonRound.valve_cs2_01 | silent |  |
| `music.lost` | music 2D | Music.LostRound.valve_cs2_01 | silent |  |
| `music.mvp` | music 2D | Music.MVPAnthem.valve_cs2_01 | silent |  |
| `radio.start.sas` | team radio 2D | sas.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.seal` | team radio 2D | seal.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.swat` | team radio 2D | swat.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.fbihrt` | team radio 2D | fbihrt.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.gendarmerie_male` | team radio 2D | gendarmerie_male.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.seal_diver_01` | team radio 2D | seal_diver_01.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.phoenix` | team radio 2D | phoenix.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.leet` | team radio 2D | leet.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.balkan` | team radio 2D | balkan.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.professional` | team radio 2D | professional.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.jungle_male` | team radio 2D | jungle_male.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.seal_fem` | team radio 2D | seal_fem.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.seal_diver_02` | team radio 2D | seal_diver_02.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.fbihrt_epic` | team radio 2D | fbihrt_epic.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.gendarmerie_fem_epic` | team radio 2D | gendarmerie_fem_epic.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.seal_epic` | team radio 2D | seal_epic.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.gsg9` | team radio 2D | gsg9.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.swat_epic` | team radio 2D | swat_epic.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.swat_fem` | team radio 2D | swat_fem.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.balkan_epic` | team radio 2D | balkan_epic.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.jungle_male_epic` | team radio 2D | jungle_male_epic.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.jungle_fem_epic` | team radio 2D | jungle_fem_epic.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.jungle_fem` | team radio 2D | jungle_fem.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.leet_epic` | team radio 2D | leet_epic.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.professional_fem` | team radio 2D | professional_fem.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `radio.start.professional_epic` | team radio 2D | professional_epic.vrr: TLK_radio.go / letsgo / locknload / moveout | silent | |
| `vo.nade.sas` | world, team radio (yours 2D) | sas.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.seal` | world, team radio (yours 2D) | seal.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.swat` | world, team radio (yours 2D) | swat.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.fbihrt` | world, team radio (yours 2D) | fbihrt.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.gendarmerie_male` | world, team radio (yours 2D) | gendarmerie_male.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.seal_diver_01` | world, team radio (yours 2D) | seal_diver_01.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.phoenix` | world, team radio (yours 2D) | phoenix.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.leet` | world, team radio (yours 2D) | leet.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.balkan` | world, team radio (yours 2D) | balkan.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.professional` | world, team radio (yours 2D) | professional.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.jungle_male` | world, team radio (yours 2D) | jungle_male.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.seal_fem` | world, team radio (yours 2D) | seal_fem.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.seal_diver_02` | world, team radio (yours 2D) | seal_diver_02.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.fbihrt_epic` | world, team radio (yours 2D) | fbihrt_epic.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.gendarmerie_fem_epic` | world, team radio (yours 2D) | gendarmerie_fem_epic.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.seal_epic` | world, team radio (yours 2D) | seal_epic.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.gsg9` | world, team radio (yours 2D) | gsg9.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.swat_epic` | world, team radio (yours 2D) | swat_epic.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.swat_fem` | world, team radio (yours 2D) | swat_fem.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.balkan_epic` | world, team radio (yours 2D) | balkan_epic.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.jungle_male_epic` | world, team radio (yours 2D) | jungle_male_epic.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.jungle_fem_epic` | world, team radio (yours 2D) | jungle_fem_epic.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.jungle_fem` | world, team radio (yours 2D) | jungle_fem.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.leet_epic` | world, team radio (yours 2D) | leet_epic.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.professional_fem` | world, team radio (yours 2D) | professional_fem.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.nade.professional_epic` | world, team radio (yours 2D) | professional_epic.vrr: TLK_Radio.FireInTheHole / Flashbang / Smoke / Decoy / Molotov / Incendiary | silent | grenade thrown (gd-nade-vo.js) |
| `vo.radio.sas` | world, team radio (yours 2D) | sas.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.sas` | world, team radio (yours 2D) | sas.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.seal` | world, team radio (yours 2D) | seal.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.seal` | world, team radio (yours 2D) | seal.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.swat` | world, team radio (yours 2D) | swat.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.swat` | world, team radio (yours 2D) | swat.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.fbihrt` | world, team radio (yours 2D) | fbihrt.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.fbihrt` | world, team radio (yours 2D) | fbihrt.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.gendarmerie_male` | world, team radio (yours 2D) | gendarmerie_male.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.gendarmerie_male` | world, team radio (yours 2D) | gendarmerie_male.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.seal_diver_01` | world, team radio (yours 2D) | seal_diver_01.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.seal_diver_01` | world, team radio (yours 2D) | seal_diver_01.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.phoenix` | world, team radio (yours 2D) | phoenix.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.phoenix` | world, team radio (yours 2D) | phoenix.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.leet` | world, team radio (yours 2D) | leet.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.leet` | world, team radio (yours 2D) | leet.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.balkan` | world, team radio (yours 2D) | balkan.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.balkan` | world, team radio (yours 2D) | balkan.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.professional` | world, team radio (yours 2D) | professional.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.professional` | world, team radio (yours 2D) | professional.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.jungle_male` | world, team radio (yours 2D) | jungle_male.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.jungle_male` | world, team radio (yours 2D) | jungle_male.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.seal_fem` | world, team radio (yours 2D) | seal_fem.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.seal_fem` | world, team radio (yours 2D) | seal_fem.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.seal_diver_02` | world, team radio (yours 2D) | seal_diver_02.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.seal_diver_02` | world, team radio (yours 2D) | seal_diver_02.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.fbihrt_epic` | world, team radio (yours 2D) | fbihrt_epic.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.fbihrt_epic` | world, team radio (yours 2D) | fbihrt_epic.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.gendarmerie_fem_epic` | world, team radio (yours 2D) | gendarmerie_fem_epic.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.gendarmerie_fem_epic` | world, team radio (yours 2D) | gendarmerie_fem_epic.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.seal_epic` | world, team radio (yours 2D) | seal_epic.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.seal_epic` | world, team radio (yours 2D) | seal_epic.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.gsg9` | world, team radio (yours 2D) | gsg9.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.gsg9` | world, team radio (yours 2D) | gsg9.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.swat_epic` | world, team radio (yours 2D) | swat_epic.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.swat_epic` | world, team radio (yours 2D) | swat_epic.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.swat_fem` | world, team radio (yours 2D) | swat_fem.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.swat_fem` | world, team radio (yours 2D) | swat_fem.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.balkan_epic` | world, team radio (yours 2D) | balkan_epic.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.balkan_epic` | world, team radio (yours 2D) | balkan_epic.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.jungle_male_epic` | world, team radio (yours 2D) | jungle_male_epic.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.jungle_male_epic` | world, team radio (yours 2D) | jungle_male_epic.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.jungle_fem_epic` | world, team radio (yours 2D) | jungle_fem_epic.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.jungle_fem_epic` | world, team radio (yours 2D) | jungle_fem_epic.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.jungle_fem` | world, team radio (yours 2D) | jungle_fem.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.jungle_fem` | world, team radio (yours 2D) | jungle_fem.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.leet_epic` | world, team radio (yours 2D) | leet_epic.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.leet_epic` | world, team radio (yours 2D) | leet_epic.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.professional_fem` | world, team radio (yours 2D) | professional_fem.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.professional_fem` | world, team radio (yours 2D) | professional_fem.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
| `vo.radio.professional_epic` | world, team radio (yours 2D) | professional_epic.vrr: TLK_Radio.* / TLK_CW.* (75 concepts: gd-radio.js RADIO_VO_CONCEPTS) | silent | radio command / chat wheel (gd-radio-vo.js) |
| `vo.bot.professional_epic` | world, team radio (yours 2D) | professional_epic.vrr: bot chatter TLK_* (31 concepts: gd-radio.js BOT_VO_CONCEPTS) | silent | bot chatter (gd-bot-chatter.js) |
