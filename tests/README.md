# Tests

## Content tests

```sh
npm test
```

`content.test.mjs` runs in Node and checks the data tables: unique ids, valid references, quest prerequisites, creature levels and the experience curve. CI runs it on every push to `main` and every pull request.

## Browser tests

The scripts in `browser/` drive the real game through its own functions. They need WebGL, so they run from the browser console and are not part of CI.

1. Run `npm start` and open <http://localhost:8787>.
2. Wait for the character screen.
3. Open the developer console and run a snippet from the table.

They create characters in that browser's storage. Use a separate browser profile, or `http://127.0.0.1:8787`, to keep them away from your own saves. Reload the page between tests.

| Module             | What it checks                                                                | Run                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `features.js`      | Controls, mounts, travel, death, duels, shops, bags, wardrobe and saving      | `await (await import('/tests/browser/features.js')).run()`                                             |
| `reachability.js`  | Every object, creature and NPC can be reached on foot, with no terrain traps  | `(await import('/tests/browser/reachability.js')).reach()`                                             |
| `hold-quests.js`   | Every hold quest from offer to reward                                         | `await (await import('/tests/browser/hold-quests.js')).quests()`                                       |
| `guard-pursuit.js` | Hold guards can reach the player from any side                                | `await (await import('/tests/browser/guard-pursuit.js')).chase(['vale', 'cinder'])`                    |
| `roads.js`         | Every road can be walked with player movement                                 | `await (await import('/tests/browser/roads.js')).roads()`                                              |
| `combat-sweep.js`  | Every creature can be fought and defeated                                     | `await (await import('/tests/browser/combat-sweep.js')).hunt('spiritcaller')`                          |
| `raids.js`         | Solo hold raids by class. Results collect in `window.RR`, ending with `END`   | `await (await import('/tests/browser/raids.js')).go([['vale', 5]], ['warbrand'])`                      |
| `multiplayer.js`   | Presence and combat between two tabs. Call `join` in each, then `duel` in one | `await (await import('/tests/browser/multiplayer.js')).join('Ada', 'hearthborn', 'warbrand', 0, true)` |
| `levelling.js`     | Levels one or more characters from 1 to 20. Progress is in `window.LEVELLING` | `await (await import('/tests/browser/levelling.js')).level([['brannoc', 'warbrand', 0]])`              |
| `driver.js`        | The player robot behind the other tests. `run` levels a character by questing | `await (await import('/tests/browser/driver.js')).run()`                                               |

`fast-timers.js` keeps the tests quick in a background tab, where browsers slow timers down. Import it before the test.
