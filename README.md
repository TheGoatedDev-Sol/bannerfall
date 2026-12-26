# Bannerfall

[![CI](https://github.com/TheGoatedDev-Sol/bannerfall/actions/workflows/ci.yml/badge.svg)](https://github.com/TheGoatedDev-Sol/bannerfall/actions/workflows/ci.yml)

A third-person fantasy RPG that runs in a desktop browser. Bannerfall is written in plain JavaScript on Three.js and WebGL 2, with no build step. Terrain, characters, creatures, buildings, textures, icons, spell effects and sound are all generated in code, so the game ships without any model, texture or audio files.

![Fort Slag, the stronghold in Cinderwaste](docs/screenshots/fort-slag.jpg)

|                                                                     |                                                          |
| ------------------------------------------------------------------- | -------------------------------------------------------- |
| ![Character creator](docs/screenshots/character-creator.jpg)        | ![Fighting in Amberfell](docs/screenshots/amberfell.jpg) |
| ![Muckle Warren, a goblin camp](docs/screenshots/muckle-warren.jpg) | ![Quiet Landing](docs/screenshots/quiet-landing.jpg)     |

## Features

- **Six races and six classes**, in any combination. Each class has eight abilities and three specialisations.
- **Levels 1 to 20** across six levelling zones and one open PvP zone, each with its own terrain, palette, plants and wildlife.
- **229 quests**, 83 NPCs and 93 creature types, both passive and aggressive.
- **Five raidable enemy holds** in the levelling zones and one in the PvP zone, each with guards, a leader and a refilling strongbox.
- **Gear and wardrobe:** armour that changes shape with level, item stats, and appearance swapping.
- **Character creator** with a live 3D preview of armour at every level.
- **MMO-style controls:** mouse steering, strafing, autorun, tab targeting and an action bar.

There is no faction split. Every race shares the same towns, and players fight each other only in the PvP zone or by choice.

## Getting started

You need [Node.js](https://nodejs.org/) 20 or later and a current desktop version of Chrome, Edge or Firefox with hardware acceleration on.

```sh
git clone https://github.com/TheGoatedDev-Sol/bannerfall.git
cd bannerfall
npm start
```

Open <http://localhost:8787>. Set the `PORT` environment variable to use another port.

`npm start` has no dependencies to install. The page loads Three.js 0.160.0 from jsDelivr and two typefaces from Google Fonts, so the first load needs an internet connection. The project is a static site and can be served by any web host.

## Controls

| Input                    | Action                                              |
| ------------------------ | --------------------------------------------------- |
| `W` `S`                  | Run forward, back up                                |
| `A` `D`                  | Turn, or strafe while steering                      |
| `Q` `E`                  | Strafe                                              |
| Right mouse drag         | Steer                                               |
| Left mouse drag          | Look around                                         |
| Both mouse buttons       | Run forward                                         |
| Mouse wheel              | Zoom, all the way in for first person               |
| `Num Lock`, middle click | Autorun                                             |
| `Space`                  | Jump                                                |
| `Tab`                    | Target the nearest enemy                            |
| `1` to `0`, `-`, `=`     | Action bar                                          |
| `F`                      | Talk, loot or use                                   |
| `R`                      | Mount (level 20)                                    |
| `C` `B` `L` `M`          | Character, bags, quest log, map                     |
| `P` `N` `G` `K`          | Spellbook, specialisation, wardrobe, hunting ledger |

The full list is in the game under **Menu > Controls**.

## Saves and multiplayer

- **Saves** are kept in the browser's `localStorage`. Clearing site data deletes them.
- **Multiplayer** works between tabs of the same browser through `BroadcastChannel`, which is enough to develop and test player interaction. Playing across machines needs a host that supplies a shared room. The transport lives in one file, [`js/net.js`](js/net.js), which already supports the room and database services offered to pages hosted as Claude artifacts. This repository does not include a game server.
- Messages from other players are validated and rate-limited, but combat is resolved on each client. A public deployment would need an authoritative server to prevent cheating.

## Development

```sh
npm install          # Prettier and ESLint, for development only
npm run check        # formatting, linting and content tests
npm run format       # format the code
```

| Path                | Contents                                                                  |
| ------------------- | ------------------------------------------------------------------------- |
| `index.html`        | Page shell and import map                                                 |
| `css/`              | Interface styles                                                          |
| `js/`               | Game source as native ES modules                                          |
| `scripts/serve.mjs` | Local static server                                                       |
| `tests/`            | Content tests for Node, and in-browser gameplay tests                     |
| `docs/`             | [Architecture](docs/ARCHITECTURE.md) and [game guide](docs/GAME_GUIDE.md) |

See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow and [tests/README.md](tests/README.md) for how to run the gameplay tests.

## Licence

Copyright © 2026 TheGoatedDev-Sol. All rights reserved. The source is public to read, but no licence to reuse or redistribute it is granted.

Third-party components keep their own licences: [Three.js](https://github.com/mrdoob/three.js/blob/dev/LICENSE) (MIT), and the [Alegreya Sans](https://fonts.google.com/specimen/Alegreya+Sans) and [Almendra](https://fonts.google.com/specimen/Almendra) typefaces (SIL Open Font License 1.1).
