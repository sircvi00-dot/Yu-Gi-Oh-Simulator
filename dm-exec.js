// Dark Magician: plays a Best play line on the real engine, one move at a time.
// EX.parse turns the solver's step sentences into moves (the action you start, then the triggers it sets off).
// EX.make gives an executor that answers the engine's prompts for one move.
const EX = (() => {
const DM = 'Dark Magician', SOULS = "Magicians' Souls", TUD = 'Timaeus the United Dragon', IOC = 'Illusion of Chaos', SECR = 'Secrets of Dark Magic', TAL = 'Dark Magic Talisman';
const UNKNOWN = 'a card you don’t need';
const W = { 'from your hand': 'hand', 'from your field': 'field', 'from your GY': 'gy', hand: 'hand', field: 'field', GY: 'gy', Deck: 'deck', 'on your field': 'field' };
const nm = n => n === UNKNOWN ? '*' : n;
const act = (name, loc, d) => ({ key: 'activates', name, loc, d });
// "A from your hand, B from your field and C from your GY" -> [[A,'hand'],[B,'field'],[C,'gy']]
function places(txt) {
  return txt.replace(/ and /g, ', ').split(', ').map(x => { const k = x.match(/^(.+) (from your hand|from your field|from your GY)$/); return k ? [nm(k[1]), W[k[2]]] : [nm(x), null]; });
}
const TRIG = [
  [/^Apprentice Illusion Magician’s effect: add Dark Magician from your Deck\.$/, 'Apprentice Illusion Magician', () => [[DM, 'deck']]],
  [/^Magician’s Rod’s effect: add (.+) from your Deck\.$/, "Magician's Rod", m => [[m[1], 'deck']]],
  [/^Dark Magician of Destruction’s effect: add (.+) from your Deck\.$/, 'Dark Magician of Destruction', m => [[m[1], 'deck']]],
  [/^Master of Chaos’s effect: Special Summon (.+) from your GY\.$/, 'Master of Chaos', m => [[m[1], 'gy']]],
  [/^Magician’s Salvation’s effect: Special Summon (.+) from your GY\.$/, "Magician's Salvation", m => [['*', 'field'], [m[1], 'gy']]],
  [/^Dark Magic Talisman’s effect: pay 2500 LP to Set it from your GY\.$/, TAL, () => []],
  [/^Miasma Necromancer’s effect: add (.+) from your GY to your hand\.$/, 'Miasma Necromancer', m => [[m[1], 'gy']]],
];
// the moves you start yourself; each gives acts (Main Phase actions), picks, mats (materials), opt (effect choices)
const IDLE = [
  [/^(Miasma Necromancer’s effect: send (.+) (from your hand|from your field) to the GY, then )?Normal Summon (.+?)( by Tributing (.+))?\.$/, m => m[1]
    ? { acts: [act('Miasma Necromancer', 'field', 1)], picks: [[m[2], W[m[3]]], [m[4], 'hand'], ...(m[6] ? m[6].replace(/ and /g, ', ').split(', ').map(n => [n, 'field']) : [])] }
    : { acts: [{ key: 'summons', name: m[4], loc: 'hand' }], picks: m[6] ? m[6].replace(/ and /g, ', ').split(', ').map(n => [n, 'field']) : [] }],
  [/^Special Summon Apprentice Illusion Magician from your hand by discarding (.+)\.$/, m => ({ acts: [{ key: 'special_summons', name: 'Apprentice Illusion Magician', loc: 'hand' }], picks: [[nm(m[1]), 'hand']] })],
  [/^Magicians’ Souls \(hand\): send (.+) from your Deck to the GY and Special Summon Souls\.$/, m => ({ acts: [act(SOULS, 'hand', 0)], picks: [[m[1], 'deck']], opt: [[SOULS, 2]] })],
  [/^Magicians’ Souls \(hand\): send (.+) from your Deck to the GY, send Souls to the GY, and Special Summon (.+) from your GY\.$/, m => ({ acts: [act(SOULS, 'hand', 0)], picks: [[m[1], 'deck'], [m[2], 'gy']], opt: [[SOULS, 3]] })],
  [/^Magicians’ Souls’s effect: send (.+) to the GY and draw (\d+)( \(.+\))?\.$/, m => ({ acts: [act(SOULS, 'field', 1)], picks: places(m[1]).map(([n, w]) => [n, w === 'field' ? 'field' : 'hand']), redo: true })],
  [/^Special Summon Timaeus the United Dragon from your hand by sending (.+) (from your hand|from your field) to the GY\.$/, m => ({ acts: [act(TUD, 'hand', 0)], picks: [[m[1], W[m[2]]]] })],
  [/^(Timaeus the United Dragon’s effect|Activate Secrets of Dark Magic|Activate Magicalized Fusion): Fusion Summon (.+?) (using|by banishing) (.+?)\.( All 5 names.*)?$/, m => ({
    acts: [m[1].startsWith('Timaeus') ? act(TUD, 'field', 1) : m[1].includes('Secrets') ? act(SECR, 'hand', 0) : act('Magicalized Fusion', 'hand')],
    picks: [[m[2], 'extra']], mats: places(m[4]).map(([n, w]) => ({ name: n, where: w })) })],
  [/^Activate The Eye of Timaeus: Fusion Summon (.+) using (.+) on your field\.$/, m => ({ acts: [act('The Eye of Timaeus', 'hand')], picks: [[m[2], 'field'], [m[1], 'extra']] })],
  [/^Activate The Gaze of Timaeus: Fusion Summon (.+) by shuffling (.+) (from your field|from your GY) into the Deck\.$/, m => ({ acts: [act('The Gaze of Timaeus', 'hand')], picks: [[m[2], W[m[3]]], [m[1], 'extra']] })],
  [/^(Activate Secrets of Dark Magic|Activate Chaos Form): Ritual Summon Illusion of Chaos by (.+)\.$/, m => {
    const mats = [];
    for (const part of m[2].split(/ and (?=banishing)/)) {
      const t = part.match(/^Tributing (.+)$/), b = part.match(/^banishing (.+) from your GY$/);
      if (t) places(t[1]).forEach(([n, w]) => mats.push({ name: n, where: w }));
      if (b) b[1].replace(/ and /g, ', ').split(', ').forEach(n => mats.push({ name: n, where: 'gy' }));
    }
    return { acts: [m[1].includes('Secrets') ? act(SECR, 'hand', 1) : act('Chaos Form', 'hand')], picks: [[IOC, 'hand']], mats };
  }],
  [/^Special Summon Dark Magician of Destruction from your Extra Deck by banishing (.+) from your field\.$/, m => ({ acts: [{ key: 'special_summons', name: 'Dark Magician of Destruction', loc: 'extra' }], picks: [[m[1], 'field']], mats: [{ name: m[1], where: 'field' }] })],
  [/^Activate Preparation of Rites: add Illusion of Chaos from your Deck(, and Chaos Form from your GY)?\.$/, m => ({ acts: [act('Preparation of Rites', 'hand')], picks: [[IOC, 'deck'], ...(m[1] ? [['Chaos Form', 'gy']] : [])], no: !m[1] })],
  [/^Reveal Illusion of Chaos: add (.+) from your Deck, then put (.+) from your hand on top of your Deck\.$/, m => ({ acts: [act(IOC, 'hand', 0)], picks: [[m[1], 'deck'], [nm(m[2]), 'hand']] })],
  [/^Activate Dark Magical Circle: add (.+) from the top 3 cards of your Deck\.$/, m => ({ acts: [act('Dark Magical Circle', 'hand')], picks: [[m[1], 'deck']] })],
  [/^Activate Dark Magical Circle: look at your top 3 cards/, () => ({ acts: [act('Dark Magical Circle', 'hand')], picks: [['*best', 'deck']], redo: true })],
  [/^Activate Magician’s Salvation( and Set Eternal Soul from your Deck)?\.$/, m => ({ acts: [act("Magician's Salvation", 'hand')], picks: m[1] ? [['Eternal Soul', 'deck']] : [], no: !m[1] })],
  [/^Activate Soul Servant: put (.+) from your (Deck|GY) on top of your Deck\.$/, m => ({ acts: [act('Soul Servant', 'hand', 0)], picks: [[m[1], W[m[2]]]] })],
  [/^Banish Soul Servant from your GY to draw (\d+)/, () => ({ acts: [act('Soul Servant', 'gy', 1)], redo: true })],
  [/^Link Summon Miasma Necromancer using (.+)\.$/, m => ({ acts: [{ key: 'special_summons', name: 'Miasma Necromancer', loc: 'extra' }], mats: m[1].replace(/ and /g, ', ').split(', ').map(n => ({ name: n, where: 'field' })) })],
  [/^Set (.+), then end your turn\.$/, m => ({ acts: m[1].replace(/ and /g, ', ').split(', ').flatMap(x => { const k = x.match(/^(\d+) (.+)$/); return Array(k ? +k[1] : 1).fill(0).map(() => ({ key: 'spell_sets', name: k ? k[2] : x, loc: 'hand' })); }), sets: true })],
];
function parseStep(text) {
  for (const [re, actor, f] of TRIG) { const m = text.match(re); if (m) return { text, trig: true, actor, picks: f(m), mats: [] }; }
  for (const [re, f] of IDLE) { const m = text.match(re); if (m) return { text, trig: false, picks: [], mats: [], ...f(m) }; }
  return null;
}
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
// api: { MT, R, A, L, nameOf(code), descText(desc), ID, top3?() }
function make(move, api, opt = {}) {
  const { MT, R, A, L } = api;
  const LOC = { hand: [L.HAND], deck: [L.DECK], gy: [L.GRAVE], extra: [L.EXTRA], field: [L.MZONE, L.SZONE, 0x100], ban: [L.REMOVED] };
  const NDM = ['Dark Magician the Dragon Knight', 'Dark Magician of Destruction'];   // their name is Dark Magician on the field and in the GY
  const cname = c => api.cardName ? api.cardName(c) : api.nameOf(c.code);   // Dragon Knight/Destruction show as Dark Magician: the pack tells them apart
  const exact = (c, name) => cname(c) === name;
  const same = (c, name) => exact(c, name) || (cname(c) === DM && NDM.includes(name));
  const at = (c, where) => !where || LOC[where].includes(c.location);
  const cp = st => ({ ...st, picks: (st.picks || []).map(x => x.slice()), mats: (st.mats || []).map(x => ({ ...x })), opt: (st.opt || []).map(x => x.slice()) });
  const main = cp(move.main), trigs = move.trigs.map(t => ({ ...cp(t), used: false }));
  const acts = main.acts.slice();
  let cur = main, chain = {};
  const ex = { error: null, started: false };
  const fail = why => { ex.error = why; return null; };
  const idx = d => Number(BigInt(d || 0) & 0xFFFFFn), dcode = d => Number(BigInt(d || 0) >> 20n);
  const findTrig = c => trigs.find(t => !t.used && same(c, t.actor));
  const PRIO = ['Eternal Soul', "Magician's Salvation", 'Dark Magician', 'Dark Magic Talisman', 'The Gaze of Timaeus', 'Secrets of Dark Magic', 'Soul Servant', 'Dark Magical Circle', 'The Eye of Timaeus', 'Dark Magic Attack', 'Thousand Knives'];
  function takePicks(list, max, step) {
    const out = [], used = new Set();
    for (let k = 0; k < step.picks.length && out.length < max; k++) {
      const [name, where] = step.picks[k];
      let j = -1;
      if (name === '*best') {   // a blind look: take the most useful card offered
        let bi = 99; list.forEach((c, i) => { const p = PRIO.indexOf(cname(c)); if (!used.has(i) && c.controller === 0 && (p < 0 ? 50 : p) < bi) { bi = p < 0 ? 50 : p; j = i; } });
      } else if (name === '*') j = list.findIndex((c, i) => !used.has(i) && c.controller === 0 && at(c, where));
      else { const ok = f => (c, i) => !used.has(i) && c.controller === 0 && f(c, name) && at(c, where); j = list.findIndex(ok(exact)); if (j < 0) j = list.findIndex(ok(same)); }
      if (j >= 0) { used.add(j); out.push(j); step.picks.splice(k, 1); k--; }
    }
    return out;
  }
  function takeMat(list, step) {   // one material still needed, by name and place
    for (const f of [exact, same]) for (let a = 0; a < step.mats.length; a++) {
      const i = list.findIndex(c => f(c, step.mats[a].name) && at(c, step.mats[a].where));
      if (i >= 0) { step.mats.splice(a, 1); return i; }
    }
    for (let a = 0; a < step.mats.length; a++) { const i = list.findIndex(c => same(c, step.mats[a].name)); if (i >= 0) { step.mats.splice(a, 1); return i; } }
    return -1;
  }
  ex.answer = (m) => {
    if (!m || m.player !== 0) return null;
    const t = MT.get(m.type);
    if (t === 'select_idlecmd') {
      if (!acts.length) return null;
      const a = acts.shift(); ex.started = true; cur = main;
      const i = (m[a.key] || []).findIndex(c => exact(c, a.name) && at(c, a.loc) && (a.d == null || a.key !== 'activates' || idx(c.description) === a.d));
      if (i >= 0) return { type: R.SELECT_IDLECMD, action: { summons: A.SELECT_SUMMON, special_summons: A.SELECT_SPECIAL_SUMMON, activates: A.SELECT_ACTIVATE, spell_sets: A.SELECT_SPELL_SET, monster_sets: A.SELECT_MONSTER_SET }[a.key], index: i };
      ex.debug = `${a.key} ${a.name}@${a.loc} d=${a.d}; offered: ${(m[a.key] || []).map(c => cname(c) + '#' + idx(c.description) + '@' + c.location).join(', ')}`;
      return fail(`The engine wouldn’t let me do this: “${main.text}”`);
    }
    if (t === 'select_effectyn') { const tr = findTrig(m); if (tr) { tr.used = true; cur = tr; } return { type: R.SELECT_EFFECTYN, yes: !!tr }; }
    if (t === 'select_chain') {
      const cands = m.selects.map((c, i) => [i, findTrig(c)]).filter(x => x[1]);
      const pick = cands.find(x => !opt.last || x[1].actor !== opt.last) || cands[0];
      if (pick) { pick[1].used = true; cur = pick[1]; return { type: R.SELECT_CHAIN, index: pick[0] }; }
      return { type: R.SELECT_CHAIN, index: m.forced ? 0 : null };
    }
    if (t === 'select_yesno') return { type: R.SELECT_YESNO, yes: !cur.no };
    if (t === 'select_option') {
      for (const s of [cur, main]) for (const [name, k] of s.opt || []) {
        const i = m.options.findIndex(o => dcode(o) === api.ID[name] && idx(o) === k); if (i >= 0) return { type: R.SELECT_OPTION, index: i };
      }
      return m.options.length === 1 ? { type: R.SELECT_OPTION, index: 0 } : fail(`The engine asked a question I didn’t expect during “${cur.text}”.`);
    }
    if (t === 'select_card' || t === 'select_tribute') {
      const mask = () => m.selects.map((c, i) => pick.includes(i) ? { code: -1, location: -1, controller: -1 } : c);   // keeps the indexes lined up
      let pick = takePicks(m.selects, m.max, cur);
      if (pick.length < m.min) for (const s of [main, ...trigs]) { if (s === cur) continue; pick = pick.concat(takePicks(mask(), m.max - pick.length, s)); if (pick.length >= m.min) break; }
      while (pick.length < m.max && cur.mats.length) { const i = takeMat(mask(), cur); if (i < 0) break; pick.push(i); }   // materials can also come as a plain card choice
      if (pick.length < m.min) return fail(`The engine offered cards I didn’t plan for during “${cur.text}”.`);
      return { type: t === 'select_card' ? R.SELECT_CARD : R.SELECT_TRIBUTE, indicies: pick };
    }
    if (t === 'select_unselect_card') {
      const step = cur.mats.length ? cur : main;
      if (step.mats.length) { const i = takeMat(m.select_cards, step); if (i >= 0) return { type: R.SELECT_UNSELECT_CARD, index: i }; }
      const p = takePicks(m.select_cards, 1, cur);
      if (p.length) return { type: R.SELECT_UNSELECT_CARD, index: p[0] };
      if (m.can_finish) return { type: R.SELECT_UNSELECT_CARD, index: null };
      return fail(`The engine offered different materials for “${cur.text}”.`);
    }
    if (t === 'select_sum') {   // Ritual Tributes: the planned materials
      const step = cur.mats.length ? cur : main, out = [];
      const list = m.selects;
      for (;;) { const i = takeMat(list.map((c, k) => out.includes(k) ? { code: -1, location: -1 } : c), step); if (i < 0) break; out.push(i); }
      if (!out.length) return fail(`The engine offered different Ritual materials for “${cur.text}”.`);
      return { type: R.SELECT_SUM, indicies: out };
    }
    return null;   // zones, positions, card order: the app answers those itself
  };
  ex.onMessage = (m, t) => {
    if (t === 'chaining' && m.controller === 0) chain[m.chain_size] = cur;
    else if (t === 'chain_solving') { if (chain[m.chain_size]) cur = chain[m.chain_size]; }
    else if (t === 'chain_end') chain = {};
  };
  ex.check = () => {
    if (ex.error) return ex.error;
    if (acts.length) return `Not finished: “${main.text}”`;
    const miss = trigs.find(t => !t.used); if (miss) return `This trigger didn’t happen: “${miss.text}”`;
    return null;
  };
  ex.redo = !!move.main.redo;
  return ex;
}
return { parse, parseStep, make };
})();
if (typeof module !== 'undefined') module.exports = EX;
