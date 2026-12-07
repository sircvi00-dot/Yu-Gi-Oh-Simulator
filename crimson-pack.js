// Crimson Powerforce deck pack: everything the simulator needs to know that is special to this deck.
// S is the simulator's helper object: S.G (the duel), S.qloc, S.nameOf, S.L, S.POS, S.ID.
var PACK = (() => {
  // which once-per-turn effect each activation uses up, by card and effect text number
  const USEMAP = { 'Soul Resonator': { 0: 'soul1' }, 'Crimson Resonator': { 0: 'crim1', 1: 'crim2' }, 'Red Lotus King, Flame Crime': { 0: 'lotus1', 2: 'lotus3' },
    'Bone Archfiend': { 0: 'bone1', 1: 'bone2' }, 'Crimson Gaia': { 0: 'gaia' }, 'Hot Red Dragon Archfiend Bane': { 0: 'bane' }, 'Vision Resonator': { 1: 'vision2' },
    'Scarred Dragon Archfiend': { 0: 'scar' }, 'Red Rising Dragon': { 1: 'rrd2' } };
  // a monster negated by Impermanence/Veiler can't use its effects on the field this turn
  const NEGF = { 'Crimson Resonator': ['crim2'], 'Bone Archfiend': ['bone2'], 'Hot Red Dragon Archfiend Bane': ['bane'] };
  const DEAD = ['Fiendish Golem', 'Red Zone', 'Fiendish Chain', 'Absolute Powerforce'];   // cards that don't change the opening line
  return {
    id: 'crimson', name: 'Crimson Powerforce', lines: 'crimson-lines.json',
    testName: 'the Soul Resonator combo',
    onChaining(m, S) {
      const n = S.nameOf(m.code), i = Number(BigInt(m.description || 0) & 0xFFFFFn), G = S.G;
      const f = USEMAP[n] && USEMAP[n][i]; if (f) G.used[f] = 1;
      if (n === 'Resonator Command') G.used.command = 1;
      if (n === 'Red Reign' && m.triggering_location === S.L.GRAVE) G.used.reign = 1;
    },
    onMove(m, S) {
      const G = S.G, L = S.L, c = m.card, f = m.from.location, to = m.to.location;
      if (m.from.controller === 0 && f === L.GRAVE && to === L.REMOVED && c === S.ID['Soul Resonator'] && G.tp === 0) G.used.soul2 = 1;
      if (m.to.controller === 0 && f === L.HAND && to === L.MZONE && G.chain === 0) { if (c === S.ID['Synkron Resonator']) G.used.ssSynk = 1; if (c === S.ID['Vision Resonator']) G.used.ssVis = 1; }
    },
    // Scarred Dragon Archfiend's name is Red Dragon Archfiend on the field and in the GY
    sameName: (code, name, S) => S.nameOf(code) === name || (name === 'Scarred Dragon Archfiend' && S.nameOf(code) === 'Red Dragon Archfiend'),
    solverState(S) {
      const G = S.G, L = S.L, POS = S.POS, qloc = S.qloc, nameOf = S.nameOf;
      const names = (loc) => qloc(0, loc).filter(q => q && q.code).map(q => nameOf(q.code)).filter(n => SV.C[n]);
      const s = { h: names(L.HAND), d: {}, g: [], b: names(L.REMOVED), m: [], st: [], fs: null, x: {}, ns: G.ns, o: { ...G.used }, steps: [] };
      names(L.DECK).forEach(n => s.d[n] = (s.d[n] || 0) + 1);
      names(L.EXTRA).forEach(n => s.x[n] = (s.x[n] || 0) + 1);
      const seen = {};
      qloc(0, L.GRAVE).forEach(q => { if (!q || !q.code) return; const n = nameOf(q.code); if (!SV.C[n]) return; const k = seen[q.code] = (seen[q.code] || 0) + 1; const t = (G.gyIn[q.code] || [])[k - 1]; s.g.push((t != null && t < G.turn ? '~' : '') + n); });
      qloc(0, L.MZONE).forEach((q, i) => { if (!q || !q.code || q.position & POS.FACEDOWN) return; const n = nameOf(q.code); if (SV.C[n]) s.m.push({ n, lv: q.level || SV.C[n][0], z: i >= 5 ? 1 : 0 }); });
      qloc(0, L.SZONE).forEach((q, i) => { if (!q || !q.code) return; const n = nameOf(q.code); if (!SV.C[n]) return; if (n === 'Crimson Gaia' && !(q.position & POS.FACEDOWN)) s.fs = n; else if (i < 5) s.st.push(n); });
      qloc(0, L.MZONE).forEach(q => { if (q && q.code && (q.status & 1) && !(q.position & POS.FACEDOWN)) (NEGF[nameOf(q.code)] || []).forEach(f => s.o[f] = 1); });
      const ord = (o, ref) => { const r = {}; Object.keys(ref).forEach(n => { if (o[n] != null) r[n] = o[n]; }); return r; };
      s.d = ord(s.d, SV.DECK); s.x = ord(s.x, SV.EXTRA);
      return s;
    },
    // saved opening lines are stored by the cards that matter
    linesKey: (start, Lj) => start.h.length <= 5 ? start.h.filter(n => !DEAD.includes(n)).sort().map(n => Lj.names.indexOf(n)).join('.') : null,
    // walk a saved line through the solver so it's checked against the real hand
    replay(start, steps) {
      const norm = t => DEAD.reduce((x, n) => x.split(n).join('#'), t);
      let st = start, i = 0;
      while (i < steps.length) {
        const ms = SV.moves(st), n0 = st.steps.length;
        const fits = (m, f) => { const add = m.steps.slice(n0); return add.length && add.every((t, j) => f(t) === f(steps[i + j] || '')); };
        const pickBest = f => ms.filter(m => fits(m, f)).sort((a, b) => b.steps.length - a.steps.length)[0];
        const hit = pickBest(x => x) || pickBest(norm);
        if (!hit) return null; i += hit.steps.length - n0; st = hit;
      }
      return st;
    },
    testOk: names => names.includes('Red Nova Dragon') && names.includes('Hot Red Dragon Archfiend Abyss'),
  };
})();
