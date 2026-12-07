// Dark Magician deck pack: what the simulator needs to know that is special to this deck.
// S is the simulator's helper object: S.G (the duel), S.qloc, S.nameOf, S.L, S.POS, S.ID, S.CARD.
var PACK = (() => {
  const NDM = ['Dark Magician the Dragon Knight', 'Dark Magician of Destruction'];   // their name is "Dark Magician" on the field and in the GY
  const dmState = G => G.dm || (G.dm = { sa: 0, lock: [], top: [], solving: null });
  const idx = d => Number(BigInt(d || 0) & 0xFFFFFn);
  // which once-per-turn effect an activation uses up
  function flag(n, i, m, S) {
    const onField = [S.L.SZONE, 0x100].includes(m.location) || m.triggering_location === S.L.SZONE;
    switch (n) {
      case "Magician's Rod": return i === 0 ? 'rod' : null;
      case "Magicians' Souls": return i === 0 ? 'soulsH' : i === 1 ? 'soulsD' : null;
      case 'Timaeus the United Dragon': return i === 0 ? 'timS' : i === 1 ? 'timF' : null;
      case 'Illusion of Chaos': return m.triggering_location === S.L.HAND ? 'iocR' : null;
      case 'The Eye of Timaeus': return 'eye';
      case 'The Gaze of Timaeus': return 'gaze';
      case 'Magicalized Fusion': return 'magi';
      case "Magician's Salvation": return i === 1 ? 'salv' : 'salvA';
      case 'Dark Magical Circle': return i === 1 ? null : 'circ';
      case 'Soul Servant': return m.triggering_location === S.L.GRAVE ? 'servD' : null;
      case 'Master of Chaos': return i === 0 ? 'moc' : null;
      case 'Miasma Necromancer': return i === 0 ? 'mia' : i === 1 ? 'mia2' : null;
    }
    return null;
  }
  return {
    id: 'dm', name: 'Dark Magician', lines: null,
    extraMain: true,
    solveOpt: { cap: 60000, ms: 3500 },   // Fusions go in the Main Monster Zones, keeping the Extra Monster Zone free for Miasma Necromancer
    onChaining(m, S) {
      if (m.controller !== 0) return;
      const G = S.G, n = S.nameOf(m.code), i = idx(m.description), D = dmState(G);
      const f = flag(n, i, m, S); if (f) G.used[f] = 1;
      const c = S.CARD[m.code]; if (c && c.e.type & 2) D.sa = 1;   // a Spell Card or effect was activated this turn
    },
    onMessage(m, t, S) {
      const G = S.G, D = dmState(G);
      if (t === 'new_turn') { D.sa = 0; D.lock = []; }
      else if (t === 'shuffle_deck' && m.player === 0) D.top = [];
      else if (t === 'draw' && m.player === 0) m.drawn.forEach(() => D.top.shift());
      else if (t === 'chain_solving') D.solving = (G.links || [])[m.chain_size - 1] || null;
      else if (t === 'chain_solved') D.solving = null;
      else if (t === 'spsummoning' && m.controller === 0 && S.nameOf(m.code) === 'Dark Magician of Destruction') G.used.dmod = 1;
      else if (t === 'move') {
        const L = S.L, c = m.card, f = m.from.location, to = m.to.location;
        if (m.to.controller === 0 && to === L.DECK && f !== L.DECK) D.top.unshift(S.nameOf(c));   // put on top of the Deck (a shuffle forgets it)
        if (m.from.controller === 0 && f === L.DECK && to !== L.DECK) { const k = D.top.indexOf(S.nameOf(c)); if (k >= 0) D.top.splice(k, 1); }
        if (m.from.controller === 0 && f === L.GRAVE && to === L.HAND && D.solving && S.nameOf(D.solving.code) === 'Miasma Necromancer') D.lock.push(S.nameOf(c));
      }
    },
    sameName: (code, name, S) => S.nameOf(code) === name || (S.nameOf(code) === 'Dark Magician' && NDM.includes(name)),
    solverState(S) {
      const G = S.G, L = S.L, POS = S.POS, qloc = S.qloc, nameOf = S.nameOf, D = dmState(G);
      const all = loc => qloc(0, loc).filter(q => q && q.code);
      const known = n => SV.C[n] != null;
      const s = { h: all(L.HAND).map(q => nameOf(q.code)).filter(known).sort(), d: {}, top: D.top.filter(known), g: [], b: all(L.REMOVED).map(q => nameOf(q.code)).filter(known), m: [], st: [], fz: null, x: {},
        ns: G.ns ? 1 : 0, xns: 0, lp: G.lp[0], sa: D.sa ? 1 : 0, o: { ...G.used }, lock: D.lock.slice(), steps: [] };
      Object.keys(SV.DECK).forEach(n => s.d[n] = 0); Object.keys(SV.EXTRA).forEach(n => s.x[n] = 0);
      all(L.DECK).forEach(q => { const n = nameOf(q.code); if (n in s.d) s.d[n]++; });
      // known cards on top are still counted in the Deck by the solver? no: it keeps them apart
      s.top.forEach(n => { if (s.d[n] > 0) s.d[n]--; });
      all(L.EXTRA).forEach(q => { const n = nameOf(q.code); if (n in s.x) s.x[n]++; });
      const EXR = n => { const k = SV.C[n]; return k && (k[3] === 'x' || k[3] === 'l' || k[3] === 'r'); };
      // in the GY, Extra Deck and Ritual Monsters that were properly summoned can be revived ("~")
      all(L.GRAVE).forEach(q => { const n = realName(q, S); if (!known(n)) return; s.g.push(EXR(n) && (q.status & 0x8) && !['Dark Magician of Destruction', 'Quintet Magician'].includes(n) ? '~' + n : n); });   // those two can never be revived
      qloc(0, L.MZONE).forEach((q, i) => { if (!q || !q.code) return; const n = realName(q, S); if (!known(n)) return;
        s.m.push({ n, z: i >= 5 ? 'e' : 'm', p: (q.status & 0x8) ? 1 : 0, dn: q.position & POS.FACEDOWN ? 1 : 0, gz: 0 }); });
      // a monster negated by Impermanence/Veiler can't use its effects on the field this turn
      const NEGF = { 'Timaeus the United Dragon': ['timF'], "Magicians' Souls": ['soulsD'], 'Miasma Necromancer': ['mia2'] };
      qloc(0, L.MZONE).forEach(q => { if (q && q.code && (q.status & 1) && !(q.position & POS.FACEDOWN)) (NEGF[nameOf(q.code)] || []).forEach(f => s.o[f] = 1); });
      qloc(0, L.SZONE).forEach((q, i) => { if (!q || !q.code) return; const n = nameOf(q.code); if (!known(n)) return;
        if (i === 5) { if (!(q.position & POS.FACEDOWN)) s.fz = n; } else if (i < 5) s.st.push({ n, set: q.position & POS.FACEDOWN ? 1 : 0 }); });
      return s;
    },
    linesKey: () => null,
    // the real name of a card the engine offers in a prompt (it gives its location, so look it up)
    cardName(c, S) { const n = S.nameOf(c.code); if (n !== 'Dark Magician') return n; const q = (S.qloc(c.controller, c.location) || [])[c.sequence]; return q ? byStats(q) : n; },
    replay: (start, steps) => SV.replay(start, steps),
  };
  // Dragon Knight and Destruction show as "Dark Magician" on the field and in the GY: tell them apart by their own Level and base ATK
  function byStats(q) { if (!q || q.level !== 8) return 'Dark Magician'; const atk = q.baseAttack != null ? q.baseAttack : q.attack; return atk === 3000 ? 'Dark Magician the Dragon Knight' : atk === 2800 ? 'Dark Magician of Destruction' : 'Dark Magician'; }
  function realName(q, S) { const n = S.nameOf(q.code); return n === 'Dark Magician' ? byStats(q) : n; }
})();
