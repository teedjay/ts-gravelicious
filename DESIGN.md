# Gravelicious: design brief

Status: draft. **(Proposed)** marks ideas that the user has not decided yet.
Numbers are starting points for playtesting.

## Pitch

Race a gravel bike from a bare Norwegian mountaintop down into deep forest, as
fast as you can. Pick your routes, hold your line and keep the flow. Pure joyful
arcade speed, never a simulator.

## Pillars

1. **It feels fast.** Exaggeration beats realism.
2. **Flow.** A good line is rewarded; mistakes cost seconds, not the run.
3. **Choices.** Wide and safe, or narrow and fast. There is no wrong way down.

## Controls

Desktop keyboard. No gears.

| Key   | Action                                        |
| ----- | --------------------------------------------- |
| W     | Pedal                                         |
| -     | No W: stop pedaling and roll                  |
| A/D   | Steer left/right                              |
| S     | Brake the back wheel; with steering, it skids |
| Space | Controlled jump, over small rocks and roots   |
| M     | Mute or unmute the music                      |
| R     | Restart, same seed **(Proposed)**             |

Cheats, for testing: **C** in a ride jumps to 250 m before the finish, and
**F1**, **F2** in the menu start that level directly.

## Speed, effort and energy (Proposed)

Slope and surface set the basic speed. Pedaling adds to it.

- **Heart rate** follows effort with a short delay: W raises it quickly, and
  rolling lowers it.
- **Energy** limits hard pedaling. It drains in the red zone, holds steady in
  green and refills when rolling.
- Zones: blue (rolling), green (sustainable), red (fastest, drains energy).
- With no energy, W gives only green-zone power. The rider never stops.
- **Flow** grows while riding the good line at speed and raises top speed a
  little. Hitting things or leaving the trail lowers it. It is shown through
  speed effects, not a meter.

The intended rhythm: sprint on flats and climbs, recover on descents.

## Mistakes (Proposed)

- Off the trail: slower and bumpy, steering back is easy.
- Small obstacles: lose speed and flow, or jump them.
- Trees and big rocks: a crash, then back on the trail within 1.5 seconds.
- Off the road too fast for too long (more than 0.5 m past the edge for 1.5 s at
  80 % of top speed): a crash. The bike wobbles, the jersey flashes red and a
  STAY ON TRACK! warning dances on screen first. The rider is thrown a few
  meters ahead and slides on along the ground, the bike slides after him and
  stops short, the dust thins out, and he curses, picks it up and rides on after
  about 3.5 seconds.

## Camera and speed feel

Behind and above the rider, like a racing game. The view widens with speed, the
camera leans into turns and lags slightly, and dust, speed lines, close scenery
and wind sound exaggerate the speed. Shake and flashes stay mild.

## Level

About two minutes and roughly 3 km, always from start to finish.

- **Gravel road:** wide, easy and forgiving, but longer.
- **Single track:** narrow, tricky and full of obstacles, but faster when ridden
  well.
- Mostly downhill. Flats only where speed can be held; climbs are short, at most
  about 5 seconds, and need active pedaling.

| Zone          | Scenery                                                   |
| ------------- | --------------------------------------------------------- |
| Bare mountain | Rock, heather, low bushes, wide views                     |
| Tree line     | Scattered birch and small spruce, streams                 |
| Dense forest  | Tall spruce and pine, moss, roots, shafts of light        |
| Valley floor  | Opening forest, a lake or farm, the finish **(Proposed)** |

### Generation rules

- The same seed gives the same level. Generation is pure code in `src/game`,
  with a seeded generator and no clock or `Math.random`.
- Routes form a graph in which every path leads forward to the finish: no cycles
  and no dead ends.
- There are always several routes: at least 4 forks per level **(Proposed)**.
- Each fork is visible early enough to choose at full speed.
- Limits on slope, curvature and climb length keep every route rideable fast.
- Tests check these rules over many seeds.

The first level has a fixed seed. Other seeds can be chosen later.

### Levels and themes

Every level follows the same rules, with its own valley and its own theme. After
a finish, Fire moves on to the next level; after the last, level 1 comes again
with a new seed. Start Game always begins at level 1.

| Level | Theme  | Looks and hazards                                                  |
| ----- | ------ | ------------------------------------------------------------------ |
| 1     | Summer | Keys 1-3 pick summer, Norwegian autumn or candy; water and mud     |
| 2     | Winter | Snow-laden trees, igloos, winter animals and clothes; snow and ice |
| 3     | Spring | Japanese spring: sakura, temples, torii; forks split both ways     |
| 4     | Autumn | Provence wine hills with a French crowd; water and leaf piles      |

In winter the tires grip less, and less still near top speed and with the
BlueCow: hard turns at speed drift wide, and the rear wheel throws a spray of
snow or ice for as long as the skid lasts, so ease off before sharp bends.
Packed single tracks grip better, so shortcuts stay quicker. Ice takes the place
of water: the bike slides and loses speed, and steering on it at speed spins the
bike a quick 360°. Loose snow takes the place of mud: it drags like mud and
spills the BlueCow, and splashes onto the screen like water. A little snow falls
on the single tracks. Animals have winter kinds: a reindeer for the moose, a
snowy owl, a polar bear, a mountain hare, and huskies for the dogs.

Level 3 is a Japanese spring in the forest. At every fork the gravel splits
three ways: one single track leaves on each side, and the gravel runs on in the
middle with only a gentle meander, so either shortcut is clearly faster. Cherry
trees, weeping cherries, pines, maples, cedars and bamboo line the valley, with
torii gates, stone lanterns, pagodas, temples, a red bridge over a pond and
families picnicking under the blossom. The dirt dust is cherry petals, petals
fall on the single tracks and float on the water. Hazards are water and mud.
Animals have spring kinds: a sika deer for the moose, a green pheasant for the
owl, a moon bear, Japanese macaques for the hares, and Shiba Inus for the dogs.
The sky is soft pink with a snow-capped volcano on the horizon. The Music menu
has a fifth song, Sakura Rush; the chosen song plays on every level.

Level 4 is a cartoon autumn in the wine hills of Provence, where a French
cycling crowd has come to watch: tricolore flags and bunting, berets and striped
shirts. The gravel is a white limestone road through ochre hills, vineyards in
rows, cypresses, umbrella pines, olives and maples in gold and rust, with
wineries, stone farmhouses, barrels, a red tractor, a Vespa, round bales, a
hilltop village with a bell tower and a pergola where fans taste wine. Forks
leave on one side with a varied rhythm, as in level 2. Leaf piles take the place
of mud: they drag and spill the BlueCow like mud, burst up in a cloud of leaves
that sticks to the screen for a moment, and rustle. Leaves fall on the single
tracks and are the dirt dust. Animals have French kinds: a red deer stag for the
moose, a Gallic rooster for the owl, a wild boar for the bear, brown hares, and
poodles for the dogs. The sky is golden with rolling hills and cypress spikes on
the horizon; church bells ring at the finish. Its song is Autumn Bliss.

## Look

Cel-shaded: flat color bands, dark outlines, simple chunky shapes, strong
silhouettes. The palette shifts with the zones. The trail must always stand out
from its surroundings.

## Sound (Proposed)

Tire, wind and freewheel sounds follow speed and surface. The music grows with
speed and flow.

## HUD

The clock on top, with a speed bar under it: green to 60 km/h, yellow to 80, red
to 100, and with the BlueCow it bursts out of its frame. A progress line at the
bottom shows a small rider moving toward the finish flag. Heart-rate zone,
energy and a best time per seed **(Proposed)**.

## Out of scope for now

Gears, realistic physics, opponents, multiplayer, other biomes, menus beyond
start and finish. Phones and joypads come later (see Milestones).

## Milestones

1. **Graybox ride.** One generated gravel road, bike, controls and camera. Done
   when steering, jumping and rolling are fun with plain shapes.
2. **Routes.** Seeded graph, forks, single track, obstacles, start, finish and
   timer. Done when choosing a route matters.
3. **Effort.** Heart rate, energy and flow. Keep only what adds fun.
4. **Look.** Compare cel-shaded studies, pick one and apply it.
5. **Slice.** Full scenery, sound, music and HUD for the two-minute run.

### Later

- **Touch controls** for phones and tablets: on-screen areas or buttons to
  pedal, brake, steer and jump, and a layout that fits portrait and landscape.
- **Joypads**, analogue and digital, through the browser's Gamepad API: an
  analogue stick or trigger gives partial steering and braking, a d-pad or
  buttons give full. Keyboard, touch and joypad all feed the same `Input`.

Target: 60 FPS, with the 64 KiB size target in `CLAUDE.md`.
