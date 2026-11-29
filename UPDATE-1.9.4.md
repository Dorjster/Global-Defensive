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

- **Agents that come back to life in pieces (the "hands backwards" bug).** When a player or bot died, his body became a
  ragdoll. When he came back (the next round, or a respawn), the ragdoll handed his bones back in the model's rest pose, not the
  pose they had. The animation only rewrites a bone when its clip value changes, and a still hold does not change, so those bones
  stayed in the rest pose: the right forearm and hand bent back up to 28 HU, the gun hung 42 HU away from the hand, and the whole
  body stood about 7 HU off its feet. It stayed like that until a reload, a shot or a weapon switch moved those bones again. The
  hit boxes were posed from the normal hold, so they no longer sat on the drawn head: up to 6.9 HU off on a head capsule 8.6 HU
  across, so only the middle of the head you saw was a head shot. Now the ragdoll gives back the pose the body had when it fell,
  and every bone of a respawned agent is exactly where a never-killed agent's is (0.00 HU, both sides, every gun tried).
  Round 4 also tried deaths while crouched, looking up, running, reloading, shooting and in the air, and coming back crouched,
  looking down or walking (144 cases, AK, G3SG1, Desert Eagle, HE grenade): 0.00 HU every time (1.9.3: up to 42 HU).
- **The moment a far player comes back.** Players far away or out of view are animated every other frame to save CPU. If the
  frame he came back fell on a skipped one, his body lay in its ragdoll at his spawn for one frame while his hit boxes already
  stood (seen 4 times in about 50 Deathmatch respawns). The frame a player dies or comes back is now always drawn.
- **Reloads.** CS2's reload clips move the head and arms a lot: up to 6.7 HU for the head (sniper, M4), while the head capsule's
  radius is only 4.3 HU (8.6 HU across). Now the head, neck, chest, arms and hands are hit where the reload clip draws them, at that
  moment of the clip. A crouched reload uses CS2's crouched reload clip. Walking while reloading works too: the legs keep walking.
- **Ducking and standing up.** The body now goes down and up with the player's eye, which takes 1/8 s. The capsules go with it.
  Before, the capsules jumped all at once at the crouch key while the drawn body was still easing (up to 16 HU off for about
  0.2–0.3 s every time someone crouch-peeked).
- **The planter.** The kneel over the bomb moves the head up to 19 HU from a normal crouch. The planter is now hit where he kneels.
- **The planter standing up (round 5).** In the last 0.15 s of the plant clip the planter stands up: the drawn body fades from
  the plant back into his normal hold. The hit boxes kept the full kneeling pose until the very end and then jumped to the hold,
  so for the last ~0.1 s the head capsule was 3 to 13.7 HU below the drawn head (its radius is 4.3 HU). A shot at the head of a
  planter who had just finished went over him or counted as a body hit, at the moment everyone shoots the planter. The hit boxes
  now fade out of the plant with the drawn body, into the hold he has at that moment (standing or still crouched, the gun he
  switched to). Measured in Node against the drawn CS2 agent, every frame of the plant's end at 60, 30 and 20 fps:

  | Planter's last 0.15 s | Before | After |
  |---|---|---|
  | Head capsule off the drawn head, body standing up at once | worst 13.6 HU (5 frames over the 4.3 HU radius) | worst 2.6 HU (none over) |
  | The same, switching to a Galil as he stands | worst 13.8 HU, any capsule 21.9 HU | worst 2.8 HU, any capsule 4.4 HU |
  | Head capsule, body rising with his eye (CS2's duck ends) | worst 2.9 HU | worst 1.0 HU |

  The remaining 1–3 HU is the drawn bones turning while the capsules move in straight lines between the two poses.
  The stand-up itself takes 0.15 s on screen, about as long as CS2's own 1/8 s stand-up from a crouch: at 60 fps the hips rise at
  most 2.4 HU a frame (a bot) or 4.4 HU (a player whose eye stands at once). A bigger jump in one frame only shows when frames
  are far apart (at 10 fps the whole stand-up is one or two frames).
- **Coming back with the last life's arms (round 5).** A player killed while firing came back next round still playing his last
  shot's clip: a CT who died shooting the USP-S stood up with both arms straight out in front of him over the FAMAS he spawned
  with (seen in 7 of 16 respawns on Ancient). The body is not animated while it lies dead, so that clip waited there and came back
  with him. Round 5 dropped anything the last life was playing (a shot, a swing, a reload, a throw, a draw) when he came back,
  but only if his body had been drawn dead at least once; round 6 fixed the rest (below). In 36 test respawns (killed mid-shot or mid-swing with the USP-S, FAMAS, AK, Glock, AWP or knife, back with the same or
  another gun, drawing it or not, both sides) the first frame back is exactly a fresh agent's pose (0.00 HU). Before: 20 of the 36
  still played the old shot clip, with bones up to 30.9 HU from where they belong.
  Over LAN (two muted browsers, Mirage, Practice): Bob killed 3 times as the host draws him, and the host killed 2 times while
  firing as the guest draws her: in every frame of the first 0.6 s back the gun is shown and no old shot clip plays.
- **Coming back as the new life (round 6).** You see other players about 0.1 s in the past, so their movement is smooth. But
  "he is alive again" came from the host straight away. For that 0.1 s a bot that came back stood with his arms out and
  **no gun in his hands**, because a dead bot's pose names no gun. This happened after every respawn: 13 of 13 on Nuke and
  19 of 19 on Mirage, for up to 4–6 frames each. In the same window a player could come back still **playing his last life's
  reload** (12 % of Deathmatch respawns) or shot clip. Sometimes a **corpse frame** showed at the moment he came back.
  Now the host marks the poses of a player who is down. Your screen keeps the body down until it draws the first pose of his
  new life, and then he stands up at once, in that place, with that life's gun. Nothing from the last life plays on.
  This works even if you never saw him dead (killed inside a smoke and hidden until the next round). The host also refuses a hit
  aimed at the moment the shooter still saw him lying there. Live check in the desktop app (9 bots, every frame drawn):

  | After a respawn | Round 5 | Round 6 |
  |---|---|---|
  | Respawns with frames of a standing bot holding no gun | Nuke Low 13 of 13, Mirage Medium 19 of 19 | Nuke Low 0 of 13, Mirage Medium 0 of 16, Deathmatch (Yard, Medium) 0 of 115 |
  | First frame back: the last life's reload or shot clip | Deathmatch 14 of 116 | 0 of 144 (Nuke 13, Mirage 16, Deathmatch 115) |
  | First frame back drawn as a lying body (a corpse frame) | Deathmatch 16 of 116 | 0 of 144 |
  | First frame back: head capsule off the drawn head | up to 3.96 HU (Deathmatch: corpse frames 62–134 HU) | at most 0.03 HU in all 144 |

  In Deathmatch, 5 of the 115 bots fired within 0.4 s of coming back (from 0.13 s on). Those are new shots of the new life,
  started after he stood up, not the last life's clip.

- **A bot standing up after planting (round 6).** CS2 makes a planter duck. When the plant ended, a bot stood up by an easing
  of its own on each screen (about 0.3 s), while its hit boxes stood up at once. So the head capsule ended up as much as 11.5 HU
  away from the drawn head for 4–5 frames. A bot's pose now carries its eye height, as a player's does. The bot goes down and
  comes back up at CS2's duck speed (1/8 s), and its hit boxes use the same number. Live, every drawn frame of a plant's end
  (Nuke Low and Mirage Medium): head capsule at most 2.85 HU off on Mirage (round 5: 8.63 HU). On Nuke the only frame over 3 HU
  (6.7 HU) was a bot 2 800 HU away, where agents are animated every other frame to save CPU; it lasted one frame, as he
  switched from the plant to his draw.
- **No shot over a defuse (round 6).** A CT who fired his AWP as he let go of E, then crouched and began a new defuse, was drawn
  on the host's screen doing the AWP's shot clip in the middle of his crouched defuse. That broke a LAN test that 1.9.3 passed.
  A draw, shot or throw that began before the defuse now gives way to the defuse, both in the drawn body and in the hit boxes.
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
- Still not followed: the hit flinch (the jump's take-off and landing are followed from round 8). A fast-moving hand can be up to 7 HU off for a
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

After a death and a respawn (round 3: the same ray grid, 5 agents: CT and T with the AK, CT with the USP-S, T with the
MAG-7 and the Desert Eagle — standing still, 4 views, the drawn body after the ragdoll let go against the host's capsules):

| After a respawn | Before round 3 | Round 3 |
|---|---|---|
| Drawn head pixels that are a head shot | 38.0 % (worst view 0 %) | 92.5 % (the same as never killed) |
| Drawn body pixels the capsules miss | 34.2 % | 5.1 % |
| Capsule hits outside the drawn body | 30.2 % | 9.4 % |
| Head capsule off the drawn head | 6.9 HU | 0.00 HU |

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

(Correction, round 3: an earlier version of this note said 89.6 % of the drawn head's pixels were a head shot from the front
and 66.7 % from behind. The live test's columns were front, side, back, so it was the other way round: 66.7 % from the front,
81.1 % from the side, 89.6 % from behind. And that live test counted as "head" every surface above the neck bone near the head,
which takes in the top of the shoulders and the vest's collar in the bladed stance; those are chest hits in CS2 too. The silhouette
test above, which tells head from shoulder by the bones the mesh is skinned to, is the one to read.) The game held 60 fps while
this ran (frame time median 16.6 ms, 95 % under 17.5 ms).

Over LAN (two browsers on Mirage, Darja watching Bob from 12 units away), the head capsule Darja's hit test uses for Bob
compared with his drawn head, frame by frame:

| Bob is | 1.9.3 | 1.9.4 |
|---|---|---|
| Standing | 0 HU | 0 HU |
| Reloading (AK) | median 4.0 HU, worst 6.0 HU | median 0 HU, worst 0.07 HU |
| Reloading crouched | median 2.3 HU, worst 3.8 HU | median 0 HU, worst 0.04 HU |
| Ducking and standing up | 95 % within 14.9 HU, worst 18.3 HU | 95 % within 0.7 HU, worst 0.7 HU |

Darja's shots at the upper edge of Bob's drawn head while he reloaded: the host's verdict matched what her own screen
predicted every time. (Round 3: two of those three shots were aimed below the head's centre, not at its upper edge, so one
was a neck hit. The test now aims all three at the upper edge and asks for three head shots.)
In earlier runs on a heavily loaded machine, a few single frames read right at the start or end of a reload were off by
1–4 HU. Most likely the test read them between two of the page's frames; this was not proven.

(Correction, round 8: the "Reloading" row above was measured with the AK only. A later check found the MAG-7 and M4
reloads still going up to 4.1 HU off for 0.4–0.6 s in 4 of 6 runs, whenever the moment drawn stepped back after a short gap in
the pose stream. Round 8 fixes it; the numbers are in the table below.)

### Round 8: reloads over LAN, jumps, far bots, the host's eye check

- **Reloads over a shaky connection.** After a short gap in another player's poses, the moment his body is drawn could step
  back about 0.1 s. If that put it before the start of his reload, his hit boxes went back to the normal hold, but his drawn
  body kept playing the reload at full strength to its end. The head was then up to 4.1 HU from its hit box for about half a
  second, so the far edge of his head could not be hit. Now the drawn moment never steps back (the body waits a moment instead),
  and when a clip stops being asked for, the drawn body drops it at once, as the hit boxes do.
- **Jumping.** The hit boxes now follow CS2's jump clip at the take-off and the knee dip on landing, using the same weights as the
  drawn body. Before, they took the in-air pose at once when the player left the ground and the standing pose at once when he
  landed, while the drawn body eased between them. The head was 2.5 HU off at the take-off and 4.2 HU off on landing.
- **Far bots planting or switching.** A bot far away (or out of view) is animated every other frame to save time. During a plant,
  a defuse, the start of a draw (the bomb put away for the next gun), a shot's kick, a throw or the start of a reload, he is now
  animated every frame. Before, his drawn body was one frame behind his hit boxes at those moments, and the head was up to
  5–6.7 HU off at a plant's start and end.
- **The host's check on where a shot starts.** Round 2 let a shot start up to 3 units (about 19.5 HU) higher or lower than the
  shooter's eye, to cover the view easing over a step. That allowance applied to every shot, so a player could claim an eye up to
  about 45 HU from where he stood, for example to fire over cover while crouched. Now the host allows only what the shooter's own
  last step left: nothing for a player standing, crouching or walking on flat ground, the size of the step just after one, and
  gone 0.3 s later.

Measured in round 8:

| | Before round 8 | Round 8 |
|---|---|---|
| LAN, Mirage Medium: head hit box vs drawn head while reloading (MAG-7, M4, AK, Sawed-Off, G3SG1, host's and guest's view) | up to 4.1 HU (MAG-7), 3.4 HU (M4) | worst 0.08 HU |
| LAN: the same while jumping | up to 2.5 HU at the take-off | 0.08 HU (one G3SG1 frame 1.0 HU, one M4 frame 0.7 HU) |
| Node, the drawn CS2 agent vs its hit boxes through a whole jump (standing and running, both sides, 4 guns) | take-off 2.5 HU, landing 4.2 HU | head 0.08 HU, any hit box 0.96 HU |
| Node, the drawn moment stepping back before a reload's start (M4, MAG-7, AK) | 3.4 HU | 0.09 HU |
| Host's allowance on the shot's height | 3 units on every shot | 0 when not stepping; 2.3 units right after an 18 HU step, under 0.04 units 0.26 s later |

In the desktop app (9 bots, CS2 assets, every frame the main camera drew, 150 s per map), the head hit box against the drawn
head for bots planting, standing up from the plant and switching from the bomb to their gun:

| Live bots | Before round 8 | Round 8 |
|---|---|---|
| Nuke, Low: planting (worst frame) | 6.7 HU (a bot 2,800 HU away) | 1.4 HU |
| Nuke, Low: the plant's end | 6.7 HU | 0.6 HU |
| Mirage, Medium: planting | 5.3 HU (a bot 3,100 HU away) | 3.1 HU (one frame, 0.05 s into a plant begun on the run) |
| Mirage, Medium: the plant's end | 4.8 HU | 0.6 HU |
| Frames with any hit box more than 5 HU off (both maps) | 1–3 per run | 0 |

Still open: a bot more than about 2,000 HU away who is firing can have his head hit box up to 3.3 HU from his drawn head for a
few frames (before round 8: up to 5.9 HU). At that range 3 HU is about one pixel on a 1080p screen. Bots nearer than that: 0.

Medium fps (Dust 2, 1470×956 at 2×, 30 s, no fps cap, mains power, three pairs run one after the other, round 8 against
1.9.3's last commit): 101.1 / 51.5 / 56.4 fps against 55.9 / 54.8 / 55.7, with other work loading the machine (load average 3 to
10). The first round 8 run ran on the quietest machine; in the second the round 8 run was slower (load 5.4, the other 10.2); the
third was even. This does not show a slowdown from round 8, but the numbers are too noisy to settle it: Medium fps should be
measured again on a quiet machine before release.

### For the host

Round 6 changes the wire a little, so the LAN version goes up to gd1-5 (a 1.9.3 page is told to update before it joins). The host
now marks the poses of a player who is down (`dn`), and a bot's pose carries its eye height (`ey`), as a player's already does.
The host reads the reload from the reload numbers already in every pose, the crouch from the eye
height already in every pose, and the plant from the round. The hit box file gets the reload and plant clips added (`acts`).
1.9.3 reads the new file and ignores the addition, so one file serves both versions. The import re-poses them from the CS2
hit box set already read: `node tools/import-cs2-sleeves.mjs --hitboxes-only --rebake`.
Round 8 adds CS2's jump clip and the landing's knee dip to the same file (another addition 1.9.3 reads past; the same command
makes it). Round 8 does not change the wire.
