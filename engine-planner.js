// Engine planner: finds a strong line for a deck by trying moves on the real rules engine.
// The duel is copied by snapshotting the engine's memory, so every line it finds is legal by definition.
// Used by decks without a hand-written solver (like Pure Elfnote). Gives the page the same SV/EX interface
// as the hand-written solvers, so Best play, Watch, Practice, Hand traps, Mistakes and the Match helper all work.
// Needs window.ENGINE (set up by index.html): { lib, h, mem, MT, R, A, L, POS, QF, nameOf, descText, cardType, firstFree }
const PLAN = (() => {
  const RS = { DESTROY: 0x1, MATERIAL: 0x8, COST: 0x80, DISCARD: 0x4000, FUSION: 0x40000, SYNCHRO: 0x80000, RITUAL: 0x100000, XYZ: 0x200000, DRAW: 0x2000000, LINK: 0x10000000 };
  const TY = { SPELL: 0x2, TRAP: 0x4, SYNCHRO: 0x2000, XYZ: 0x800000, LINK: 0x4000000, FUSION: 0x40 };
  const PROMPT = t => t && (t.startsWith('select_') || t.startsWith('sort_') || t.startsWith('announce_') || t === 'rock_paper_scissors');
  const KEEP = new Set(['move', 'draw', 'chaining', 'chain_solving', 'chain_end']);

  // ---------- memory snapshots (only the used part of memory is copied) ----------
  function snapper(mem) {
    const top = () => { const u = new Uint32Array(mem.buffer); let i = u.length - 1; while (i > 0 && !u[i]) i--; return i * 4; };
    let prefix = Math.min(mem.buffer.byteLength, (Math.ceil((top() + (1 << 20)) / 65536)) * 65536);
    const clean = () => {   // is everything just past the prefix still unused?
      const u = new Uint32Array(mem.buffer), a = prefix >> 2, b = Math.min(u.length, a + (1 << 16));
      for (let i = a; i < b; i++) if (u[i]) return false; return true;
    };
    return {
      take() {
        while (!clean() && prefix < mem.buffer.byteLength) prefix = Math.min(mem.buffer.byteLength, prefix + (1 << 20));
        return new Uint8Array(mem.buffer, 0, prefix).slice();
      },
      put(s) { const u = new Uint8Array(mem.buffer); u.set(s); if (prefix > s.length) u.fill(0, s.length, prefix); },
      get size() { return prefix; },
    };
  }

  // ---------- automatic answers: the same ones the page gives, so a plan replays exactly ----------
  function autos(E) {
    const { MT, R, POS } = E;
    const common = (m, t) => {
      if (t === 'select_disfield') return { type: R.SELECT_DISFIELD, places: E.firstFree(m) };
      if (t === 'select_position') { const p = m.positions; return { type: R.SELECT_POSITION, position: p & POS.FACEUP_ATTACK ? POS.FACEUP_ATTACK : p & POS.FACEUP_DEFENSE ? POS.FACEUP_DEFENSE : p & POS.FACEDOWN_DEFENSE ? POS.FACEDOWN_DEFENSE : POS.FACEDOWN_ATTACK }; }
      if (t === 'sort_card' || t === 'sort_chain') return { type: R.SORT_CARD, order: null };
      if (t === 'select_counter') { const cs = m.cards.map(() => 0); let left = m.count; m.cards.forEach((c, i) => { const k = Math.min(left, c.count); cs[i] = k; left -= k; }); return { type: R.SELECT_COUNTER, counters: cs }; }
      if (t === 'rock_paper_scissors') return { type: R.ROCK_PAPER_SCISSORS, value: 1 };
      return null;
    };
    return {
      own(m, chain) {
        const t = MT.get(m.type), c = common(m, t); if (c) return c;
        if (t === 'select_chain' && !m.selects.length && !m.forced) return { type: R.SELECT_CHAIN, index: null };
        if (t === 'select_chain' && !m.forced && !m.spe_count && chain === 0) return { type: R.SELECT_CHAIN, index: null };
        return null;
      },
      opp(m) {   // the stand-in opponent does nothing
        const t = MT.get(m.type), c = common(m, t); if (c) return c;
        switch (t) {
          case 'select_place': return { type: R.SELECT_PLACE, places: E.firstFree(m) };
          case 'select_chain': return { type: R.SELECT_CHAIN, index: m.forced ? 0 : null };
          case 'select_idlecmd': return { type: R.SELECT_IDLECMD, action: E.A.TO_EP, index: null };
          case 'select_battlecmd': return { type: R.SELECT_BATTLECMD, action: 3, index: null };
          case 'select_effectyn': return { type: R.SELECT_EFFECTYN, yes: false };
          case 'select_yesno': return { type: R.SELECT_YESNO, yes: false };
          case 'select_option': return { type: R.SELECT_OPTION, index: 0 };
          case 'select_card': return { type: R.SELECT_CARD, indicies: Array.from({ length: m.min }, (_, i) => i) };
          case 'select_tribute': return { type: R.SELECT_TRIBUTE, indicies: Array.from({ length: m.min }, (_, i) => i) };
          case 'select_unselect_card': return { type: R.SELECT_UNSELECT_CARD, index: m.can_finish || m.can_cancel ? null : 0 };
          case 'select_sum': return { type: R.SELECT_SUM, indicies: [0] };
          case 'announce_number': return { type: R.ANNOUNCE_NUMBER, value: 0 };
        }
        return null;
      },
    };
  }

  // ---------- describing a move in words ----------
  // Splits a move's messages by whose effect caused them (using the chain), and turns each part into short phrases.
  function describer(E) {
    const { L, MT, nameOf } = E;
    const WH = { [L.HAND]: 'hand', [L.DECK]: 'Deck', [L.GRAVE]: 'GY', [L.EXTRA]: 'Extra Deck', [L.REMOVED]: 'banishment', [L.MZONE]: 'field', [L.SZONE]: 'field' };
    const andList = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
    const kind = r => r & RS.SYNCHRO ? 'Synchro' : r & RS.XYZ ? 'Xyz' : r & RS.LINK ? 'Link' : r & RS.FUSION ? 'Fusion' : r & RS.RITUAL ? 'Ritual' : '';
    // returns [{ actor, controller, list }] — part 0 is the move itself (actor = self)
    return function parts(msgs, self, selfIsEffect) {
      const segs = [{ actor: self, controller: 0, out: [], banished: 0 }]; let cur = segs[0], links = [], mats = [], matKind = '', firstChain = true;
      const info = { zone: '', mats: '' };
      let resp = false;
      for (const m of msgs) {
        if (m.respond) { resp = true; continue; }
        const t = MT.get(m.type);
        if (t === 'chaining') {
          if (firstChain && selfIsEffect && m.code === self && m.chain_size === 1) { links[1] = segs[0]; firstChain = false; cur = segs[0]; continue; }
          firstChain = false;
          cur = { actor: m.code, controller: m.controller, out: [], banished: 0, resp }; resp = false; segs.push(cur); links[m.chain_size] = cur; continue;
        }
        if (t === 'chain_solving') { if (links[m.chain_size]) cur = links[m.chain_size]; continue; }
        if (t === 'chain_end') { links = []; continue; }
        if (t === 'draw') { if (m.player === 0) cur.out.push(`draw ${andList(m.drawn.map(d => nameOf(d.code)))}`); continue; }
        if (t !== 'move') continue;
        const n = nameOf(m.card), f = m.from.location, d = m.to.location, mine = m.to.controller === 0, your = mine ? 'your' : 'their';
        if (!m.card || f === d && f !== L.MZONE) continue;
        if (d === L.MZONE && f !== L.MZONE) {
          const zone = mine && m.to.sequence === 2 ? ' to the center zone' : '', def = m.to.position & 0xC ? ' in Defense Position' : '';
          const using = mats.length ? ` using ${andList(mats)}` : '', k = mats.length ? matKind : ''; mats = []; matKind = '';
          if (m.card === self && cur === segs[0] && !info.done) { info.zone = zone + def; info.mats = using; info.done = true; continue; }
          cur.out.push(k && f === L.EXTRA ? `${k} Summon ${n}${using}${zone}` : `Special Summon ${n} from ${your} ${WH[f] || 'field'}${zone}${def}`);
        } else if (d === L.MZONE) { if (mine && m.to.sequence === 2 && m.from.sequence !== 2) cur.out.push(`${n} moves to the center zone`); }
        else if (d === L.HAND) {
          if (f === L.DECK) cur.out.push(m.reason & RS.DRAW ? `draw ${n}` : `add ${n} from ${your} Deck to ${your} hand`);
          else if (f === L.MZONE || f === L.SZONE) cur.out.push(`return ${n} to ${m.from.controller === m.to.controller ? your : 'its owner’s'} hand`);
          else cur.out.push(`add ${n} from ${your} ${WH[f]} to ${your} hand`);
        } else if (d === L.GRAVE) {
          if (m.reason & RS.MATERIAL) { mats.push(n); matKind = kind(m.reason); continue; }
          if (f === L.DECK) cur.out.push(`send ${n} from ${your} Deck to the GY`);
          else if (f === L.HAND) cur.out.push(m.reason & RS.DISCARD ? `discard ${n}` : `send ${n} from ${your} hand to the GY`);
          else if (f === L.EXTRA) cur.out.push(`send ${n} from ${your} Extra Deck to the GY`);
          else cur.out.push(m.reason & RS.DESTROY ? `destroy ${n}` : `send ${n} to the GY`);
        } else if (d === L.SZONE) {
          if (m.card === self && cur === segs[0]) continue;
          cur.out.push(f === L.DECK ? `place ${n} from ${your} Deck face-up` : f === L.HAND ? `place ${n} from ${your} hand` : `place ${n} from ${your} ${WH[f]}`);
        } else if (d === L.REMOVED) {
          if (f === L.DECK && m.to.position & 0xA) { cur.banished++; continue; }   // face-down from the top of the Deck
          cur.out.push(`banish ${n}${f === L.GRAVE ? ` from ${your} GY` : f === L.HAND ? ` from ${your} hand` : ''}`);
        } else if (d === L.EXTRA) cur.out.push(m.to.position & 0x5 ? `${n} goes face-up to ${your} Extra Deck` : `return ${n} to ${your} Extra Deck`);
        else if (d === L.DECK) cur.out.push(`shuffle ${n} into ${your} Deck`);
      }
      return { info, segs: segs.map(s => ({ actor: s.actor, controller: s.controller, resp: s.resp, list: [...(s.banished ? [`banish the top ${s.banished} card${s.banished > 1 ? 's' : ''} of your Deck face-down`] : []), ...new Set(s.out)] })) };
    };
  }
  const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const join = list => list.length > 6 ? list.slice(0, 6).join(', then ') + ', and more' : list.join(', then ');

  // ---------- the search ----------
  function engine(E, P, opt = {}) {
    const { lib, MT, R, A, L, nameOf } = E, h = E.h;
    const au = autos(E), phrases = describer(E), snap = snapper(E.mem);
    const t0 = performance.now(), BUDGET = opt.ms || 4000; let nodes = 0;
    const timeUp = () => performance.now() - t0 > BUDGET;
    const query = (p, loc) => lib.duelQueryLocation(h, { controller: p, location: loc, flags: E.QF });
    const HT = new Set(P.handTraps || []);   // hand traps are kept for the opponent's turn
    const skip = (n, key, c) => HT.has(n) || !!(P.skip && P.skip(n, key, c));
    // run the engine until it needs one of our real decisions; st collects the answers and the messages
    function runTo(st) {
      for (let g = 0; g < 3000; g++) {
        const r = lib.duelProcess(h); let last = null;
        for (const m of lib.duelGetMessage(h)) {
          const t = MT.get(m.type);
          if (t === 'retry') return 'stuck';
          if (t === 'win') return 'end';
          if (t === 'chaining') st.chain++; else if (t === 'chain_end') st.chain = 0;
          if (KEEP.has(t)) st.msgs.push(m);
          if (PROMPT(t)) last = m;
        }
        if (r === 0) return 'end';
        if (r === 2) continue;
        if (!last) return 'stuck';
        st.m = last;
        if (last.player !== 0) { const a = au.opp(last); if (!a) return 'stuck'; st.all.push(a); lib.duelSetResponse(h, a); continue; }
        const t = MT.get(last.type);
        if (t === 'select_idlecmd') return 'idle';
        if (t === 'select_battlecmd') return 'stuck';
        const a = au.own(last, st.chain);
        if (a) { st.entries.push({ r: a, t, auto: 1 }); st.all.push(a); lib.duelSetResponse(h, a); continue; }
        return 'decide';
      }
      return 'stuck';
    }
    const cardKey = c => nameOf(c.code) + '@' + c.controller + '/' + c.location + (c.location & (L.MZONE | L.SZONE) ? '/' + c.sequence : '');
    // the answers worth trying at one of our questions
    function choices(m) {
      const t = MT.get(m.type);
      if (t === 'select_card' || t === 'select_tribute') {
        const RT = t === 'select_card' ? R.SELECT_CARD : R.SELECT_TRIBUTE;
        const seen = new Map(); m.selects.forEach((c, i) => { const k = cardKey(c); if (!seen.has(k)) seen.set(k, i); });
        if (m.min <= 1) return [...seen.values()].slice(0, 8).map(i => ({ r: { type: RT, indicies: [i] } }));
        const out = [], idx = [...seen.values()].length >= m.min ? [...seen.values()] : m.selects.map((c, i) => i);
        const comb = (s, acc) => { if (out.length >= 6) return; if (acc.length === m.min) { out.push({ r: { type: RT, indicies: acc.slice() } }); return; } for (let i = s; i < idx.length; i++) comb(i + 1, acc.concat(idx[i])); };
        comb(0, []); return out;
      }
      if (t === 'select_unselect_card') {
        const seen = new Map(); m.select_cards.forEach((c, i) => { const k = cardKey(c); if (!seen.has(k)) seen.set(k, i); });
        const out = [...seen.values()].slice(0, 6).map(i => ({ r: { type: R.SELECT_UNSELECT_CARD, index: i } }));
        if (m.can_finish && (m.unselect_cards || []).length) out.push({ r: { type: R.SELECT_UNSELECT_CARD, index: null } });
        return out.length ? out : [{ r: { type: R.SELECT_UNSELECT_CARD, index: null } }];
      }
      if (t === 'select_option') return m.options.map((o, i) => ({ r: { type: R.SELECT_OPTION, index: i } }));
      if (t === 'select_effectyn') return skip(nameOf(m.code), 'trigger', m) ? [{ r: { type: R.SELECT_EFFECTYN, yes: false } }] : [{ r: { type: R.SELECT_EFFECTYN, yes: true } }, { r: { type: R.SELECT_EFFECTYN, yes: false } }];
      if (t === 'select_yesno') return [{ r: { type: R.SELECT_YESNO, yes: true } }, { r: { type: R.SELECT_YESNO, yes: false } }];
      if (t === 'select_chain') {
        const seen = new Map(); m.selects.forEach((c, i) => { const k = c.code + ':' + c.description; if (!seen.has(k) && !skip(nameOf(c.code), 'chain', c)) seen.set(k, i); });
        const out = [...seen.values()].slice(0, 4).map(i => ({ r: { type: R.SELECT_CHAIN, index: i } }));
        if (!m.forced) (m.spe_count ? out.push : out.unshift).call(out, { r: { type: R.SELECT_CHAIN, index: null } });   // responding with a Quick Effect: try not responding first
        return out;
      }
      if (t === 'select_place') {
        if ((m.count || 1) > 1) return [{ r: { type: R.SELECT_PLACE, places: E.firstFree(m) } }];
        const own = b => !(m.field_mask & (1 << b));
        const pick = b => ({ r: { type: R.SELECT_PLACE, places: [{ player: m.player, location: b < 8 ? L.MZONE : L.SZONE, sequence: b < 8 ? b : b - 8 }] } });
        const mz = [0, 1, 2, 3, 4, 5, 6].filter(own);
        if (mz.length) {   // the center zone, and one other zone (an Extra Monster Zone if it's free)
          const c = []; if (mz.includes(2)) c.push(2);
          const o = mz.find(b => b >= 5) ?? mz.find(b => b !== 2); if (o != null) c.push(o);
          return c.map(pick);
        }
        const sz = [8, 9, 10, 11, 12, 13].filter(own); if (sz.length) return [pick(sz.includes(10) ? 10 : sz[0])];
        return [{ r: { type: R.SELECT_PLACE, places: E.firstFree(m) } }];
      }
      if (t === 'select_sum') {
        const out = [], sel = m.selects, need = m.amount, must = (m.must_selects || []).reduce((a, c) => a + (c.amount & 0xffff), 0);
        const go = (i, acc, sum) => { if (out.length >= 4) return; if (sum === need - must && acc.length) { out.push({ r: { type: R.SELECT_SUM, indicies: acc.slice() } }); return; } if (i >= sel.length || sum > need) return; go(i + 1, acc.concat(i), sum + (sel[i].amount & 0xffff)); go(i + 1, acc, sum); };
        go(0, [], 0); return out;
      }
      if (t === 'announce_number') return [{ r: { type: R.ANNOUNCE_NUMBER, value: 0 } }];
      return [];
    }
    // every way to finish the current move, up to `cap`: each one ends at our next Main Phase question
    // every way to finish the current move: each one ends at our next Main Phase question, where onLeaf looks at it
    function leaves(st, onLeaf, cap) {
      const cs = choices(st.m); if (!cs.length) return;
      const t = MT.get(st.m.type);
      const go = c => { const s2 = { m: null, entries: st.entries.concat([{ r: c.r, t }]), all: st.all.concat([c.r]), msgs: st.msgs.slice(), chain: st.chain };
        if (t === 'select_chain' && c.r.index != null && st.chain > 0) s2.msgs.push({ respond: 1 });   // a Quick Effect in response to the chain
        nodes++; lib.duelSetResponse(h, c.r); const x = runTo(s2);
        if (x === 'idle') onLeaf(s2); else if (x === 'decide') leaves(s2, onLeaf, cap); };
      if (cs.length === 1) return go(cs[0]);   // no real choice: no need to copy the duel
      const base = snap.take();
      for (let i = 0; i < cs.length; i++) {
        if (cap.n <= 0 || timeUp()) return;
        if (i) snap.put(base);
        go(cs[i]);
      }
    }
    // our Main Phase moves
    function idleActions(m) {
      const out = [], LOCN = { [L.HAND]: 'hand', [L.GRAVE]: 'GY', [L.REMOVED]: 'banishment', [L.EXTRA]: 'Extra Deck' };
      const sz = query(0, L.SZONE);
      const add = (key, act, verb) => (m[key] || []).forEach((c, i) => {
        const n = nameOf(c.code); if (skip(n, key, c)) return;
        out.push({ label: verb(n, c), code: c.code, name: n, key, effect: key === 'activates', r: { type: R.SELECT_IDLECMD, action: act, index: i } });
      });
      add('summons', A.SELECT_SUMMON, n => `Normal Summon ${n}`);
      add('special_summons', A.SELECT_SPECIAL_SUMMON, (n, c) => {
        if (c.location !== L.EXTRA) return `Special Summon ${n} from your ${LOCN[c.location] || 'hand'}`;
        const ty = E.cardType(c.code); return `${ty & TY.SYNCHRO ? 'Synchro' : ty & TY.XYZ ? 'Xyz' : ty & TY.LINK ? 'Link' : ty & TY.FUSION ? 'Fusion' : 'Special'} Summon ${n}`;
      });
      add('activates', A.SELECT_ACTIVATE, (n, c) => {
        const ty = E.cardType(c.code), st = ty & (TY.SPELL | TY.TRAP);
        if (st && c.location === L.HAND) return `Activate ${n}`;
        if (ty & 0x1000000 && c.location === L.HAND && /Pendulum/.test(E.descText(c.description) || '')) return `Place ${n} in your Pendulum Zone`;
        if (st && c.location === L.SZONE && sz[c.sequence] && !(sz[c.sequence].position & 5)) return `Activate your Set ${n}`;
        return `Use ${n}’s effect${c.location === L.HAND ? ' from your hand' : c.location === L.GRAVE ? ' in your GY' : c.location === L.REMOVED ? ' while banished' : ''}`;
      });
      return out;
    }
    // a finished move as the coach shows it: the main step plus the effects it set off
    function moveOf(a, lf) {
      const p = phrases(lf.msgs, a.code, a.effect);
      const label = a.label + p.info.mats + p.info.zone, main0 = p.segs[0].list;
      const main = { text: main0.length ? `${label}: ${join(main0)}.` : `${label}.`, short: label + '.', acts: [{ key: a.key, name: a.name }] };
      const trigs = p.segs.slice(1).filter(x => x.controller === 0).map(x => {
        const n = nameOf(x.actor);
        if (x.resp) return { actor: n, text: `In response, use ${n}’s effect${x.list.length ? `: ${join(x.list)}` : ''}.` };
        return { actor: n, text: x.list.length ? `${n}’s effect: ${join(x.list)}.` : `Use ${n}’s effect.` };
      });
      return { main, trigs, dec: lf.entries.filter(e => !e.auto).map(e => ({ r: e.r, t: e.t })) };
    }
    const memo = () => { const c = {}; return (p, loc) => c[p + ':' + loc] || (c[p + ':' + loc] = query(p, loc)); };
    function keyOf(q) {
      const nm = (a, seq) => a.map(x => x && x.code ? nameOf(x.code) + (seq ? ':' + (x.position || 0) : '') : '-');
      return [nm(q(0, L.HAND)).sort().join(','), nm(q(0, L.MZONE), 1).join(','), nm(q(0, L.SZONE), 1).join(','), nm(q(0, L.GRAVE)).sort().join(','),
        lib.duelQueryCount(h, 0, L.REMOVED), lib.duelQueryCount(h, 0, L.EXTRA), lib.duelQueryCount(h, 0, L.DECK), nm(q(1, L.MZONE), 1).join(',')].join('|');
    }
    function boardOf(q) {
      const mon = q(0, L.MZONE).filter(x => x && x.code && x.position & 5).map(x => nameOf(x.code));
      const st = q(0, L.SZONE).filter(x => x && x.code && x.position & 5).map(x => nameOf(x.code));
      const sets = q(0, L.SZONE).filter(x => x && x.code && !(x.position & 5)).map(x => nameOf(x.code));
      const hand = q(0, L.HAND).filter(x => x && x.code).map(x => nameOf(x.code));
      return { board: mon.concat(st), sets, hand };
    }

    // replay a move's answers from its parent's copy, then copy the result (only done for moves that stay in the beam)
    function materialize(n) {
      if (n.snap) return true;
      if (!materialize(n.parent)) return false;
      snap.put(n.parent.snap);
      for (const r of n.path) { lib.duelSetResponse(h, r); for (let g = 0; g < 3000; g++) { const x = lib.duelProcess(h); lib.duelGetMessage(h); if (x !== 2) break; } }
      n.snap = snap.take(); return true;
    }
    const mobility = m => ['summons', 'special_summons', 'activates'].reduce((a, k) => a + (m[k] || []).filter(c => !skip(nameOf(c.code), k, c)).length, 0);
    function beamSearch(prompt, root, o, until) {
      const q0 = memo();
      const W = o.width || 6, LEAF = o.leafCap || 10, DEPTH = o.depth || 24, MOB = o.mobility ?? 0.3, stop = () => performance.now() > until;
      let beam = [{ snap: root, m: prompt, moves: [], score: P.evalBoard(q0, prompt, E), out: boardOf(q0) }];
      let best = beam[0]; const seen = new Set([keyOf(q0)]);
      for (let d = 0; d < DEPTH && beam.length && !stop(); d++) {
        const next = [];
        for (const node of beam) {
          if (!materialize(node)) continue;
          for (const a of idleActions(node.m)) {
            if (stop()) break;
            snap.put(node.snap); nodes++;
            const st = { m: node.m, entries: [{ r: a.r, t: 'select_idlecmd' }], all: [a.r], msgs: [], chain: 0 };
            const cap = { n: LEAF };
            const onLeaf = lf => {
              cap.n--;
              const q = memo(), key = keyOf(q); if (seen.has(key)) return; seen.add(key);
              const score = P.evalBoard(q, lf.m, E);
              const child = { parent: node, path: lf.all, m: lf.m, moves: node.moves.concat([moveOf(a, lf)]), score, rank: score + MOB * mobility(lf.m), out: boardOf(q) };
              next.push(child);
              if (score > best.score + 1e-9 || score > best.score - 1e-9 && child.moves.length < best.moves.length) best = child;
            };
            lib.duelSetResponse(h, a.r);
            const x = runTo(st);
            if (x === 'idle') onLeaf(st); else if (x === 'decide') leaves(st, onLeaf, cap);
          }
        }
        next.sort((x, y) => y.rank - x.rank);
        beam = next.slice(0, W);
      }
      return best;
    }
    // a narrow search first (quick, finishes), then a wider one with the time left; keep the better line
    function plan(prompt) {
      const root = snap.take(), passes = opt.passes || [{ width: 4, leafCap: 10, mobility: 0.3, share: 0.45 }, { width: 10, leafCap: 6, mobility: 0.5, share: 1 }];
      let best = null;
      for (const o of passes) {
        const left = t0 + BUDGET - performance.now(); if (left < 200) break;
        const b = beamSearch(prompt, root, o, performance.now() + left * o.share);
        if (!best || b.score > best.score + 1e-9 || b.score > best.score - 1e-9 && b.moves.length < best.moves.length) best = b;
      }
      snap.put(root);   // leave the duel exactly as it was
      return { moves: best.moves, score: best.score, nodes, ms: Math.round(performance.now() - t0), complete: !timeUp(), ...best.out };
    }
    // each Main Phase move, played with the first answer to every question (for Practice's wrong answers)
    function preview(prompt) {
      const root = snap.take(), out = [];
      for (const a of idleActions(prompt)) {
        snap.put(root);
        const st = { m: prompt, entries: [{ r: a.r, t: 'select_idlecmd' }], all: [a.r], msgs: [], chain: 0 };
        lib.duelSetResponse(h, a.r);
        let x = runTo(st);
        for (let g = 0; x === 'decide' && g < 40; g++) { const c = choices(st.m)[0]; if (!c) break; st.entries.push({ r: c.r, t: MT.get(st.m.type) }); st.all.push(c.r); lib.duelSetResponse(h, c.r); x = runTo(st); }
        if (x === 'idle') out.push(moveOf(a, st));
      }
      snap.put(root);
      return out;
    }
    return { plan, preview, get nodes() { return nodes; } };
  }

  // ---------- Watch/Practice/Match: a planned move's answers, given back in order ----------
  // If the duel goes a different way (the opponent negated something), the rest of the move gets plain default answers;
  // the page then works out a new plan from the real board.
  function make(mv, api) {
    const q = (mv.dec || []).slice(), { MT, R } = api;
    const ex = { error: null, started: false, place: true, off: false };
    const fallback = (m, t) => {
      switch (t) {
        case 'select_chain': return { type: R.SELECT_CHAIN, index: m.forced ? 0 : null };
        case 'select_effectyn': return { type: R.SELECT_EFFECTYN, yes: true };
        case 'select_yesno': return { type: R.SELECT_YESNO, yes: true };
        case 'select_option': return { type: R.SELECT_OPTION, index: 0 };
        case 'select_card': return { type: R.SELECT_CARD, indicies: Array.from({ length: Math.max(1, m.min) }, (_, i) => i) };
        case 'select_tribute': return { type: R.SELECT_TRIBUTE, indicies: Array.from({ length: Math.max(1, m.min) }, (_, i) => i) };
        case 'select_unselect_card': return { type: R.SELECT_UNSELECT_CARD, index: m.can_finish || m.can_cancel ? null : 0 };
        case 'select_place': return api.firstFree ? { type: R.SELECT_PLACE, places: api.firstFree(m) } : null;
        case 'select_sum': return { type: R.SELECT_SUM, indicies: [0] };
        case 'announce_number': return { type: R.ANNOUNCE_NUMBER, value: 0 };
      }
      return null;
    };
    ex.answer = m => {
      if (!m || m.player !== 0) return null;
      const t = MT.get(m.type);
      if (t === 'select_idlecmd') { if (ex.started) return null; ex.started = true; return q.length && q[0].t === t ? q.shift().r : null; }
      if (!ex.off && q.length && q[0].t === t) return q.shift().r;
      if (!ex.off) { ex.off = true; ex.error = `The engine went a different way during “${mv.main.text}”.`; ex.debug = `wanted ${q.length ? q[0].t : 'nothing'}, got ${t}`; }
      return fallback(m, t);
    };
    ex.onMessage = () => {};
    ex.check = () => ex.error || (q.length ? `The engine went a different way during “${mv.main.text}”.` : null);
    return ex;
  }

  // ---------- the SV/EX interface the page's coach uses ----------
  const BYTEXT = new Map(), PREVIEW = new Map();   // planned moves by their text; Practice's other choices kept apart
  const remember = (moves, map = BYTEXT) => moves.forEach(m => map.set(m.main.text, m));
  const sv = {
    solveMix(start, opt) {
      const E = window.ENGINE, P = PACK;
      const r = engine(E, P, opt).plan(start.prompt);
      remember(r.moves);
      const notes = [];
      const keep = r.hand.filter(n => P.handTraps && P.handTraps.includes(n));
      if (keep.length) notes.push(`Kept in hand for your opponent’s turn: ${keep.join(', ')}.`);
      return { steps: r.moves.map(m => m.main.text), moves: r.moves, board: r.board, sets: r.sets, notes, nodes: r.nodes, complete: false, score: r.score };
    },
    moves(start) {
      const E = window.ENGINE, mv = engine(E, PACK, {}).preview(start.prompt);
      remember(mv, PREVIEW);
      return mv.map(m => ({ steps: [m.main.text] }));
    },
    finish(x) { return x; },
  };
  const ex = {
    parse(line) {
      const moves = [];
      for (const t of line) { const m = BYTEXT.get(t); if (!m) return { error: 'That line is out of date. Tap Best play again.' }; moves.push(m); }
      return { moves };
    },
    parseStep(t) { const m = BYTEXT.get(t) || PREVIEW.get(t); return m ? { trig: false, redo: false, sub: m.trigs.map(x => x.text) } : null; },
    make,
    save(moves) { return moves.map(m => ({ main: m.main, trigs: m.trigs, dec: m.dec })); },   // for 📒 Mistakes, which outlive the page
    load(a) { remember(a); return { moves: a }; },
  };
  return { engine, make, sv, ex, snapper };
})();
if (typeof module !== 'undefined') module.exports = PLAN;
else { var SV = PLAN.sv, EX = PLAN.ex; }
