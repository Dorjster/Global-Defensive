# Global Defensive 1.9.4

Created by **Darja**.

1.9.4 continues the CS2 parity work after 1.9.3.

## Agents: hit boxes that match the body you see

Other players are drawn as CS2's own agents, and the game hits them with CS2's own 19 hit capsules (head, neck, chest,
stomach, arms, hands, legs, feet — the shapes and sizes in the CS2 install). In 1.9.3 those capsules followed the legs as a
body walked, but not most of what the upper body does: a **reload**, a **duck**, a **plant**, a **defuse**, a **draw**, a
**shot's kick**, a **jump**, a **flinch** when hit. In those moments the drawn head moved and its capsule stayed behind, so
only the middle of the head counted. And an agent that came back from the dead could stand in pieces of its rest pose
("hands backwards"). That is the "hit boxes are lame, I have to shoot the centre of the head" report.

In 1.9.4 the capsules follow the drawn body in every one of those states, the same way on the shooter's screen and on the
host, and the broken poses are gone.

### What you see

**Poses**

- **Agents that came back in pieces ("hands backwards").** A dead body is a ragdoll. When its player came back, the ragdoll
  handed the bones back in the model's rest pose, and a bone whose animation value had not changed kept it: the right
  forearm and hand bent back up to 28 HU, the gun hung 42 HU from the hand, the whole body stood about 7 HU off its feet,
  until a reload, a shot or a switch moved those bones. Now the body gets back the pose it had, and every bone of a
  respawned agent is where a never-killed agent's is (0.00 HU in 144 test deaths: crouched, running, reloading, shooting,
  in the air; 1.9.3: up to 42 HU).
- **Bots that came back without a gun, or as a corpse for a frame, or still doing their last life's reload or shot.** You see
  other players about 0.1 s in the past, but "he is alive again" used to arrive at once. For that 0.1 s a bot stood with
  empty hands (every respawn), or played his last life's clip, or lay as a corpse at his spawn. Now your screen keeps the
  body down until it draws the first pose of his new life; then he stands at once, with that life's gun and nothing of the
  last life.
- **Half a crouch.** Part way down, the chest, head and gun snapped about 7 HU in one frame. They now move smoothly all the
  way. Walking up stairs, another player was drawn half crouched (his head 6.5 HU low); he now stands upright.
- **The look up and down** bends the drawn chest in the same frame as the hit boxes (it trailed them by up to 3 HU).
- **A bot planting** holds the bomb while he plants (he kept his pistol out).
- **A planter or defuser who had turned on the spot.** Standing still, the feet stay planted while the body turns with
  the look, up to 45°. If a player then planted or defused, his drawn body knelt still twisted over those feet while his
  hit boxes knelt straight: the head was 9 to 12 HU from its hit box for the whole plant, 3.5 HU for the whole defuse. The
  plant and defuse clips now take the legs with them, and the two match (0.0 HU).
- **Letting go of a plant or defuse.** The kneeling body used to stand in one frame (in earlier 1.9.4 builds; 1.9.3 let the
  clip run on). It now fades out over 0.15 s from where it stopped, and the hit boxes fade with it.

**Hit boxes**

- **Reloads.** CS2's reload clips move the head up to 6.7 HU (sniper, M4); the head capsule's radius is 4.3 HU. The head,
  neck, chest, arms and hands are now hit where the clip draws them at that moment — standing, crouched, or walking.
- **Ducking and standing up.** The capsules go down and up with the player's eye (1/8 s), as the drawn body does. They used
  to jump all at once at the crouch key (up to 16 HU off for 0.2–0.3 s in every crouch-peek).
- **The planter and the defuser** are hit where they kneel (the plant moves the head 19–32 HU from a normal crouch),
  through the clip's fade-in, its end as the planter stands up, and a plant begun on the run.
- **Draws, shots' kicks, knife swings, throws** (4.6–5.7 HU at the head) and **jumps** (2.5 HU at the take-off, 4.2 HU on
  landing) are followed, at the same moment as the drawn body.
- **The hit flinch.** A player who is hit flinches: a head shot snaps his head back, a body shot jolts his chest. The hit
  boxes did not move with it (in 1.9.3 too). After a head shot that did not kill (a helmet, a pistol, an SMG), the drawn
  head stood 3 to 7 HU from its hit box for about 0.15 s — exactly when the second bullet is on its way. The capsules now
  take the same turns as the drawn bones, on your screen and on the host.
- **Far and unseen players.** To save CPU, a body far away or out of view is animated every other frame (on Low: beyond
  15 m). Its place and facing still move every frame. The hit boxes now pose the limbs as they were last drawn — that
  moment's clips, look, gun, crouch and facing — placed where the body is now. Before, a far bot running or turning had
  his head hit box up to 4 HU from his drawn head on every other frame; through a scope that is half a head.
- **The host agrees with your screen.** A hit names the moment you saw the target's place, the moment its limbs were last
  drawn, and the moment its flinch was drawn. The host poses the same body from its own records and judges the shot
  there. It trusts none of the shooter's numbers: it only picks moments out of its own history.
- **The host's check on where a shot starts** allows only what the view really eases over: a stair just climbed or a
  duck in the air. An earlier 1.9.4 build let every shot start up to 19.5 HU higher or lower than the shooter's eye;
  that is gone, and so is the 9.5 HU a jump's take-off still got.

### What it does not change

- The capsules are CS2's (same shapes, sizes, hit groups). The CT agent (SAS) wears a helmet and mask that stand outside
  CS2's head capsule, so the very top and back of his helmet are not a head shot, as in CS2.
- At the sides and bottom of the head CS2's neck capsule overlaps the head's and is reached first: a neck hit, as in CS2.
- A fast-moving hand can be up to 7 HU off for a moment (the first 0.1 s of a draw, the swing of a throw): the clips are
  sampled 20 times a second.
- The first 0.08 s of a plant (the clip fading in): the head capsule can be up to 1.4 HU from the drawn head (2.0 HU
  if the planter had just turned on the spot), for 2 to 5 frames. It was up to 2.4 HU (2.7 after a turn) before the
  last fix: the capsules now swing each part round the part it hangs on, as the drawn bones do, and bring the chest and
  head in as late as the drawn body does. A defuse's fade-in: within 0.8 HU. The 0.15 s of a plant or defuse let go of:
  within 2.2 HU.
- A shot fired with your eye inside another player's hit capsule (standing in the same spot) does not hit that capsule.
  This is as in 1.9.3 and is not changed here.
- The Dual Berettas are still drawn as one pistol on other players; the hit boxes use that hold.
- Smoke, wall and map behaviour are untouched.

### Before and after

**The whole silhouette.** A grid of rays (0.5 HU apart, 4 views) through the drawn agent in 177 poses, both agents: how many
of the drawn head's pixels are a head shot.

| Pose | 1.9.3 | 1.9.4 |
|---|---|---|
| Standing, walking, running, aiming up / down, ladder | 91.7 % | 91.7 % (unchanged) |
| Reloading (standing) | 62.6 % (worst 38 %) | 91.5 % |
| Reloading (crouched) | 82.1 % | 91.6 % |
| Planting | 20.8 % (0 % once kneeling) | 98.9 % |
| Ducking | 55.1 % (0 % in the frames right after) | 91.5 % |
| Standing up | 56.6 % (0 % in the first frames) | 91.4 % |
| After a respawn ("hands backwards") | 38.0 % (worst view 0 %) | 92.5 % |
| All poses | 80.7 % | 91.2 % |

(The missing 8 % is the SAS helmet outside CS2's head capsule and the neck capsule's overlap, both as in CS2. Drawn body
pixels the capsules miss: 9.6 % → 7.0 %; capsule hits outside the drawn body: 11.6 % → 9.5 %.)

**The head capsule against the drawn head** (Node, the CS2 agent as the game draws it, HU; the head capsule's radius is
4.3 HU, so over about 3 HU the far edge of the drawn head is lost):

| State | 1.9.3 | 1.9.4 |
|---|---|---|
| Every gun's reload, standing and crouched | median 9, worst 40 (any capsule) | head 0.1, any capsule 1.8 |
| Planting | 32 | 0.2 |
| Ducking | a 16 HU jump | 1.3 |
| The planter standing up (last 0.15 s) | 13.6 | 2.6 |
| A jump: take-off / landing | 2.5 / 4.2 | 0.08 |
| Flinching after a hit (160 bodies, 1–2 hits) | median 1.5, worst 5.1, 33 of 160 over 3 | median 0.04, worst 0.28 |
| A far body turned 0.5–1.1 rad since it was animated | worst 3.2 | worst 0.04 |
| Planting / defusing after turning on the spot | 9–12 / 3.5, the whole clip | 0.0 (2.0 / 0.8 in the 0.08 s fade-in) |
| A plant begun on the run, first 0.25 s (900 frames) | worst 3.3 | worst 1.3 |
| A plant begun standing, bomb or gun in hand (6 holds, every frame of the fade-in at 60 and 240 fps) | the crouched hold's capsules: 19–32 | worst 1.4 (2.4 in earlier 1.9.4 builds) |
| A plant / defuse let go of (6 cases) | the body stood in one frame | worst 2.2 through a 0.15 s fade; the head moves at most 2.1 a frame |

**In the desktop app** (dev build, CS2 assets, 9 bots, 150 s a map, every frame the main camera drew; the head capsule the
shot uses against the drawn head):

| | 1.9.3's code (the commit before this work) | 1.9.4 |
|---|---|---|
| Nuke, Low: frames with the head hit box more than 3 HU from the drawn head | 312 of 66,651 (worst 36.1 HU) | 0 of 50,118 (worst 1.2 HU) |
| Mirage, Medium: the same | 480 of 56,271 (worst 36.2 HU) | 0 of 45,654 (worst 0.93 HU) |
| A bot planting (460 and 276 frames in 1.9.4) | 32.1 HU off on every frame | median 0.01 HU, 99 % within 0.56 HU, worst 1.2 HU (one frame of a plant's fade-in; 2.25 HU before the last fix) |
| Bots more than 2,000 HU away, frames over 3 HU | counted in the rows above | 0 of 42,177 and 0 of 39,755 |
| Frames a far body was not animated on (every other frame), worst | — | 0.56 and 0.13 HU |
| Frames where a shot 0.8 of the radius off the centre of the drawn head misses the whole body | 689 of 68,628 (Nuke) | 1 of 50,238 and 2 of 46,095 (see below) |
| Bots flinching from a hit, worst (344 and 345 frames) | the capsules did not flinch | 0.09 and 0.27 HU |
| First frame after a respawn | Mirage: 5 of 21 drawn lying, the head up to 302 HU off | 0 of 12 and 0 of 13 lying, head 0.01 HU, no hidden gun |

The three frames in the last row: one is a planter 0.055 s into the plant's fade-in (head capsule 1.2 HU off; the
1.9.4 build before the last fix had 2 and 8 such frames in a run of each map). The other two are a bot that came back
at the spot the camera stood on (63 HU from its feet): the eye was inside its head capsule, and a ray that starts inside
a capsule does not hit it. Its capsule was 0.01 HU from the drawn head; this is not a pose error and is the same in 1.9.3.

The same frames posed the way the last 1.9.4 build before the final round did (limbs at the drawn moment, but no flinch,
the newest facing and item): 11 frames over 3 HU on Nuke (worst 3.56 HU) and 6 on Mirage (worst 5.04 HU). Those were the
"far bots" frames left open in round 8; they were not a distance problem but the flinch and a turn between two animated
frames, and they are 0 now at every distance.

Close-up head grid in the same runs (29×29 rays over the drawn head, 22 and 20 samples): 96.0 % and 96.7 % of the drawn
head's pixels are a head shot, the rest a neck hit, 0.0 % miss; drawn body pixels missed 0.0 %. (On 1.9.3's code the grid
read 95.5 % and 96.4 % in these runs, when no planter came into the sample, and 84.8 % with 0.8 % missed in an earlier
run that caught planters.)

**Over LAN** (two muted browsers, Mirage, Darja hosting and watching Bob from 12 units):

| Bob is | 1.9.3 | 1.9.4 (two runs) |
|---|---|---|
| Standing | 0 HU | 0 HU |
| Reloading (AK), every drawn frame of the clip | median 4.0 HU, worst 6.0 HU | median 0 HU, worst 0.08 HU (123–128 frames) |
| Reloading crouched | median 2.3 HU, worst 3.8 HU | median 0 HU, worst 0.05 HU (149 frames) |
| Ducking and standing up | 95 % within 14.9 HU, worst 18.3 HU | 95 % within 0.7 HU, worst 0.7 HU |
| Flinching from a hit, every drawn frame (36–37 frames) | 1.7 HU (the same frames with capsules that do not flinch) | 0.04 HU |
| Letting go of a defuse (Dust 2) | the body stood in one frame (earlier 1.9.4 builds) | fades over 9 frames; the drawn head moves at most 0.17 HU a frame, its capsule stays within 0.3 HU |

Darja's shots at the upper edge of Bob's drawn head while he reloaded: 3 of 3 head shots, and the host's verdict was the
zone her own screen predicted every time, in both runs. After 5 kills a run, no frame of the first 0.6 s back showed the
last life's shot clip or a hidden gun.

The LAN suites at this commit: gd-agent-hitboxes-lan-e2e 10 of 10 checks (3 runs), gd-plant-defuse-lan-e2e 33 of 33
(6 runs), gd-agents3d-lan-e2e 9 of 9 (7 runs). Three things about these tests:

- gd-agents3d-lan-e2e used to fail about one run in three for a reason of its own: at one Mirage spawn it put Bob inside
  or behind a wall, where no bullet reaches him. It now puts him where the map's sight lines say Darja sees him, and reads
  his turn on every frame her page draws.
- Its shot at Bob's ankle is now decided by the first shot fired down an open line: a leg hit, or the check fails. Before,
  it made up to six tries and one leg hit among them passed. In the 7 runs the first shot was a leg hit every time.
- gd-plant-defuse-lan-e2e has a check where a tampered page does not tell the host it looked away from the bomb, and the
  host must end the defuse by itself. The test swallowed only the page's first let-go; the page's hold re-sync then sent a
  plain let-go one frame later, and that raced the page's new look to the host. When the let-go won, the defuse ended with
  no spark and the check failed (3 of 3 runs on one machine, and the same on 1.9.3's code). The test now swallows both, so
  only the host's own check can end the defuse. The game's code is unchanged here.

**The host's eye check** (how far above or below the shooter's pose a shot may start, beyond the fixed 26 HU tolerance):

| The shooter is | Earlier 1.9.4 build (round 2) | Round 8–9 | Now |
|---|---|---|---|
| Standing, ducking on the ground, running on the flat | 19.5 HU on every shot | 0 | 0 |
| Jumping (the take-off) | 19.5 HU | 9.5 HU | 0 |
| Walking off a ledge | 19.5 HU | 2.1 HU | 0 |
| Just up an 18 HU stair / ducking in the air | 19.5 HU | 18.8 / 18.9 HU | 18.8 / 17.6 HU, gone 0.3 s later |

**Cost.** The hit test allocates nothing per ray in any state (0.02 bytes a ray measured over 11 states, flinch
included; a 16-byte number a ray added on purpose is read as 16.00 and fails both allocation tests). One ray at a body
costs about 0.5 µs of CPU (all 19 capsules, bent by the look). Frame rate, like for like against the last commit before this work (gd-perf-stress,
1470×956 at 2×, 30 s, no fps cap, alternating runs):

| | 1.9.4 | 1.9.3's code |
|---|---|---|
| Mirage, Low: fps, 3 pairs | 110.1 / 110.5 / 101.4 | 110.0 / 104.9 / 105.1 |
| Mirage, Low: 95 % of frames within | 19.1–23.0 ms | 21.8–22.7 ms |
| Dust 2, Medium: fps, 6 pairs | 62.1 / 56.0 / 54.7 / 110.0 / 56.1 / 54.4 | 59.8 / 57.6 / 58.9 / 44.2 / 55.7 / 55.6 |
| Dust 2, Medium: 95 % of frames within | 26.2–29.2 ms (12.1 in pair 4) | 25.5–29.0 ms (33.4 in pair 4) |
| Other players' update on the main thread, a frame (Low / Medium) | 0.28–0.46 / 0.83–0.90 ms | 0.24–0.33 / 0.68–0.86 ms |

Other work was running on the machine (load average 2.3 to 15.9), and pair 4 shows how far that moves a run: 110 fps
against 44 in the same pair. On Low the two are level (107.3 against 106.7 fps on average). On Medium, leaving pair 4 out,
56.7 against 57.5 fps: 1.4 % apart, inside the spread between runs of the same code (54 to 62). So no drop can be read
from these runs, and a difference under about 2 % cannot be told on this machine. The other players' update costs about
0.1 ms a frame more on Medium (under 1 % of a 17 ms frame). A body out of view is animated every other frame, as in 1.9.3;
only a plant, a defuse, one of them let go of, or a throw in view is animated every frame.

Where that 0.1 ms goes (CPU time of one body's animation update in Node with CS2's agents, least of 9 passes, 1.9.3's
code → 1.9.4): standing 12.5 → 12.5 µs, running 16.7 → 16.7, reloading 22 → 22, crouched 24 → 14, firing 22.7 → 30.
A firing body costs about 7 µs more a frame. Each shot's kick is now drawn from that shot's own moment, so the hit boxes
can follow it; that blends the kick over the hold on more frames and keeps the left hand's reach for the gun running.
Nine bodies firing at once is about 0.07 ms a frame, and a browser profile of a 20 s fight shows the same (the agents'
animator 0.25 ms a frame against 0.18). Low shows less because it animates bodies past 15 m every other frame. Two small
costs were taken out in the last round: the host's clock was read twice per body each frame, and each body's record key
was built again every frame.

Three more Medium pairs were run in the last round with the order swapped (1.9.3's code first). The machine was busier
(load average 1.4 to 13.8; the same code ran from 53 to 103 fps), so they say nothing about frame rate: 93.8 / 52.9 / 56.1
fps against 102.6 / 68.9 / 54.3, the other players' update 0.51 / 1.00 / 0.95 ms against 0.36 / 0.66 / 0.88.

### For the host

The LAN version is gd1-5 (a 1.9.3 page is told to update before it joins). On the wire since 1.9.3: the host marks the poses
of a player who is down (`dn`); a bot's pose carries its eye height (`ey`); a hit can name the moment the target's limbs
were drawn (`as`) and the moment and newest hit record its flinch was drawn with (`fa`, `fi`); the round keeps a plant or
defuse that stopped short (`pc`, `dc`: who, when, how far in). All are optional additions.
The hit box file carries the reload, plant, defuse, draw, shot, throw and jump clips (`acts`, sampled from CS2's own
clips). 1.9.3 reads the same file and ignores the additions. The final round changes nothing in the file: the flinch
and the fades are computed from what it already holds. To rebuild it: `node tools/import-cs2-sleeves.mjs --hitboxes-only --rebake`.

### Tests

`npm test` covers this with tests/gd-hitboxes.mjs, gd-hitboxes-acts.mjs, gd-flinch-pose.mjs, gd-lag-comp.mjs,
gd-agent-anim.mjs, gd-agent-life.mjs, gd-ragdoll-respawn.mjs (each compares the capsules with the agent the game itself
draws when CS2's files are on the computer, and runs its file-free part on CI). Over LAN: tests/browser/
gd-agent-hitboxes-lan-e2e.mjs, gd-agents3d-lan-e2e.mjs, gd-plant-defuse-lan-e2e.mjs.
