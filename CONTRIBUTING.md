# Contributing

Corrections to chess content, translations, bug reports and small code changes are welcome. For a larger change, open an
issue first. How the app is built: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```
npm install
npm run dev                          # http://localhost:5173
npm run lint && npm run typecheck && npm test
npm run build && npm run test:e2e    # browser tests, with your installed Chrome
```

## Rules

- A fix comes with a test that fails without it.
- Write texts as tr`...` in English, then run `npm run i18n` to see missing translations. See [docs/TRANSLATING.md](docs/TRANSLATING.md).
- A new exercise must pass an engine or tablebase check. Name the source and its licence.
- Nothing about the user leaves the device.
- If you change an opponent level, measure it again: [docs/EVALUATION.md](docs/EVALUATION.md).
