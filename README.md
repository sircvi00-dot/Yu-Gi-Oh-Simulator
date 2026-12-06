# Yu-Gi-Oh Simulator (FV1)

A personal Master Duel practice app. FV1 is the engine test: the Crimson Powerforce deck running on the real
EDOPro rules engine (Project Ignis ocgcore, compiled to WebAssembly) in the browser.

- **Run combo test** plays the Soul Resonator combo through the engine and reports pass or fail.
- **Test hand / Random hand** start a duel you play yourself. Tap a glowing card, or pick from the move list.
- **Undo** rebuilds the duel and replays every answer except your last move.

Files: `engine.js`, the two `chunk-` files, `ocgcore.sync-*.js` and `ocgcore.sync.wasm` are the engine (ocgcore-wasm, MIT licence in `LICENSE-ocgcore-wasm.md`). `crimson.json` holds the deck and card data, `scripts.json` the Project Ignis card scripts, `strings.json` the rules text. Everything sits in one folder so it uploads from a phone.
Every release bumps the cache key in `sw.js`.
