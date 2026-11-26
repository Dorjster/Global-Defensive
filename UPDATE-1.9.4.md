# Global Defensive 1.9.4

Created by **Darja**.

1.9.4 continues the CS2 parity work after 1.9.3.

## Agents: hit boxes that match the body you see

Other players are drawn as CS2's own agents, and the game hits them with CS2's own 19 hit capsules. Since 1.9.2 those
capsules followed the legs as the body walks, runs and climbs. But they did not follow three things you see every round:
a player **reloading**, a player **ducking or standing up**, and the **planter**. In those moments the drawn head moved and
the head capsule stayed where the still pose had it, so only the middle of the head counted as a head shot. That is the
"hit boxes are lame, I have to shoot the centre of the head" problem. 1.9.4 makes the capsules follow the drawn body in all
three cases, on the host and on every player's screen the same way.

### What you see

- **Reloads.** CS2's reload clips move the head and arms a lot: up to 6.7 HU for the head (sniper, M4) on a head capsule
  that is only 4.3 HU across. Now the head, neck, chest, arms and hands are hit where the reload clip draws them, at that
  moment of the clip. A crouched reload uses CS2's crouched reload clip. Walking while reloading works too: the legs keep walking.
- **Ducking and standing up.** The body now goes down and up with the player's eye, which takes 1/8 s. The capsules go with it.
  Before, the capsules jumped all at once at the crouch key while the drawn body was still easing (up to 16 HU off for about
  0.2–0.3 s every time someone crouch-peeked).
- **The planter.** The kneel over the bomb moves the head up to 19 HU from a normal crouch. The planter is now hit where he kneels.
- **A pose bug in the drawn body is fixed.** Halfway through a crouch, the chest, head and gun snapped about 7 HU in one frame
  (the standing hold switched to the crouched hold at the halfway point). They now move smoothly all the way down. A duck in the
  middle of a reload also blends the standing and crouched reload clips, instead of switching clips at halfway. And when a
  plant or defuse starts, the chest now hands over to the clip smoothly; before, it snapped about 5 HU in the first frames.
- **Looking up and down.** Another player's chest now bends to his look in the same frame as his hit boxes. Before, the drawn
  chest eased toward the look a second time and trailed the capsules by up to ~3 HU at the head in a quick look up or down.
- **Reloads are drawn at the right moment.** Another player's reload used to start when the message arrived, about one
  interpolation delay (~0.1 s) ahead of where his body was drawn. It now starts at the moment of his own pose, so the reload, the
  body and the hit boxes all line up.
- **Draws, shots, knife swings, throws and defuses.** These clips move the head and arms too: a draw up to 5 HU at the head, a
  shot's kick up to 5.7 HU, a throw 4.6 HU, and the whole defuser's body. The capsules now follow each of them, at the same moment
  as the drawn body, so the head stays a head shot to its edge while someone pulls out a gun after a kill, fires, swings, throws or
  defuses. A draw after a throw now plays from the moment the next item comes out (before, it waited for the throw clip).
- **Walking up stairs.** Another player climbing stairs was drawn half crouched, his head about 6.5 HU low (his hit boxes went
  down with it). The game sent the camera's height, which eases over each step. It now sends the player's real eye height, so a
  player on stairs stands upright, as in CS2. If you spectate him, your view still eases over the steps as your own view does.
- **A bot planting the bomb** now holds the bomb in his hands while he plants. Before, he kept his pistol out and the bomb stayed
  on his back.
- **An old clip no longer plays on.** A body that was not animated for a while (hidden in smoke, or the page stalled) used to play
  the rest of an old draw when it came back, for up to a second while its hit boxes were already back in the normal hold.

### What it does not change

- The capsules themselves are CS2's (same shapes, sizes and hit groups). The CT agent (SAS) wears a helmet and mask that stand
  outside CS2's head capsule, as in CS2, so the very top and back of his helmet are not a head shot. The T agent's head is
  covered almost completely.
- At the sides and bottom of the head, CS2's neck capsule overlaps the head's and is reached first. A shot there is a neck hit,
  as in CS2.
- A kneeling planter seen from behind shows a little of his head above his back. CS2's chest and arm capsules are wider than
  the drawn back there, so most of those pixels are a chest hit, as in CS2. From the front and the sides the planter's head is a
  head shot.
- Still not followed: the jump's take-off, the landing dip and the hit flinch. A fast-moving hand can be up to 7 HU off for a
  moment (the first 0.1 s of a draw, the swing of a throw), because the clips are sampled 20 times a second.
- The Dual Berettas are still drawn as one pistol on other players. The hit boxes use the pistol hold, which matches the body you see.

### Before and after

Measured by shooting a grid of rays (0.5 HU apart, 4 views) through the drawn agent's silhouette in 177 poses, both agents,
and counting how many of the drawn head's pixels are a head shot:

| Pose | 1.9.3 | 1.9.4 |
|---|---|---|
| Standing, walking, running, aiming up / down, ladder | 91.7 % | 91.7 % (unchanged) |
| Reloading (standing) | 62.6 % (worst 38 %) | 91.5 % |
| Reloading (crouched) | 82.1 % | 91.6 % |
| Planting | 20.8 % (0 % once kneeling) | 98.9 % |
| Ducking | 55.1 % (0 % in the frames right after) | 91.5 % |
| Standing up | 56.6 % (0 % in the first frames) | 91.4 % |
| All poses | 80.7 % | 91.2 % |

Drawn body pixels missed by the capsules dropped from 9.6 % to 7.0 %, and capsule hits outside the body from 11.6 % to 9.5 %.
Capsule positions against the drawn agent, every gun's reload clip on both sides: head within 0.1 HU, worst capsule 1.8 HU
(1.9.3: median 9 HU, worst 40 HU). Planting: 0.2 HU (1.9.3: 32 HU). Ducking: 1.3 HU (1.9.3: a 16 HU jump).

In a real match (the desktop app, Nuke on Low, 9 bots, 260 moments of live bots compared with their drawn bodies):

| Live bots | Drawn head pixels that miss |
|---|---|
| T agent, any moment (walking, still, draws, shots, planting) | 0–1.6 % |
| CT agent (SAS), any moment | 7.4–8.7 %: the top and back of his helmet, the same whether he stands, walks, fires or defuses |
| Draws (T) | 0.1–1.1 % (first try of 1.9.4: 7.4 % for an SSG 08 draw) |
| All moments | 3.2 % |
| Planter, kneeling | 1.1 % |

Of the drawn head's pixels, 89.6 % from the front, 81.1 % from the side and 66.7 % from behind are a head shot (the rest
reach the neck or the chest first, as in CS2). A kneeling planter: 80.8 % from the front, 73.5 % from the side, 39.0 % from
behind, where his back hides most of the bowed head. The game held 60 fps while this ran (frame time median 16.6 ms, 95 %
under 17.5 ms).

Over LAN (two browsers on Mirage, Darja watching Bob from 12 units away), the head capsule Darja's hit test uses for Bob
compared with his drawn head, frame by frame:

| Bob is | 1.9.3 | 1.9.4 |
|---|---|---|
| Standing | 0 HU | 0 HU |
| Reloading | median 4.0 HU, worst 6.0 HU | median 0 HU, worst 0.07 HU |
| Reloading crouched | median 2.3 HU, worst 3.8 HU | median 0 HU, worst 0.04 HU |
| Ducking and standing up | 95 % within 14.9 HU, worst 18.3 HU | 95 % within 0.7 HU, worst 0.7 HU |

Darja's shots at the upper edge of Bob's drawn head while he reloaded: the host's verdict matched what her own screen
predicted every time: two head shots, and one neck hit on the side of the head, where CS2's neck capsule overlaps the head's.
In earlier runs on a heavily loaded machine, a few single frames read right at the start or end of a reload were off by
1–4 HU. Most likely the test read them between two of the page's frames; this was not proven.

### For the host

Nothing changes on the wire. The host reads the reload from the reload numbers already in every pose, the crouch from the eye
height already in every pose, and the plant from the round. The hit box file gets the reload and plant clips added (`acts`).
1.9.3 reads the new file and ignores the addition, so one file serves both versions. The import re-poses them from the CS2
hit box set already read: `node tools/import-cs2-sleeves.mjs --hitboxes-only --rebake`.
