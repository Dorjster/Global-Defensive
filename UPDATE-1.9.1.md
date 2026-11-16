# Global Defensive 1.9.1

Created by **Darja**.

1.9.1 makes defusing work like CS2: you can look around, throw grenades, scope in, reload, switch weapons and crouch while
you defuse. Everyone in a LAN room should update to 1.9.1 together, because the host now checks these rules.

## Defusing

- You can look around while defusing. The bomb only has to stay in front of you: on top of it you can spin all the way
  round while looking down, and further away you can aim higher. Turn away too far and the defuse stops with a spark that
  everyone nearby hears. You can also start a defuse from a little further away than before.
- You can throw grenades while defusing. A grenade you pulled the pin on before pressing E throws when you let go.
  Mid-defuse, hold right-click, then left-click, then let go of right-click for a full throw. Throwing doesn't stop the
  defuse.
- Snipers can scope in while defusing. Hold left-click and the shot fires the moment you let go of E or the defuse
  finishes. Your weapon stays up while you defuse.
- You can reload, switch weapons and drop weapons without stopping the defuse, so you can use those sounds to cover the
  defuse click.
- You can crouch while defusing, at a slower crouch speed. Spamming crouch slows your crouch more with every press and
  briefly stops you crouching, as in CS2.
- Fixed: a player killed while defusing no longer plays the spark sound.

## Grenades

- Grenade throw strength now changes smoothly between full and underhand while you hold the buttons, and the grenade
  leaves when you let go of both.

## Your CS2 files

1.9.1 adds one CS2 sound: the spark when a defuse is cut by turning away. Without it the game plays its own short
crackle instead.

- **Easiest:** on a computer that already has the 1.9.0 assets, go to **Settings → Game → Models and maps → Import asset
  pack** and choose `Global Defensive 1.9.1 Update.zip` (made with the last command below).
- **From your own CS2 install:** run these in Terminal, in this folder. The importer backs up what it replaces first.

```bash
APP="$HOME/Library/Application Support/Global Defensive"
# The defuse spark (CS2's DoSpark sound)
node tools/import-cs2-sounds.mjs --only c4.spark --assets "$APP/assets"
# An update pack for your other computers: only the files changed since 1.9.0
node tools/make-update-pack.mjs --since 2026-11-16T18:00 --label 1.9.1
```

## Known limits

- Scoping in and firing straight away after a defuse follow CS2 as it was before its October 2025 update. CS2 today
  lowers your weapon while you defuse, blocks scoping and waits 150 ms before you can fire. GD follows the older rule on
  purpose.
- On a LAN, the held shot after letting go of E fires once the host confirms the defuse has ended, about 50 ms later.
- If you hold E while looking away, turning back onto the bomb only starts a defuse after a spark cut; otherwise press E
  again.
- The look-around, crouch-spam, throw-strength and switch rules come from CS:GO's code and are assumed unchanged in CS2.
- Everything listed under Known limits in [UPDATE-1.9.0.md](UPDATE-1.9.0.md) still applies.
