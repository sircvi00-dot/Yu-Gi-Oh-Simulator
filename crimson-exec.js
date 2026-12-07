// Plays a Best play line on the real engine, one move at a time.
// EX.parse turns the solver's step sentences (Crimson deck) into moves: the action to take at your Main Phase prompt,
// plus the cards to pick and the triggers to use. EX.make gives an executor that answers the engine's prompts for one move.
const EX = (() => {
const W = { hand: 'hand', Deck: 'deck', deck: 'deck', GY: 'gy', field: 'field', 'Extra Deck': 'extra' };
// trigger steps: they happen inside a move, after the action that sets them off
const TRIG = [
  [/^Red Resonator’s effect: Special Summon (.+) from your hand\.$/, 'Red Resonator', m => [[m[1], 'hand']]],
  [/^Soul Resonator’s effect: add (.+) from your Deck to your hand\.$/, 'Soul Resonator', m => [[m[1], 'deck']]],
  [/^Synkron Resonator’s effect: add (.+) from your GY to your hand\.$/, 'Synkron Resonator', m => [[m[1], 'gy']]],
  [/^Scarred Dragon Archfiend’s effect: Special Summon Red Dragon Archfiend from your Extra Deck/, 'Scarred Dragon Archfiend', () => [['Red Dragon Archfiend', 'extra']]],
  [/^Red Lotus King’s effect: send Red Reign from your Deck to the GY\.$/, 'Red Lotus King, Flame Crime', () => [['Red Reign', 'deck']]],
  [/^Vision Resonator’s effect: add (.+) from your Deck to your hand\.$/, 'Vision Resonator', m => [[m[1], 'deck']]],
  [/^Red Rising Dragon’s effect: Special Summon (.+) from your GY\.$/, 'Red Rising Dragon', m => [[m[1], 'gy']]],
  [/^Red Reign’s effect: add it from your GY to your hand\.$/, 'Red Reign', () => []],
];
const act = (name, loc, d) => ({ key: 'activates', name, loc, d });
// the moves you start yourself
const IDLE = [
  [/^Normal Summon (.+)\.$/, m => ({ acts: [{ key: 'summons', name: m[1], loc: 'hand' }] })],
  [/^Special Summon Bone Archfiend from your (hand|GY) by sending (.+) from your (hand|field) to the GY\.$/, m => ({ acts: [act('Bone Archfiend', W[m[1]], 0)], picks: [[m[2], W[m[3]]]] })],
  [/^Special Summon (.+) from your hand \((.+)\)\.$/, m => ({ acts: [{ key: 'ss_or_act', name: m[1], loc: 'hand' }] })],
  [/^Bone Archfiend’s effect: send (.+) from your (hand|Deck) to the GY and make (.+) Level (\d+)\.$/, m => ({ acts: [act('Bone Archfiend', 'field', 1)], picks: [[m[3], 'field'], [m[1], W[m[2]]]], opt: { target: m[3], level: +m[4] } })],
  [/^Synchro Summon (.+) \(Level (\d+)\) using (.+)\.$/, m => ({ acts: [{ key: 'special_summons', name: m[1], loc: 'extra' }], mats: m[3].split(' + ').map(x => { const k = x.match(/^(.+) \(Lv (\d+)\)$/); return { name: k[1], lv: +k[2] }; }) })],
  [/^Crimson Resonator’s effect: Special Summon (.+)\.$/, m => ({ acts: [act('Crimson Resonator', 'field', 1)], picks: m[1].split(' and ').map(x => { const k = x.match(/^(.+) from your (hand|Deck)$/); return [k[1], W[k[2]]]; }) })],
  [/^Activate Resonator Call: add (.+) from your Deck to your hand\.$/, m => ({ acts: [act('Resonator Call', 'hand')], picks: [[m[1], 'deck']] })],
  [/^Activate Resonator Command: discard (.+), then add (.+) from your Deck to your hand\.$/, m => ({ acts: [act('Resonator Command', 'hand')], picks: [[m[1], 'hand'], [m[2], 'deck']] })],
  [/^Activate Crimson Gaia and use its effect: add (.+) from your (Deck|GY) to your hand\.$/, m => ({ acts: [act('Crimson Gaia', 'hand'), act('Crimson Gaia', 'field', 0)], picks: [[m[1], W[m[2]]]] })],
  [/^Crimson Gaia’s effect: add (.+) from your (Deck|GY) to your hand\.$/, m => ({ acts: [act('Crimson Gaia', 'field', 0)], picks: [[m[1], W[m[2]]]] })],
  [/^Banish Wandering King Wildwind from your GY: add (.+) from your Deck to your hand\.$/, m => ({ acts: [act('Wandering King Wildwind', 'gy')], picks: [[m[1], 'deck']] })],
  [/^Banish Red Rising Dragon from your GY: Special Summon 2 Synkron Resonator from your GY\.$/, () => ({ acts: [act('Red Rising Dragon', 'gy', 1)], picks: [['Synkron Resonator', 'gy'], ['Synkron Resonator', 'gy']] })],
  [/^Bane’s effect: Tribute (.+), then Special Summon (.+) from your GY\.$/, m => ({ acts: [act('Hot Red Dragon Archfiend Bane', 'field', 0)], picks: [[m[1], 'field'], [m[2], 'gy']] })],
  [/^Set (.+), then end your turn\.$/, m => ({ acts: m[1].replace(/ and /g, ', ').split(', ').flatMap(x => { const k = x.match(/^(\d+) (.+)$/); return Array(k ? +k[1] : 1).fill(0).map(() => ({ key: 'spell_sets', name: k ? k[2] : x, loc: 'hand' })); }), sets: true })],
];
function parseStep(text) {
  for (const [re, actor, f] of TRIG) { const m = text.match(re); if (m) return { text, trig: true, actor, picks: f(m), mats: [] }; }
  for (const [re, f] of IDLE) { const m = text.match(re); if (m) return { text, trig: false, picks: [], mats: [], ...f(m) }; }
  return null;
}
// group the line into moves: one action you take, then the triggers it sets off
function parse(steps) {
  const moves = [];
  for (const text of steps) {
    const s = parseStep(text); if (!s) return { error: `I can’t play this step yet: “${text}”` };
    if (s.trig) { if (!moves.length) return { error: `A trigger came first: “${text}”` }; moves[moves.length - 1].trigs.push(s); }
    else moves.push({ main: s, trigs: [] });
  }
  return { moves };
}

// ---- one move on the engine ----
// api: { MT, R, A, L, nameOf(code), descText(desc), levels(name) -> levels of your face-up monsters with that name }
// opt.last: when several triggers go on a chain together, put this card's trigger on top (the one the opponent can answer)
function make(move, api, opt = {}) {
  const { MT, R, A, L } = api;
  const LOC = { hand: [L.HAND], deck: [L.DECK], gy: [L.GRAVE], extra: [L.EXTRA], field: [L.MZONE, L.SZONE, 0x100] };
  const ALIAS = { 'Scarred Dragon Archfiend': ['Red Dragon Archfiend'] };
  const exact = (code, name) => api.nameOf(code) === name;
  const same = (code, name) => { const n = api.nameOf(code); return n === name || (ALIAS[name] || []).includes(n); };   // Scarred shows as Red Dragon Archfiend on the field and in the GY
  const at = (c, where) => !where || LOC[where].includes(c.location);
  const main = { ...move.main, picks: move.main.picks.map(x => x.slice()), mats: move.main.mats.map(x => ({ ...x })) };
  const trigs = move.trigs.map(t => ({ ...t, picks: t.picks.map(x => x.slice()), used: false }));
  const acts = main.acts.slice();
  let cur = main, chain = {};
  const ex = { error: null, started: false };
  const fail = why => { ex.error = why; return null; };
  const idx = (d) => Number(BigInt(d || 0) & 0xFFFFFn);
  const findTrig = code => trigs.find(t => !t.used && same(code, t.actor));
  function takePicks(list, max, step) {
    const out = [], used = new Set();
    for (let k = 0; k < step.picks.length && out.length < max; k++) {
      const [name, where] = step.picks[k];
      const ok = f => (c, i) => !used.has(i) && c.controller === 0 && f(c.code, name) && at(c, where);
      let j = list.findIndex(ok(exact)); if (j < 0) j = list.findIndex(ok(same));
      if (j >= 0) { used.add(j); out.push(j); step.picks.splice(k, 1); k--; }
    }
    return out;
  }
  ex.answer = (m) => {
    if (!m || m.player !== 0) return null;
    const t = MT.get(m.type);
    if (t === 'select_idlecmd') {
      if (!acts.length) return null;
      const a = acts.shift(); ex.started = true; cur = main;
      const keys = a.key === 'ss_or_act' ? ['special_summons', 'activates'] : [a.key];
      for (const key of keys) {
        const i = (m[key] || []).findIndex(c => exact(c.code, a.name) && at(c, a.loc) && (a.d == null || key !== 'activates' || idx(c.description) === a.d));
        if (i >= 0) return { type: R.SELECT_IDLECMD, action: { summons: A.SELECT_SUMMON, special_summons: A.SELECT_SPECIAL_SUMMON, activates: A.SELECT_ACTIVATE, spell_sets: A.SELECT_SPELL_SET, monster_sets: A.SELECT_MONSTER_SET }[key], index: i };
      }
      return fail(`The engine wouldn’t let me do this: “${main.text}”`);
    }
    if (t === 'select_effectyn') { const tr = findTrig(m.code); if (tr) { tr.used = true; cur = tr; } return { type: R.SELECT_EFFECTYN, yes: !!tr }; }
    if (t === 'select_chain') {
      const cands = m.selects.map((c, i) => [i, findTrig(c.code)]).filter(x => x[1]);
      const pick = cands.find(x => !opt.last || x[1].actor !== opt.last) || cands[0];
      if (pick) { pick[1].used = true; cur = pick[1]; return { type: R.SELECT_CHAIN, index: pick[0] }; }
      return { type: R.SELECT_CHAIN, index: m.forced ? 0 : null };
    }
    if (t === 'select_yesno') return { type: R.SELECT_YESNO, yes: true };
    if (t === 'select_option') {
      if (cur.opt) {
        const lv = api.levels(cur.opt.target), up = lv.includes(cur.opt.level - 1);
        const i = m.options.findIndex(o => (up ? /increase/i : /decrease/i).test(api.descText(o) || ''));
        if (i >= 0) return { type: R.SELECT_OPTION, index: i };
      }
      return fail(`The engine asked a question I didn’t expect during “${cur.text}”.`);
    }
    if (t === 'select_card' || t === 'select_tribute') {
      let pick = takePicks(m.selects, m.max, cur);
      if (pick.length < m.min) for (const s of [main, ...trigs]) { if (s === cur) continue; pick = pick.concat(takePicks(m.selects.filter((c, i) => !pick.includes(i)), m.max - pick.length, s)); if (pick.length >= m.min) break; }
      if (pick.length < m.min) return fail(`The engine offered cards I didn’t plan for during “${cur.text}”.`);
      return { type: t === 'select_card' ? R.SELECT_CARD : R.SELECT_TRIBUTE, indicies: pick };
    }
    if (t === 'select_unselect_card') {
      const mats = cur.mats.length ? cur.mats : main.mats;
      if (mats.length) {
        // pick a material still needed (by its own name first)
        let k = -1, j = -1;
        for (const f of [exact, same]) for (let a = 0; a < mats.length && j < 0; a++) { const i = m.select_cards.findIndex(c => f(c.code, mats[a].name)); if (i >= 0) { k = a; j = i; } }
        if (j >= 0) { mats.splice(k, 1); return { type: R.SELECT_UNSELECT_CARD, index: j }; }
        if (m.can_finish) return { type: R.SELECT_UNSELECT_CARD, index: null };
        return fail(`The engine offered different Synchro Materials for “${cur.text}”.`);
      }
      const p = takePicks(m.select_cards, 1, cur);
      if (p.length) return { type: R.SELECT_UNSELECT_CARD, index: p[0] };
      if (m.can_finish) return { type: R.SELECT_UNSELECT_CARD, index: null };
      return fail(`The engine asked for a card I didn’t plan for during “${cur.text}”.`);
    }
    return null;   // zones, positions and the like: the app answers those itself
  };
  ex.onMessage = (m, t) => {
    if (t === 'chaining' && m.controller === 0) chain[m.chain_size] = cur;
    else if (t === 'chain_solving') { if (chain[m.chain_size]) cur = chain[m.chain_size]; }
    else if (t === 'chain_end') chain = {};
  };
  // did everything in the move happen?
  ex.check = () => {
    if (ex.error) return ex.error;
    if (acts.length) return `Not finished: “${main.text}”`;
    const miss = trigs.find(t => !t.used); if (miss) return `This trigger didn’t happen: “${miss.text}”`;
    return null;
  };
  return ex;
}
return { parse, parseStep, make };
})();
if (typeof module !== 'undefined') module.exports = EX;
