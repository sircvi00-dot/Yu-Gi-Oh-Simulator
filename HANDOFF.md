# Yu-Gi-Oh Simulator: handoff note (FV1)

**To the next Claude:** the user is Cris (often voice mode; keep replies short, one step at a time). Plan doc:
"Master Duel Trainer Template: Plan" (claude.ai artifact FNXqjy5f4a9hJaFWP2Hwy1). Repo: **Yu-Gi-Oh-Simulator** on
GitHub account sircvi00-dot, GitHub Pages from main / root → https://sircvi00-dot.github.io/Yu-Gi-Oh-Simulator/
Crimson-trainer and Master-Duel-Dark-Magician stay as they are.

## FV1 = phase 1, the engine test
Crimson Powerforce running on the real EDOPro engine in the browser. Result in the sandbox: Soul Resonator combo
(34 answers) passes in ~30 ms engine time, works offline, 40 random-hand fuzz duels with 0 errors.

- Engine: npm `ocgcore-wasm` 0.1.7 (Project Ignis ocgcore 11.0, sync build, MIT). Files: engine.js (= dist/index.js),
  chunk-*.js, ocgcore.sync-*.js, ocgcore.sync.wasm. Pass `wasmBinary` so the 1.3 MB inline-base64 chunk is never needed.
- Data: crimson.json (deck, card engine data from BabelCDB cards.cdb, texts + str1–16, test hand + test plan),
  scripts.json (all root Project Ignis CardScripts *.lua + unofficial/proc_unofficial.lua + the 24 official c<id>.lua),
  strings.json (!system strings from ProjectIgnis/Distribution config/strings.conf).
- Everything is in ONE folder because Android's GitHub upload can't upload folders.

## Engine quirks found
- cardReader must return `race` as a BigInt. `c0.lua` is requested: return ''.
- duelQueryLocation with the TYPE flag breaks the library's parser. Use CODE|POSITION|LEVEL|ATTACK|DEFENSE.
- Effect descriptions: code = desc >> 20, string index = desc & 0xFFFFF (0 code = system string).
- Synchro materials come as select_unselect_card, one pick at a time. Bone Archfiend's +/-1 is select_option.
- Deck order: the last card added is the top. Opponent = 40 Crimson cards that only passes.
- Undo = rebuild the duel and replay every stored response except the last idle-command one (fast).
- Auto-answered: zones, positions, sort, empty response windows, everything for player 1.

## FV1 update (cache ygo-sim-fv1-2)
- Drag from hand onto a zone: monster → Normal Summon (or its own Special Summon), Spell/Trap → activate or Set (asks if both).
  The dropped zone is used for the engine's select_place (G.wantZone, cleared at the next idle prompt). Tap still opens the card pop-up.
- Move animations: 'move' messages are queued, source rects read before redraw, ghost cards fly to the new spot; cards picked
  from a list fly from the tile you tapped. Cards added to your hand glow with a NEW tag for ~3 s.
- Every choice screen has "View the field": hides the prompt, shows a bottom bar "Waiting on you: … / Continue ▶";
  half-finished multi-picks are kept (pickFor = G.pseq).

## Themes and tabs (cache ygo-sim-fv1-3)
- Every colour is a CSS variable; `data-theme` on <html> picks Duel Night (default, Master Duel style), Arcane Violet,
  Crimson Night or Light. Saved in localStorage `ygo-theme`; the Theme button opens the picker. Cinzel + Barlow Semi Condensed fonts.
- Tabs: Play and Deck (card grid by Monsters/Spells/Traps/Extra with counts; tap for text). Picture-less cards are coloured by type.
- Theme options canvas: claude.ai artifact 1E5MTv6cHsg1CASuoYE8wX (Cris picked Duel Night).

## Best play (cache ygo-sim-fv1-4)
- crimson-solver.js = Crimson's solver.js (defines global SV); crimson-lines.json = Crimson's lines.json (saved answers, 17,235 hands).
- solverState() builds the solver's input from engine queries plus tracked turn state: G.used (once-per-turn flags from
  'chaining' messages via USEMAP: code + effect string index → solver flag; Synkron/Vision self-summons = HAND→MZONE move
  outside a chain), G.ns (Normal Summon used), G.gyIn (turn each GY card arrived, for the "~" prefix).
- Opening hand (turn 1, no move yet): saved answer replayed through the solver; otherwise live solveMix (cap 40k, 3.5 s).
- Quiet chain windows (no chain active, no triggers, not forced) are auto-passed like Master Duel, so Quick-Plays in hand
  don't stop every phase. Triggers and responses to activations still ask.

## Fixes (cache ygo-sim-fv1-5)
- Extra Deck / GY viewer: cards with a summon action glow (.tile.dragok, data-xk = loc:seq) and can be dragged onto a
  Monster Zone or Extra Monster Zone; the viewer closes while dragging.
- Tapping a card in the GY / Extra viewer shows it with "◀ Back to GY/Extra Deck".
- openSheet() always clears sheetBox.onclick; the card-pick prompts re-attach their handler after every redraw
  (a stale handler used to fire on later sheets).

## Next (from the plan)
Phase 2: split into shell + deck packs, carry over Crimson/Dark Magician/Blue-Eyes features (any-hand walkthroughs,
Next turn, Best play, Line picker, Styles, Learn, narrator, Ask Claude, bigger cards, picture backup).
Then Dark Magician pack, pick/replay hand, mistake tracker, deck odds, Match helper, hand-trap what-if.

## Fix (fv1-6): Extra Deck drops
- Extra Deck monsters can be dropped on any Monster Zone, even one holding a material (the materials leave first). If that zone isn't free when the engine asks, the first free zone is used.
- Dragging from the Extra Deck/GY viewer scrolls the board into view if it was off screen.
- Test hooks: setup.field puts cards on the field at the start; window.__sim.start(hand, field) starts such a duel (t13.py uses it).
