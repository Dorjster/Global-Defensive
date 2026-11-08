# Global Defensive 1.0.0: its own game; continues Infra Simulator 53.0.1

Created by **Darja**.

Global Defensive was a mode inside Infra Simulator from v40 to 53.0.1. From 1.0.0 it is its own game: its own app,
its own repository, its own settings folder and its own LAN port. The game itself is the same: every map, gun, rule,
number, sound and picture is as it was in Infra Simulator 53.0.0, plus the 53.0.1 asset-pack import, which ships here
for the first time.

## What is new

- **Its own app.** "Global Defensive" for macOS (Apple silicon) and Windows, with its own icon. It installs next to
  Infra Simulator; neither replaces or changes the other.
- **Straight into the game.** The start screen has Play, Practice, Host, Join, Settings and Credits (and Quit in the
  app). The menu behind it is a plain dark scene with the Global Defensive name. There is no hall, campaign, Payday or
  casino.
- **Its own LAN.** Rooms run on port 8090 (8091 for the secure address team voice needs in a browser), and the app's
  game list uses UDP port 47791. Infra Simulator keeps 8080, 8081 and 47790, so both games can host on the same
  computer and each Join list shows only its own game's rooms. Typing an Infra Simulator address in Join says so instead
  of loading the wrong game.
- **Your models and maps come with you.** The app keeps its data in `~/Library/Application Support/Global Defensive`
  (Windows: `%APPDATA%\Global Defensive`). On the first start, if Infra Simulator's folder has imported CS2 models or
  maps, the app offers to copy them, with your finishes (`gd-skins.json`), into its own folder. It only copies: the Infra
  Simulator folder is never moved, changed or deleted. On the Mac the copy is a file-system clone where the disk allows
  it, so it is quick and takes almost no extra space. A progress line shows how far it is. If you say not now, the app's
  menu and Settings have the same action for later.
- **Settings start fresh.** HUD, crosshair, key bindings and your name are kept per game, so Global Defensive starts
  with the defaults. Set them again once in Settings.
- **The importer uses the new names.** `tools/import-cs2-models.mjs` reads `~/Desktop/Global Defensive Assets` and
  writes `~/Desktop/Global Defensive Assets.zip`. An older "Infra Simulator Assets" folder, or its zip, is still found,
  and packs made by Infra Simulator import as they are. The old zip is never written over.
- **No private keys in the repository.** The secure address uses a certificate the game makes on your own computer the
  first time it needs one.

## Carried over from Infra Simulator 53.0.1

- Import the whole assets folder as one Finder zip in **Settings → Models and maps → Import asset pack**, and packs over
  2 GB import in the desktop app too. The full notes: [docs/history/UPDATE-v53.0.1.md](docs/history/UPDATE-v53.0.1.md).
- Everything in Global Defensive up to Infra Simulator 53.0.0: [docs/history](docs/history) (UPDATE-v40.md to
  UPDATE-v53.0.md).

## For developers

- Fresh history: this repository starts at 1.0.0. The Infra Simulator notes that describe Global Defensive are kept in
  `docs/history/`.
- `npm test` runs Global Defensive's tests from v53 unchanged, plus `tests/gd-standalone.mjs` (nothing from Infra
  Simulator is left in the game, no personal paths or keys are committed) in place of the old "other modes unchanged"
  check. `tests/no-valve-data.mjs` also refuses the local `user-assets` / `user-maps` symlinks.
- Third-party credits and licences: [CREDITS.md](CREDITS.md). Licence: all rights reserved ([LICENSE](LICENSE)).
