// Going second: your opponent's end board is already on the field, their turn passes, and you play turn 2.
// "Fights back": the opponent uses the cards listed in the board's `uses` at the first moment their rule allows.
// Works in the page (classic script → window.SECOND) and in Node tests (globalThis.SECOND).
(function () {
  const EXTRA_TYPES = 0x40 | 0x2000 | 0x800000 | 0x4000000;   // Fusion, Synchro, Xyz, Link
  const SECOND = {
    // put the board on the field before the duel starts (team 1 = your opponent)
    place(lib, h, board, ID, L, POS) {
      for (const x of board.mon) lib.duelNewCard(h, { team: 1, duelist: 0, code: ID[x.name], controller: 1, location: L.MZONE, sequence: x.seq, position: x.def ? POS.FACEUP_DEFENSE : POS.FACEUP_ATTACK });
      for (const x of board.st) lib.duelNewCard(h, { team: 1, duelist: 0, code: ID[x.name], controller: 1, location: L.SZONE, sequence: x.seq, position: x.up ? POS.FACEUP_ATTACK : POS.FACEDOWN_DEFENSE });
      for (const [n, q] of Object.entries(board.extra || {})) for (let i = 0; i < q; i++) lib.duelNewCard(h, { team: 1, duelist: 0, code: ID[n], controller: 1, location: L.EXTRA, sequence: 0, position: POS.FACEDOWN_DEFENSE });
    },
    // the opponent's Deck, with their hand traps on top so they're in the opening hand
    deckFor(board, shuffle) {
      const deck = shuffle(Object.entries(board.deck).flatMap(([n, q]) => Array(q).fill(n)));
      return { oppDeck: deck.slice(0, 40 - board.hand.length), oppTop: board.hand.slice(), oppDraw: 5 };
    },
    // engine messages: remember what's being summoned (for Solemn Strike's rule)
    onMessage(m, t, S) {
      const G = S.G;
      if (t === 'spsummoning' && m.controller === 0) G.summoning = { code: m.code };
      else if (t === 'spsummoned' || t === 'summoned' || t === 'flipsummoned' || t === 'chain_end') G.summoning = null;
      else if (t === 'chaining' && m.controller === 1) (G.oppUsed = G.oppUsed || []).push(S.nameOf(m.code));
    },
    // still before your first turn: pass everything
    pre(m, t, S) {
      const { R, A } = S;
      if (m.player !== 0) return null;
      switch (t) {
        case 'select_idlecmd': return { type: R.SELECT_IDLECMD, action: A.TO_EP, index: null };
        case 'select_battlecmd': return { type: R.SELECT_BATTLECMD, action: 3, index: null };
        case 'select_chain': return { type: R.SELECT_CHAIN, index: null };
        case 'select_effectyn': return { type: R.SELECT_EFFECTYN, yes: false };
        case 'select_yesno': return { type: R.SELECT_YESNO, yes: false };
      }
      return null;
    },
    // your opponent's answers while they fight back
    answer(m, t, S) {
      const { G, R, L, CARD, nameOf, board } = S;
      if (m.player !== 1 || !board || !board.uses) return null;
      const links = G.links || [], top = links[links.length - 1];
      if (t === 'select_chain') {
        if (!S.fight || G.tp !== 0 || !m.selects.length) return { type: R.SELECT_CHAIN, index: null };
        const ours = top && top.controller === 0;
        const big = G.summoning && CARD[G.summoning.code] && ((CARD[G.summoning.code].e.type & EXTRA_TYPES) || CARD[G.summoning.code].e.attack >= 2500);
        const ok = rule => rule === 'any' ? ours
          : rule === 'monster' ? ours && top.location === L.MZONE
          : rule === 'gy' ? ours && top.location === L.GRAVE
          : rule === 'search' ? links.some(l => l.controller === 0)
          : rule === 'summon' ? !ours && !!big : false;
        // a monster whose effects are negated (Forbidden Droplet, Crown, Luminous Mech Dragon) isn't worth activating
        const negated = c => c.location === L.MZONE && S.statusOf && (S.statusOf(c) & 1);
        const i = m.selects.findIndex(c => { const r = board.uses[nameOf(c.code)]; return r && ok(r) && !negated(c); });
        if (i < 0) return { type: R.SELECT_CHAIN, index: null };
        G.oppAim = top && top.controller === 0 ? top.code : G.summoning ? G.summoning.code : null;
        return { type: R.SELECT_CHAIN, index: i };
      }
      if (t === 'select_card' || t === 'select_tribute') {
        // aim at your cards first: the card it's answering, then your strongest; costs from its own cards are fine
        const atk = c => CARD[c.code] ? CARD[c.code].e.attack : 0;
        const score = (c) => {
          if (c.controller !== 0) return -1e6 + (t === 'select_tribute' ? -atk(c) : atk(c));   // its own cards: reveal its best, tribute its weakest
          let s = atk(c);
          if (G.oppAim && c.code === G.oppAim) s += 1e6;
          if (c.location === L.MZONE) s += 5e5;
          return s;
        };
        const order = m.selects.map((c, i) => [score(c), i]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
        const pick = order.slice(0, Math.max(1, m.min));
        return { type: t === 'select_card' ? R.SELECT_CARD : R.SELECT_TRIBUTE, indicies: pick };
      }
      return null;
    },
  };
  globalThis.SECOND = SECOND;
})();
