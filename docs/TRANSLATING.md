# Translating

The app speaks English, French (`fr`), Arabic (`ar`) and Tunisian (`aeb`). Each language is one file in `src/locales`. Corrections are very welcome: change the text on the right side and open a pull request. `npm run i18n` checks the files.

```json
{ "texts": { "Today": "Aujourd’hui", "It captures the {0} on {1}.": "Il prend {0:le} en {1}." },
  "forms": { "le": { "cavalier": "le cavalier", "dame": "la dame" } } }
```

- The English text is the key. Never change the key. A missing text is shown in English.
- `{0}`, `{1}` are filled in by the app: a move, a square, a number, or another translated text. Keep them, in any order. Leave one out only when it is an English ending such as the plural "s" (`{0} day{1}`).
- Numbers can be 0, 1 or many. Choose a wording that fits all of them, for example "Jours : {0}".
- `{0:name}` puts the word through the list `name` in `forms`, for articles and endings. A word that is not in the list is shown as it is.
- Chess moves keep the international letters (Nf3, O-O, Qxd5+), because the app also reads typed moves that way.
- Start names of sides as a noun that fits "{0} to move" and also a button: "Blancs", "الأبيض".
- Write for a learner: short, warm, plain. Address one person informally (French: tu).
