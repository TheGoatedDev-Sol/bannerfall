# Architecture

Bannerfall is a static site: an HTML shell, one stylesheet and a set of native ES modules. There is no bundler, framework or transpiler. Three.js is the only runtime dependency, resolved through the import map in `index.html`.

## Modules

### Content and rules

| Module      | Responsibility                                                                           |
| ----------- | ---------------------------------------------------------------------------------------- |
| `data.js`   | Races, classes, zones, NPCs, creatures, quests, armour and experience curves             |
| `tales.js`  | Townsfolk quests, named beasts and discoveries                                           |
| `holds.js`  | Enemy holds: position, population, leaders, objects and quests                           |
| `core.js`   | Shared state `G`, saved characters, bags, and stats derived from level, gear and spec    |
| `items.js`  | Item creation, stats and prices                                                          |
| `logic.js`  | Quests, loot, shops, levelling and specialisations: everything that changes a character  |
| `combat.js` | Damage, healing, buffs, casting and ability behaviour                                    |
| `units.js`  | Everyone who is not the player: spawning, perception, pathfinding, pursuit and returning |

### World and characters

| Module         | Responsibility                                                               |
| -------------- | ---------------------------------------------------------------------------- |
| `terrain.js`   | Height field, zones, roads, water, sky, grass, collision and the painted map |
| `props.js`     | Trees, towns, landmarks, shrines and quest objects                           |
| `forts.js`     | The six hold layouts                                                         |
| `models.js`    | Humanoid rig, race sculpting, armour and animation                           |
| `creatures.js` | Animal anatomy, spirits and their animation                                  |
| `geo.js`       | Mesh builder that every model is made from                                   |
| `paint.js`     | Generated textures and the shared painted material                           |

### Presentation

| Module                 | Responsibility                                                     |
| ---------------------- | ------------------------------------------------------------------ |
| `main.js`              | Entry point, WebGL 2 check and loading screen                      |
| `game.js`              | Boot sequence, frame loop, input, movement, camera and interaction |
| `ui.js`                | HUD, windows, nameplates, map and character creator                |
| `stage.js`             | Second renderer for the character window and unit portraits        |
| `fx.js`, `spells.js`   | Particles, projectiles and the look of each ability                |
| `bloom.js`             | Glow pass, used on High and Ultra                                  |
| `icons.js`, `audio.js` | Generated icons, and synthesised sound and music                   |
| `net.js`               | Other players, through a pluggable transport                       |
| `util.js`              | Seeded random numbers, noise, easing and colour helpers            |

## Boot sequence

`main.js` checks for WebGL 2 and imports `game.js`. `boot()` then:

1. loads saved characters;
2. builds terrain, water, trees, towns, landmarks and holds, reporting progress to the loading screen;
3. creates the sky, grass and effects;
4. spawns creatures and NPCs, and places interactive objects;
5. starts the interface, input and networking;
6. compiles shaders, shows character select and starts the frame loop.

World generation uses seeded random numbers, so the layout is the same for every player and every session.

## Frame loop

`loop()` runs once per animation frame. It caps the elapsed time at 100 ms and advances the simulation in steps of at most 40 ms, so a slow frame cannot push a character through a wall. Sky, grass, effects, networking, interface and rendering then update once per frame.

`G.tick(steps, dt)` advances the simulation without rendering. The gameplay tests use it to play much faster than real time.

If the frame rate stays below 26 for about seven seconds, graphics quality drops one level. Players can turn this off in the settings.

## Rendering

- Models are built from primitives in `geo.js` with vertex attributes that describe colour and surface kind. A small set of shared materials in `paint.js` draws them, which keeps material changes low.
- Trees and grass use instanced meshes. Grass is placed around the player as they move.
- Quality levels adjust pixel ratio, shadow resolution, grass density, particle count and bloom.

## State and saves

`G` in `core.js` holds the live game state. It is exposed as `window.BF` for debugging and for the browser tests.

| `localStorage` key    | Contents                      |
| --------------------- | ----------------------------- |
| `bannerfall.v1`       | Saved characters              |
| `bannerfall.settings` | Graphics, sound and interface |

Every save passes through `fix()` on load. It fills in missing fields, clamps bad values and drops quests that no longer exist, so older saves keep working when content changes.

## Networking

`net.js` publishes the local player's state about eight times a second and turns remote state into units. It picks a transport at start-up:

1. **Hosted room**, when the page runs as a Claude artifact and `window.claude` is present. Saves are also copied to the player's private storage.
2. **`BroadcastChannel`** otherwise, which connects tabs of the same browser.

Remote data is treated as untrusted: numbers are clamped, text is filtered, ids are checked against the content tables and events are rate-limited per player. Each client still decides the outcome of hits on its own character. A public server deployment should add a third transport here and move combat to the server.

## Adding content

Most content is data, not code.

- **Quests:** add a row in `data.js` or `tales.js`. Goals are `kill`, `drop`, `use`, `talk` and similar.
- **Creatures:** add an entry to `MOBS` with a level range, a zone, a model and spawn groups.
- **Higher levels:** raise `MAX_LEVEL`, extend the experience table and add armour and weapon tiers.

Run `npm test` afterwards. It catches broken references, unreachable prerequisites and targets that do not suit a quest's level.
