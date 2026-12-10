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

## Watch, Practice and Pick hand (fv1-7)
- crimson-exec.js (global EX): EX.parse(lineSentences) groups Best play's steps into moves (one action you take + the triggers it sets off). EX.make(move, api) answers the engine's prompts for that move: the idle action, cards to pick (by name and where they are), Synchro materials, Bone Archfiend's +1/-1 option, and which triggers to use. Prompts it doesn't plan for get "no"/pass; anything unexpected sets ex.error.
- index.html: CO holds the Watch/Practice state. advance() asks CO.exe after autoAnswer; onMessage feeds it chain messages so picks at resolution use the right step. playMove() plays one move; coachTo(k) rebuilds the duel to the start of move k (Back).
- Practice: 3 options per move = the right step + 2 other legal first steps from SV.moves(solverState()). Score = right first time. The Set step isn't quizzed.
- Pick hand: choose up to 5 Main Deck cards (copies respected), or replay the same hand.
- While coaching: no drag, no glow, the button row is hidden.

## Rules fixes in the solver (Best play)
- Synchro: exactly 1 Tuner; a Tuner can't be one of the non-Tuner monsters (the engine refuses it). 3,775 saved lines used this.
- Red Reign only triggers if it was already in the GY when the DARK Dragon Synchro was summoned.
- Extra Monster Zone modelled: you get 1; monsters revived from the GY need a Main Monster Zone. The app now puts Extra Deck summons in the Extra Monster Zone first.
- Crimson Gaia is a Continuous Spell (not a Field Spell): it takes a Spell & Trap Zone.
- crimson-lines.json re-worked for the 5,413 hands these changed; all 7,041 replay under the fixed solver and 300 sampled lines played cleanly on the engine.
- The old Crimson app (separate repo) still has these solver mistakes.

## Tests
- eng/runex.mjs: plays Best play lines through the executor in Node (SAVED=1 uses the saved lines). t14.py (Watch, Back, Practice, random hands, Pick hand), t16.py (Watch on turns 1, 3, 5).

## Match helper (fv1-8)
- ⚔️ Match helper: tap your hand (5 going first, 6 going second), Go. One big step at a time with ✅ Done and 🚫 Got negated. The board is hidden (👁 Board shows it). ◀ Back undoes the last Done/negation (CO.hist snapshots + replay).
- Got negated: pick the effect (if the step has more than one) and what negated it: Ash Blossom, Infinite Impermanence, Effect Veiler or Something else. The step is played on the engine with the stand-in opponent really activating that card (handtraps.json: the 3 real cards + "Something else", a stand-in that negates the effect it answers). Then Best play works out a new plan from the real board.
- Rules kept: Ash only answers the effect right on top of the chain and only for Deck/draw effects (once per turn); Impermanence/Veiler only hit a face-up monster on the field whose effect is on the chain. If the named card can't, the stand-in is used and the note says so. When several triggers chain together, the negated one is put on top (EX.make opt.last).
- Opponent in match mode holds 3 of each (setup.oppTop, setup.oppDraw). Monsters negated this turn (status bit 1) can't use their field effects in the new plan (crim2, bone2, bane).
- Fixes: zone answers now read field_mask from the asking player's side (the opponent placing Impermanence used to fail). After a rejected answer the question is shown to you instead of crashing.
- Tests: t17.py (random hands, random negations, Back), t18.py (screenshots).

## Mistakes, hand-trap drill, odds (fv1-9)
- 📒 Mistakes: a wrong pick (or 💡 Show me) in Practice saves the spot in localStorage `ygo-sim-miss-<deck>` (setup, answers up to the plan's start, the line, the step). Tapping one rebuilds that exact duel, plays the earlier steps without animation, then asks. Right first time clears it.
- 🛡️ Hand traps: replays the hand from turn 1 with the opponent holding Ash, Impermanence and Veiler (3 each). G.neg = {any:true, by} makes the opponent use the chosen card at its first legal chance (negAnswer). Then maybePlan() works out the backup plan from the real board; Watch/Practice carry on with it (CO.plan counts plans).
- 📊 Deck tab odds: crimson-odds.json (from eng/odds.js: every saved opening line replayed and weighted by how many real hands give it) plus live hypergeometric odds per card for 5 and 6 cards.
- Buttons are grouped: play, Learn, New hand.

## Deck menu, Dark Magician, Learn, narrator, Ask Claude (fv1-10)
- Shell vs deck pack: DECKS in index.html lists each deck's files. The chosen deck (localStorage `ygo-deck`) is loaded at start: its data json, extra scripts json, then its js files (solver SV, executor EX, pack PACK) as classic scripts. Switching decks reloads the page.
- crimson-pack.js (PACK): once-per-turn tracking from chaining/move messages, Scarred's name alias, solverState from the engine board, saved-line key and replay, combo-test check. The shell calls PACK.* through the SIM helper object.
- Dark Magician pack so far: dm.json (40 + 8 from the old DM app's list, card data from BabelCDB) and dm-scripts.json (official Project Ignis scripts; Dark Magician itself is a Normal Monster with no script). Free play runs fully on the engine (fuzz: 15 random duels, 0 errors). Best play/Watch/Practice/Match/Hand traps are hidden until dm-solver.js, dm-exec.js and dm-pack.js exist.
- Learn tab: lessons from DATA.learn.lessons (each can have buttons: watch a hand, pick a hand, hand-trap drill) and play styles from DATA.learn.styles (Dark Magician's five from the old app). The first lesson is the simulator how-to.
- 🎙️ Narrator (localStorage `ygo-narrator`): reads the next step in Watch and the Match helper with the phone's voice; in Auto it waits for the voice. Best play has "Talk me through it". A watchdog moves on if the phone never reports the end of a sentence.
- 💬 Ask Claude: copies turn, LP, hand, field, GY, banished, Extra Deck, opponent's field and Best play's next step, then opens claude.ai.

## Dark Magician Best play / Watch / Practice / Match / Hand traps (fv1-11)
- dm-solver.js: the old DM app's solver (SV), with rules fixes found by playing its lines on the engine:
  - The Eye of Timaeus doesn't mention "Dark Magician" (no listed_names), so Rod/Timaeus/Destruction can't use it as such.
  - Dark Magician of Destruction and Quintet Magician can only be summoned their own way ("Must be ..."), so nothing revives them from the GY.
  - Fusions now leave the Extra Deck (placeEx decrements s.x), so a single copy can't be summoned twice.
  - Searching or sending from the Deck shuffles it: known top cards go back in (shuffled()).
  - A Spell from the hand needs a free Spell & Trap Zone (stRoom).
- dm-exec.js: step sentences → engine answers (Souls' options by description number, Secrets' Fusion/Ritual effects, Fusion/Ritual/Link materials, Circle's blind look takes the most useful card). Moves that draw or look at the Deck have redo: Watch/Practice/Match work the rest out again after them.
- dm-pack.js: once-per-turn flags from chaining (by card and description number), "a Spell was activated this turn" (sa), Miasma's name lock, known top cards (cleared by shuffle_deck, shifted by draws), Dragon Knight/Destruction told apart from Dark Magician by Level and base ATK (cardName, realName), Fusions placed in Main Monster Zones first (extraMain) to keep the Extra Monster Zone free for Miasma.
- Tests: /home/claude/dmh/run.mjs (Node: N hands, TURNS=7 plays several turns) — 205 hands, 0 failures after the fixes. t21.py (browser: Best play, Watch, Practice, drill, Match helper), t16d.py (Watch on turns 1/3/5).
- The old Dark Magician app (separate repo) still has these solver mistakes.

## Hand-trap pop-up (fv1-12)
- Cris said the hand-trap drill "plays through but a hand trap never shows up": the negation happened, but only as a line of text below the board.
- Now any card your opponent activates pops up big in the middle of the screen (#oppfx: card picture, its name, and which of your effects got negated). Tap OK, or it closes after a few seconds. The narrator says it too.
- In Watch/Practice the negated effect is struck through in red in "Just played".
- Tests that click through drills hide the pop-up with a style tag.

## Pure Elfnote deck (fv1-13), free play
- From Cris's Master Duel screenshot (names unreadable at that size): matched by art and rarity against Elfnote lists on masterduelmeta. Main 40 and Extra 15 in elfnote.json; the Extra Deck slots with similar art are best guesses, ask Cris to confirm.
- elfnote-scripts.json: official Project Ignis scripts for all 34 cards. Card data from BabelCDB (plus Nibiru's Primal Being Token).
- Node fuzz (/home/claude/dmh/fuzz.mjs with helf.mjs): 90 random duels, 0 script errors, almost every effect used. Browser fuzz: 20 duels, 0 errors.
- No solver yet: Best play/Watch/Practice/Hand traps/Match/Mistakes buttons are hidden for decks without one. Learn tab has 4 lessons written from the card texts.

## Engine planner: Best play etc. for Pure Elfnote (fv1-14)
- engine-planner.js (generic, any deck): Best play by trying moves on the real engine. The duel is copied by snapshotting the engine's WebAssembly memory (only the used part, ~3 MB; it grows if the engine uses more), so every line is legal by definition and replays exactly.
  - index.html gives the engine its memory (`createCore({ wasmMemory: MEM })`) only for decks with `planner: true`; if that fails the deck falls back to free play. `window.ENGINE` hands the planner lib, the duel handle, MEM and the page's firstFree.
  - Search: beam search over Main Phase moves (Normal/Special Summons, activations; no Sets, no attacks). At each question inside a move it tries a few answers (distinct cards, center zone vs another zone, yes/no, chain responses; the deck's hand traps are never used on your own turn). Automatic answers match the page's autoAnswer exactly (positions, sorting, empty chain windows, quiet moments), so the recorded answers replay 1:1. Two passes (narrow then wide) in the time budget (PACK.solveOpt.ms, 4.5 s); moves kept in the beam are re-built from their parent's snapshot only when needed. Duplicate boards are skipped.
  - Step text comes from the engine's messages, split by chain link (whose effect did what); quick effects chained in response say "In response, use …". Best play lists triggered effects under each step.
  - SV/EX adapters give the coach the same interface as the hand-written solvers: SV.solveMix (plan), SV.moves (Practice's other choices: each move played with the first answer to every question), EX.parse/parseStep/make, EX.save/load (📒 Mistakes keep the planned answers, since the plan can't be re-derived after a reload).
  - Executor: gives back the recorded answers; it also answers your zone choices (autoAnswer asks CO.exe first when CO.exe.place). If the duel goes another way (a hand trap negated something) the rest of the move gets plain default answers and the coach re-plans from the real board.
- elf-pack.js: the Elfnote end-board value (Lucina/Tinia/Fortuna on the field, Power Patron next to a Level 6 Elfnote in the center with Junora still in the Extra Deck, Strelitzia + Power Patron in the GY, Rhapsodia/Welcome Home face-up, hand traps in hand, Synchro bosses), its hand-trap list, solverState = the current prompt.
- Tests: /home/claude/plan/t.mjs (plan one hand in Node), bench.mjs (scores over 8 hands), replay.mjs (plays each plan the way the page does and checks the end board: 62 hands, all identical). Browser: t24.py (Best play, Watch, back/forward, Practice, 4 random hands), t25.py (Ash drill, Match helper negation, Mistakes after reload), t26.py (Best play sheet, turn 3). Crimson t14 and Dark Magician t21 still pass.
- Still to confirm with Cris: 4 Extra Deck guesses in elfnote.json.

## Elfnote deck corrected from Cris's video (fv1-15)
- Cris sent a clearer Extra Deck screenshot and the transcript of the guide video the deck came from. The video names every card, so the list is now exact.
- Main Deck: Effect Veiler ×3 and Jet Synchron ×1 replace Fydraulis Harmonia ×3 and Nibiru ×1 (the first screenshot was misread). Extra Deck: Arcanite Magician, Jade Dragon Mech (Level 9) and Kewl Tune B2B (Level 10) replace Wind Pegasus @Ignister, Golden Cloud Beast - Malong and Stardust Dragon. Master Duel sorts the Extra Deck by Level, which confirmed the slots.
- New card data from cards.cdb (encoding checked against existing entries), official scripts from ProjectIgnis/CardScripts. Node fuzz: 60 duels, 0 engine errors, new cards all used.
- elf-pack.js: hand-trap list and values updated (Veiler in, Harmonia/Nibiru out), values for Jade/Arcanite/B2B, Regina kept in hand worth more while June Pride is in the Extra Deck (the video's on-their-turn June Pride play).
- New Learn lesson "The main line (from your guide video)", paraphrased from the transcript.
- Checks: replay.mjs 25 hands identical; t24.py in the browser passes.

## Card roles in the simulator (fv1-16)
- Each deck JSON has `roles`: { card name: [role keys, one-line job, [[verb, [card names]], ...]] }, written from the card texts (source: /home/claude/viewer/roles.py, shared with the separate card viewer page).
- Tapping any card (Deck tab, field, GY, Learn chips) shows a "what it does" box above the card text: colored role tags (Starter, Extender, Searcher, Hand trap, Boss, Bridge, Removal, Disruption, Engine), the job line, and rows of small card pictures (Adds to hand, Summons, Brings back, Places, Sends to GY, Leads to, Works with, plus "Comes from", worked out in reverse). Tapping a small card opens that card.
- Deck tab: a role legend under the deck summary and a colored dot on each card for its main role.
- Test: t27.py (all three decks, legend, dots, role box, tapping a connected card). t20 still passes.

## Cyber Dragon deck, going second (fv1-17)
- From Cris's Master Duel screenshots plus the transcript of the video the deck came from (a going-second OTK list built around the 2026 Cyber support). 50 main + 15 extra in cyber.json; card data from BabelCDB, with the TCG names for Cyber Dragon, the Luminous Mech Dragon (BabelCDB: "Revolution Cyber Dragon") and Cyber End Dragon, the Final Strike Dragon (BabelCDB: "...the Decisive Strike Dragon"). Cris checked the unclear cards against the video: Cyberdark Chimera (SR, row 1), Cyber Jormungardr (SR) and Cyberdark Wurm (UR) in row 2, 3 Luminous Mech Dragon (the blue SRs), 3 Jizukiru (the fiery Rs), 1 Carnot (brown SR). Herz (N) is still a guess. The Extra Deck order matches Master Duel's Level-then-ID sort. Builder: /home/claude/cy/deck.py + build.py (scripts from ProjectIgnis official/), lessons + roles: /home/claude/cy/learn.py.
- Going second (generic, any deck with `second: true` in DECKS and `second.boards` in its JSON): second.js (SECOND) puts the opponent's end board on the field before the duel starts (SECOND.place), gives them a monster-only Deck with the board's hand traps on top (SECOND.deckFor), passes your turn 1 and their turn 2 (SECOND.pre), so you play turn 3 (shown as "Turn 2", 6 cards). The duel stops when turn 4 starts; a win on your turn says "OTK!".
- "Fights back" (⚔️, localStorage `ygo-fight`): SECOND.answer activates the board's `uses` cards at the first moment their rule allows (any = responding to your activation; monster = your monster effect on the field; summon = your big Special Summon; gy = your GY effect; search = Ash Blossom whenever the engine offers it while your effect is on the chain). It skips monsters whose effects are negated (STATUS bit 1), aims targets at the card it's answering, then your strongest card. The engine decides legality, so Forbidden Crown/Droplet really do stop responses.
- Boards (localStorage `ygo-board`): Warm-up (Baronne + Impermanence, Ash in hand), Five Set cards, Mitsurugi, Dracotail, Boss rush. Board button above the field; their Set cards and monsters are tappable (Set cards stay hidden; their monsters say when they'll be used); their GY shows top right.
- Learn: 6 lessons from the video; "👀 Watch it" plays a written line (lesson action `mode: 'line'`, steps like the combo test plus battle steps, `maybe` for steps that only sometimes happen) with captions and the narrator. The main line (Droplet on Baronne → Cyber Emergency baits Ash → Lightning Storm → Future Fusion Nova with Cyber Dragon + Jizukiru + Luminous Mech Dragon → Final Strike → Limiter Removal → 6500 + 8000) wins 40/40 seeds in Node.
- Tests: /home/claude/cy/h.mjs (Node harness, same answers as the page), t3.mjs (the Watch line, 40 seeds), fuzz.mjs (120 random duels across all boards: 0 engine errors, every interruption used). Browser: t28.py (board, picker, tapping their cards, Watch to OTK, Same hand, Deck roles), t28b.py (no sideways overflow on a 412 px phone), t28c.py (Droplet through the normal UI vs Mitsurugi, Ame no Murakumo's discard-or-negate, End turn result). t27, t24, t20 still pass.
- Card viewer: Cyber Dragon added (roles.py/talk.py sections, short names like Final Strike, Jizukiru, Carnot linkable).

## Second Cyber list: first or second (fv1-18)
- cyber2.json / cyber2-scripts.json: the 40-card list from Cris's second video (MOHA Master Duel), read from its decklist screen. Built with /home/claude/cy/build.py deck2 and learn2.py. The first list is now named "Cyber Dragon (going 2nd)", this one "Cyber Dragon (1st or 2nd)".
- DECKS.cyber2.second = 'choice': 🥇 Go first / 🥈 Go second buttons above the field (localStorage `ygo-first`). Going first is a normal duel (your opponent passes); going second uses the same boards and "fights back" as the first list. Lesson actions can set `first: true/false`.
- Watch line (going second vs Warm-up): Impermanence from hand baits Baronne, Cyber Emergency baits Ash, Luminous Mech Dragon baits the Set Impermanence, Nova → Final Strike → Limiter → 5000 + 8000. Line steps can list several names for a pick (first one available). 40/40 seeds in Node (DECK=cyber2 node t6.mjs); fuzz 120 duels first and second, 0 errors. Browser: t29.py.
- Shared card texts (roles.py/talk.py) now fit both lists; the card viewer drops connections to cards a list doesn't play.
- Exports for the Konami database / Neuron: Cyber Dragon going 2nd.ydk, Cyber Dragon 1st or 2nd.ydk (plus YDKE links).
