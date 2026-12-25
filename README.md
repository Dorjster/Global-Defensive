# Global Defensive 1.9.14

A CS2-style tactical shooter for the Mac, Windows and the browser: 5 vs 5 Defuse, Deathmatch and Practice, with bots or
with friends on your local network (up to 12 players in a room).

Created by **Darja**.

Global Defensive started as a mode inside Infra Simulator (v40 to 53.0.1). Since 1.0.0 it is its own game, with its own
app, settings folder and LAN port, so both games can be installed and played on the same computer.
What's new: [UPDATE-1.9.14.md](UPDATE-1.9.14.md) (and [UPDATE-1.9.13.md](UPDATE-1.9.13.md), [UPDATE-1.9.12.md](UPDATE-1.9.12.md), [UPDATE-1.9.11.md](UPDATE-1.9.11.md), [UPDATE-1.9.10.md](UPDATE-1.9.10.md), [UPDATE-1.9.9.md](UPDATE-1.9.9.md), [UPDATE-1.9.8.md](UPDATE-1.9.8.md), [UPDATE-1.9.7.md](UPDATE-1.9.7.md), [UPDATE-1.9.6.md](UPDATE-1.9.6.md), [UPDATE-1.9.5.md](UPDATE-1.9.5.md), [UPDATE-1.9.4.md](UPDATE-1.9.4.md), [UPDATE-1.9.3.md](UPDATE-1.9.3.md), [UPDATE-1.9.2.md](UPDATE-1.9.2.md), [UPDATE-1.9.1.md](UPDATE-1.9.1.md), [UPDATE-1.9.0.md](UPDATE-1.9.0.md), [UPDATE-1.8.0.md](UPDATE-1.8.0.md), [UPDATE-1.7.0.md](UPDATE-1.7.0.md), [UPDATE-1.6.0.md](UPDATE-1.6.0.md), [UPDATE-1.5.0.md](UPDATE-1.5.0.md), [UPDATE-1.1.0.md](UPDATE-1.1.0.md), [UPDATE-1.0.0.md](UPDATE-1.0.0.md)). Earlier notes, from the Infra Simulator days: [docs/history](docs/history).

## Install and play

- **Desktop app:** download the DMG (macOS, Apple silicon) or `GlobalDefensive-Setup.exe` (Windows) from this
  repository's releases. No Node.js is needed. The first screen offers **Play**, **Practice**, **Host**, **Join**,
  **Settings** and **Credits**.
- **First launch.** The installers are not signed with a paid Apple or Microsoft certificate, so the first launch needs
  one extra step:
  - **macOS:** open the DMG and drag **Global Defensive** to Applications, then open it. When macOS says it can't verify
    the app, click **Done**, open **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to
    Global Defensive. On macOS 14 and earlier you can right-click the app and choose **Open** instead. If you see "is
    damaged and can't be opened", run `xattr -cr "/Applications/Global Defensive.app"` in Terminal.
  - **Windows:** run `GlobalDefensive-Setup.exe`. If SmartScreen says "Windows protected your PC", click
    **More info → Run anyway**. Setup installs without asking any questions and starts the game. Later, start it from
    the **Global Defensive** shortcut in the Start menu or on the desktop.
  - **Slow or frozen-looking game:** if a yellow "Graphics hardware acceleration is off" banner appears, your graphics
    driver isn't being used. Update the driver (or, on a laptop, give Global Defensive the high-performance GPU in
    Windows Settings → System → Display → Graphics).
- **Coming from Infra Simulator?** The app keeps its data in its own folder (`~/Library/Application Support/Global
  Defensive`, on Windows `%APPDATA%\Global Defensive`). On the first start it offers to copy the CS2 models, maps and
  finishes you imported into Infra Simulator (its `assets/`, `maps/` and `gd-skins.json`). It only copies: the Infra
  Simulator folder is never moved, changed or deleted. You can do it later from the app's menu or from Settings.
  Settings (HUD, crosshair, key bindings) start fresh in Global Defensive.
- **Web version:** with Node.js 22 or newer, run `npm start` (or `node lan/server.mjs`) in this folder and open the
  printed `http://localhost:8090` address in Chrome. Friends on the same network open the printed LAN address.
- **Tests:** `npm test` (node only). Browser and desktop playtests: [tests/browser](tests/browser/README.md). What each
  test covers: [tests/README.md](tests/README.md).

## Controls

Rebind any key in **Settings → Controls**.

| Key | Action |
| --- | --- |
| W A S D · Shift · Ctrl or C · Space or mouse wheel | Run · walk quietly · crouch · jump (CS2 movement: counter-strafe to stop, steer in the air) |
| Left click · R · right mouse · F | Fire (hold for automatic guns) · reload · scope · inspect |
| 1 · 2 · 3 · 4 · 5 | Primary · pistol · knife · grenades (cycles) · bomb (Defuse) |
| 6 · 7 · 8 · 9 · 0 | HE grenade · flashbang · smoke · decoy · molotov / incendiary |
| B · Tab | Buy menu · scoreboard (hold) |
| G · E | Drop the item in hand · pick up / swap (Defuse: hold E on the planted bomb to defuse) |
| M · N | Change team · radar rotating / fixed |
| K · Y · U · Z | Team voice (push to talk) · chat to everyone · team chat · quick radio |
| Left / right click (dead) | Watch the next / previous teammate, through their own eyes |
| Esc · F9 · ` | Menu (Resume · Settings · Leave match) · performance overlay · console (`getpos`, `setpos`… in Practice) |

## Playing over the LAN

One computer hosts, the others join. Every computer must be on the same Wi-Fi or wired network.

- **Host:** in the app choose **Host**, pick the mode, map and bots, then **Host LAN game**. Or run `npm start` in this
  folder and open `http://localhost:8090` on the host computer itself.
- **Join:** in the app choose **Join**: it lists the Global Defensive games found on the network. Or type the host's
  address, for example `http://192.168.1.23:8090`, in Chrome or Edge on any computer, then **Join** with the room code.
- **Ports:** TCP 8090 (game), 8091 (the secure address, needed only for team voice in a browser) and UDP 47791 (the app's
  game list). Infra Simulator uses 8080, 8081 and 47790, so the two never see each other's rooms. If 8090 is taken,
  `PORT=8092 npm start` uses another port.
- **Firewall:** allow Global Defensive (or Node.js when you host with `npm start`) on **private** networks only.
- **First load of a CS2 map:** a guest downloads the host's map file once (22–56 MB per map); later loads are quick.

The full guide, with what to do when joining fails: [docs/GD-LAN-TONIGHT.md](docs/GD-LAN-TONIGHT.md).

## Your own CS2 models, maps and finishes

The game ships with its own models, maps and sounds (see [CREDITS.md](CREDITS.md)). Counter-Strike 2's own models, maps,
finishes, gloves and sounds are Valve's: they are never in this repository or the app. You can import them from files on
your own computer; they then stay on that computer, and a LAN host serves them only to the players in its own room.

- **Models and maps you downloaded:** put the downloads (zips, folders, `.glb`, `.fbx` or `.bsp` files) in
  `~/Desktop/Global Defensive Assets` and run `node tools/import-cs2-models.mjs`. They go to `user-assets/` and
  `user-maps/` (git-ignored) and into the app's own folder, and everything is written as one asset pack,
  `~/Desktop/Global Defensive Assets.zip`. An older `~/Desktop/Infra Simulator Assets` folder or pack is still found.
- **On another computer:** **Settings → Models and maps → Import asset pack** and choose that zip. You can also zip
  the whole assets folder with Finder (right-click → Compress) and import that one zip; packs over 2 GB work, and
  packs made by Infra Simulator import as they are.
- **Finishes and gloves from your own CS2 install:** [docs/GD-SKINS-IMPORT.md](docs/GD-SKINS-IMPORT.md) and
  [docs/GD-GLOVES-IMPORT.md](docs/GD-GLOVES-IMPORT.md). Sounds: [docs/GD-SOUNDS.md](docs/GD-SOUNDS.md).
- `tests/no-valve-data.mjs` (in `npm test`) checks that nothing imported is ever committed.

## More

- [docs/GD-PERFORMANCE.md](docs/GD-PERFORMANCE.md): staying smooth, the F9 overlay and how to measure.
- [docs/GD-RADAR.md](docs/GD-RADAR.md), [docs/GD-ATTACHMENTS.md](docs/GD-ATTACHMENTS.md),
  [docs/GD-CHECKLIST.md](docs/GD-CHECKLIST.md): how the radar, the weapon holds and the CS2 checklist work.
- Graphics: **Settings → Graphics preset** (Auto, which picks one from this computer's graphics, or Ultra, High, Medium,
  Low · no graphics card, Very Low · software rendering), resolution scale and frame-rate limit. If the game stutters,
  pick a lower preset and press F9 to see what limits it.

## Licence

Copyright (c) 2026 Dorjster. All rights reserved: see [LICENSE](LICENSE). The third-party models, sounds, textures,
fonts, map data and libraries keep their own licences, listed in [CREDITS.md](CREDITS.md).

Global Defensive is a fan-made game. It is not affiliated with or endorsed by Valve; Counter-Strike is Valve's trademark.
