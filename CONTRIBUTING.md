# Contributing

Bug reports and suggestions are welcome through GitHub Issues. Please open an issue before starting a larger change so the approach can be agreed first.

## Set up

```sh
npm install
npm start
```

## Before opening a pull request

1. Run `npm run check`. CI runs the same formatting, lint and content checks.
2. Run the [browser tests](tests/README.md) that cover what you changed.
3. Play the change. Include a screenshot or short clip for anything visual.

## Conventions

- Use native ES modules and keep the game free of a build step.
- Do not add runtime dependencies without discussing them first.
- Generate art and sound in code. Do not commit models, textures or audio files.
- Use the seeded generators in `js/util.js` for anything that shapes the world, so it is identical for every player.
- Keep content in the data tables, separate from behaviour.
- Treat everything received in `js/net.js` as untrusted.

## Reporting a bug

Include your browser and version, graphics setting, character class and level, where you were, and any errors in the browser console.
