// Pure Elfnote: what the engine planner aims for. Best play tries lines on the real engine (engine-planner.js)
// and keeps the one whose end board scores highest here.
const PACK = (() => {
  const HAND_TRAPS = ['Ash Blossom & Joyous Spring', 'Ghost Ogre & Snow Rabbit', 'Ghost Belle & Haunted Mansion', 'Ghost Mourner & Moonlit Chill',
    'Maxx "C"', 'Mulcharmy Fuwalos', 'Effect Veiler'];
  // a monster face-up on your field at the end of your turn
  const FIELD = { 'Baronne de Fleur': 9, 'Crystal Wing Synchro Dragon': 8, 'Elfnote June Pride': 7, 'Elfnote Seraphim Strelitzia': 6.5, 'S:P Little Knight': 6,
    'Junora the Power Patron of Tuning': 5, 'Stardust Dragon': 5, 'F.A. Dawn Dragster': 5, 'Super Starslayer TY-PHON - Sky Crisis': 5, 'Accel Synchro Stardust Dragon': 4.5,
    'Kewl Tune B2B': 5, 'Chaos Angel': 4, 'Accel Synchron': 4, 'Jade Dragon Mech': 3, 'Arcanite Magician': 3, 'Black Rose Dragon': 2,
    'Elfnote Lucina': 5, 'Elfnote Tinia': 5, 'Elfnote Fortuna': 5, 'Elfnote Regina': 1.5, 'Elfnote Power Patron': 1.5, 'Medius the Pure': 1 };
  const ST = { 'Elfnotes: Rhapsodia of Madness': 5, 'Elfnotes: Welcome Home': 2.5 };
  // a card kept in hand
  const HAND = { 'Ash Blossom & Joyous Spring': 3, 'Effect Veiler': 3, 'Ghost Ogre & Snow Rabbit': 2.5, 'Ghost Mourner & Moonlit Chill': 2.5, 'Ghost Belle & Haunted Mansion': 2,
    'Maxx "C"': 2, 'Mulcharmy Fuwalos': 0.5, 'Elfnote Regina': 1.5 };
  const SIX = ['Elfnote Lucina', 'Elfnote Tinia', 'Elfnote Fortuna', 'Elfnote Regina'];
  const SWAP = ['Elfnote Lucina', 'Elfnote Tinia', 'Elfnote Fortuna'];
  function evalBoard(q, m, E) {
    const { L, nameOf } = E;
    const up = x => x && x.code && x.position & 5, nm = x => nameOf(x.code);
    const mz = q(0, L.MZONE), sz = q(0, L.SZONE), hand = q(0, L.HAND), gy = q(0, L.GRAVE), ex = q(0, L.EXTRA);
    let s = 0; const seen = new Set(), here = new Set();
    mz.forEach(x => { if (!up(x)) return; const n = nm(x); here.add(n); s += SWAP.includes(n) && seen.has(n) ? 1 : FIELD[n] ?? 0.5; seen.add(n); });
    const centre = up(mz[2]) ? nm(mz[2]) : null;
    if (centre && /^Elfnote|^Junora/.test(centre)) s += 1;
    const junoraReady = ex.some(x => x && x.code && nm(x) === 'Junora the Power Patron of Tuning');
    // Power Patron next to a Level 6 Elfnote in the center: Synchro into Junora on their turn and negate their board
    if (junoraReady && here.has('Elfnote Power Patron') && centre && SIX.includes(centre)) s += 5;
    // Strelitzia can bring Power Patron back on their turn for the same play
    else if (junoraReady && here.has('Elfnote Seraphim Strelitzia') && gy.some(x => x && nm(x) === 'Elfnote Power Patron')) s += 3;
    sz.forEach(x => { if (!x || !x.code) return; s += up(x) ? ST[nm(x)] ?? 0.3 : 0.5; });
    hand.forEach(x => { if (x && x.code) s += HAND[nm(x)] ?? 0.8; });
    // Regina kept in hand: on their turn it summons itself and Power Patron, and Power Patron makes June Pride
    if (hand.some(x => x && x.code && nm(x) === 'Elfnote Regina') && ex.some(x => x && x.code && nm(x) === 'Elfnote June Pride')) s += 2;
    new Set(gy.filter(x => x && x.code && SWAP.includes(nm(x))).map(nm)).forEach(() => s += 0.5);   // can come back with Rhapsodia or Strelitzia
    return s;
  }
  return {
    id: 'elf', name: 'Pure Elfnote', planner: true, extraMain: false,
    handTraps: HAND_TRAPS, evalBoard,
    solveOpt: { ms: 4500, width: 5, leafCap: 8 },
    solverState: S => ({ prompt: S.G.prompt }),
    onChaining() {}, onMove() {},
  };
})();
if (typeof module !== 'undefined') module.exports = PACK;
