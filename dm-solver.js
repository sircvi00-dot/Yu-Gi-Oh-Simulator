// Dark Magician combo search for your own turn: plays out lines with the real card effects and keeps the best end board.
const SV=(()=>{
const DM="Dark Magician", DMG="Dark Magician Girl", SOULS="Magicians' Souls", KURI="Magikuriboh", ROD="Magician's Rod", AIM="Apprentice Illusion Magician",
  TUD="Timaeus the United Dragon", IOC="Illusion of Chaos", KNIVES="Thousand Knives", DMA="Dark Magic Attack", PREP="Preparation of Rites", EYE="The Eye of Timaeus",
  MAGI="Magicalized Fusion", SALV="Magician's Salvation", CF="Chaos Form", CIRC="Dark Magical Circle", SERV="Soul Servant", SECR="Secrets of Dark Magic",
  GAZE="The Gaze of Timaeus", TAL="Dark Magic Talisman", ES="Eternal Soul", DK="Dark Magician the Dragon Knight", TDM="The Dark Magicians", MOC="Master of Chaos",
  KODM="Dark Magician the Knight of Dragon Magic", DMOD="Dark Magician of Destruction", TUMD="Timaeus the United Magical Dragon", QUIN="Quintet Magician", MIA="Miasma Necromancer";
// name: [Level, Attribute, Race, kind, mentions Dark Magician]
// kind: m Main Deck monster, r Ritual Monster, x Fusion, l Link, sn/sq/sc/sf/sr Normal/Quick-Play/Continuous/Field/Ritual Spell, tn/tc Normal/Continuous Trap, u unknown card
const C={
 [DM]:[7,"D","S","m",0],[SOULS]:[1,"D","S","m",1],[KURI]:[1,"D","F","m",1],[ROD]:[3,"D","S","m",1],[DMG]:[6,"D","S","m",1],[AIM]:[6,"D","S","m",1],
 [TUD]:[8,"L","D","m",1],[IOC]:[7,"D","S","r",1],
 [KNIVES]:[0,"","","sn",1],[DMA]:[0,"","","sn",1],[PREP]:[0,"","","sn",0],[EYE]:[0,"","","sn",0],[MAGI]:[0,"","","sn",0],[SALV]:[0,"","","sf",1],
 [CF]:[0,"","","sr",1],[CIRC]:[0,"","","sc",1],[SERV]:[0,"","","sq",1],[SECR]:[0,"","","sq",1],[GAZE]:[0,"","","sq",1],[TAL]:[0,"","","tn",1],[ES]:[0,"","","tc",1],
 [DK]:[8,"D","D","x",1],[TDM]:[8,"D","S","x",1],[MOC]:[8,"D","S","x",1],[KODM]:[8,"D","D","x",1],[DMOD]:[8,"D","S","x",1],[TUMD]:[10,"L","D","x",1],
 [QUIN]:[12,"D","S","x",0],[MIA]:[2,"D","S","l",0],
 "?":[0,"","","u",0],"?+":[0,"","","u",0]};
const DECK={[DM]:2,[SOULS]:3,[KURI]:1,[ROD]:3,[DMG]:1,[AIM]:3,[TUD]:3,[IOC]:3,[KNIVES]:1,[DMA]:1,[PREP]:2,[EYE]:1,[MAGI]:1,[SALV]:1,[CF]:1,[CIRC]:3,[SERV]:2,[SECR]:2,[GAZE]:2,[TAL]:3,[ES]:1};
const EXTRA={[DK]:1,[TDM]:1,[MOC]:1,[KODM]:1,[DMOD]:1,[TUMD]:1,[QUIN]:1,[MIA]:1};
const base=n=>n.replace(/^~/,"");
const cd=n=>C[base(n)], lvOf=n=>cd(n)[0], att=n=>cd(n)[1], race=n=>cd(n)[2], K=n=>cd(n)[3], mDM=n=>!!cd(n)[4];
const isMon=n=>{ const k=K(n); return k==="m"||k==="r"; }, isEx=n=>{ const k=K(n); return k==="x"||k==="l"; };
const isST=n=>/^[st]/.test(K(n)), isSC=n=>race(n)==="S", isDark=n=>att(n)==="D";
const NDM=new Set([DM,DK,DMOD]);                                  // treated as "Dark Magician" on the field and in the GY
const isDMn=n=>NDM.has(base(n)), isDMGn=n=>base(n)===DMG;
const dmCard=n=>base(n)===DM||mDM(n);                             // "Dark Magician" or a card that mentions it
const uniq=a=>[...new Set(a)];
const DEAD=[KNIVES,DMA];                                          // need an opponent's card, so never worth searching on your first turn
const rm1=(a,x)=>{ const i=a.indexOf(x); if(i>=0) a.splice(i,1); return a; };
const ZN=n=>n==="?"||n==="?+"? "a card you don’t need" : n;
const listN=a=>a.length<2? (a[0]||"") : a.slice(0,-1).join(", ")+" and "+a[a.length-1];

function clone(s){ return {h:s.h.slice(),d:{...s.d},top:s.top.slice(),g:s.g.slice(),b:s.b.slice(),m:s.m.map(x=>({...x})),st:s.st.map(x=>({...x})),fz:s.fz,x:{...s.x},
  ns:s.ns,xns:s.xns,lp:s.lp,sa:s.sa,o:{...s.o},lock:s.lock.slice(),steps:s.steps.slice()}; }
const NAMES=Object.keys(C), ID={}; NAMES.forEach((n,i)=>{ ID[n]=String.fromCharCode(48+i); ID["~"+n]=String.fromCharCode(128+i); });
const DN=Object.keys(DECK), XN=Object.keys(EXTRA);
const enc=a=>a.map(n=>ID[n]).sort().join("");
function key(s){ let k=enc(s.h)+"|"+s.top.map(n=>ID[n]).join("")+"|"+enc(s.g)+"|"+s.m.map(x=>ID[x.n]+x.z+(x.dn?1:0)+(x.gz?1:0)).sort().join("")+"|"+s.st.map(x=>ID[x.n]+(x.set?1:0)).sort().join("")+"|"+(s.fz?1:0);
  k+="|"; for(const n of DN) k+=s.d[n]||0; k+="|"; for(const n of XN) k+=s.x[n]||0;
  k+="|"+s.ns+s.xns+s.lp+(s.sa?1:0)+"|"+Object.keys(s.o).sort().join(",")+"|"+s.lock.join(","); return k; }
const say=(s,t)=>{ s.steps.push(t); return s; };
const mainN=s=>s.m.filter(x=>x.z==="m").length;
const roomMain=s=>mainN(s)<5;
const emzFree=s=>!s.m.some(x=>x.z==="e");
const stRoom=s=>s.st.length<5;
const up=s=>s.m.map((x,i)=>i).filter(i=>!s.m[i].dn);                 // indexes of face-up monsters
// taking a card out of the Deck (a search or a send) shuffles it, so the known top cards go back in
const shuffled=s=>{ s.top.forEach(n=>{ if(n in s.d) s.d[n]++; }); s.top=[]; };
const deckTake=(s,n)=>{ if(!s.d[n]) return false; s.d[n]--; shuffled(s); return true; };
const gyIdx=(s,n)=>{ let i=s.g.indexOf(n); if(i<0) i=s.g.indexOf("~"+n); return i; };
const gyTake=(s,g)=>{ const i=s.g.indexOf(g); if(i<0) return false; s.g.splice(i,1); return true; };
// a monster leaves the field for the GY (Ritual/Extra monsters that were properly summoned keep "~" so they can be revived)
// Dark Magician of Destruction and Quintet Magician can only be summoned their own way ("Must be ..."), so they can never come back from the GY
const NOMI=[DMOD,QUIN];
const toGY=(s,x)=>s.g.push((isEx(x.n)||K(x.n)==="r")&&x.p&&!NOMI.includes(x.n)? "~"+x.n : x.n);
const offField=(s,idx)=>{ const out=idx.slice().sort((a,b)=>b-a).map(i=>s.m.splice(i,1)[0]); return out.reverse(); };
function placeEx(s,n,o){ const z=roomMain(s)? "m" : emzFree(s)? "e" : null; if(!z || !(s.x[n]>0)) return false; s.x[n]--; s.m.push({n,z,p:1,...(o||{})}); return true; }   // it leaves the Extra Deck
const drawTxt=got=>{ const kn=got.filter(c=>c!=="?"), u=got.length-kn.length; return !kn.length? "" : u? ` (${listN(kn)} and ${u} more)` : ` (${listN(kn)})`; };
function draw(s,k){ const got=[]; for(let i=0;i<k;i++){ const c=s.top.length? s.top.shift() : "?"; s.h.push(c); got.push(c); } return got; }
const where=w=>({h:"from your hand",m:"from your field",g:"from your GY"})[w];
const ssTrig=n=>{ const t=[]; if(n===AIM) t.push("aim"); if(n===DMOD) t.push("dmod"); if(n===MOC) t.push("moc"); if(isDMn(n)) t.push("dmS"); if(isDMGn(n)) t.push("dmg"); return t; };
const nsTrig=n=>{ const t=[]; if(n===ROD) t.push("rod"); if(n===AIM) t.push("aim"); if(isDMn(n)) t.push("dm"); if(isDMGn(n)) t.push("dmg"); return t; };

// ---- triggers after a move: each branches into its choices ----
function resolve(s,q){
  if(!q.length) return [s];
  const [t,...rest]=q, out=[];
  const go=(s2,more)=>{ for(const r of resolve(s2,(more||[]).concat(rest))) out.push(r); };
  let used=false;
  if(t==="aim" && s.d[DM] && !s.lock.includes(AIM)){ used=true; const s2=clone(s); deckTake(s2,DM); s2.h.push(DM); go(say(s2,"Apprentice Illusion Magician’s effect: add Dark Magician from your Deck.")); }
  if(t==="rod" && !s.o.rod){
    for(const n of DN.filter(n=>s.d[n] && isST(n) && mDM(n) && !DEAD.includes(n))){ used=true; const s2=clone(s); s2.o.rod=1; deckTake(s2,n); s2.h.push(n); go(say(s2,`Magician’s Rod’s effect: add ${n} from your Deck.`)); }
  }
  if(t==="dmod" && !s.lock.includes(DM)){
    for(const n of DN.filter(n=>s.d[n] && dmCard(n) && !DEAD.includes(n))){ used=true; const s2=clone(s); deckTake(s2,n); s2.h.push(n); go(say(s2,`Dark Magician of Destruction’s effect: add ${n} from your Deck.`)); }
  }
  if(t==="moc" && !s.o.moc && roomMain(s)){
    for(const g of uniq(s.g.filter(g=>{ const n=base(g); return (isMon(n)||isEx(n)) && (att(n)==="D"||att(n)==="L") && (K(n)==="m"||g[0]==="~"); }))){
      used=true; const s2=clone(s); s2.o.moc=1; gyTake(s2,g); const n=base(g); s2.m.push({n,z:"m",p:1});
      go(say(s2,`Master of Chaos’s effect: Special Summon ${n} from your GY.`),ssTrig(n));
    }
  }
  if((t==="dm"||t==="dmS"||t==="dmg") && s.fz===SALV && !s.o.salv && roomMain(s)){
    const want=t==="dmg"? g=>isDMn(g)&&(K(base(g))==="m"||g[0]==="~") : g=>isDMGn(g);
    for(const g of uniq(s.g.filter(want))){ used=true; const s2=clone(s); s2.o.salv=1; s2.sa=1; gyTake(s2,g); const n=base(g); s2.m.push({n,z:"m",p:1});
      go(say(s2,`Magician’s Salvation’s effect: Special Summon ${n} from your GY.`),ssTrig(n)); }
  }
  if(t==="dmS" && s.g.includes(TAL) && s.lp>2500 && stRoom(s)){
    const s2=clone(s); gyTake(s2,TAL); s2.lp-=2500; s2.st.push({n:TAL,set:1}); go(say(s2,"Dark Magic Talisman’s effect: pay 2500 LP to Set it from your GY."));
  }
  if(t==="mia" && !s.o.mia){
    for(const g of uniq(s.g.filter(g=>{ const n=base(g); return (K(n)==="m"||K(n)==="r") && isSC(n) && isDark(n) && lvOf(n)>=5; }))){
      used=true; const s2=clone(s); s2.o.mia=1; gyTake(s2,g); const n=base(g); s2.h.push(n); s2.lock.push(n);
      go(say(s2,`Miasma Necromancer’s effect: add ${n} from your GY to your hand.`));
    }
  }
  if(!used || t==="dmS"||t==="dm"||t==="dmg") go(s);      // the optional ones can also be skipped
  return out;
}

// ---- material helpers ----
function subsets(arr,k){ const out=[]; const rec=(i,cur)=>{ if(cur.length===k){ out.push(cur.slice()); return; } for(let j=i;j<arr.length;j++){ cur.push(arr[j]); rec(j+1,cur); cur.pop(); } }; rec(0,[]); return out; }
// candidate materials: {w:"h"|"m"|"g", i, n}
function pool(s,from){
  const out=[];
  if(from.includes("m")) up(s).forEach(i=>out.push({w:"m",i,n:s.m[i].n,g:s.m[i].n}));
  if(from.includes("h")){ const seen={}; s.h.forEach(n=>{ if(!isMon(n)) return; seen[n]=(seen[n]||0)+1; if(seen[n]<=2) out.push({w:"h",n,g:n}); }); }
  if(from.includes("g")){ const seen={}; s.g.forEach(g=>{ const n=base(g); if(!(isMon(n)||isEx(n))) return; seen[g]=(seen[g]||0)+1; if(seen[g]<=2) out.push({w:"g",n,g}); }); }
  return out;
}
const sig=ms=>ms.map(x=>x.w+":"+x.g).sort().join("+");
function takeMats(s,ms,dest){        // dest: gy / ban / deck
  const fi=ms.filter(x=>x.w==="m").map(x=>x.i), left=offField(s,fi);
  const all=[...left.map(x=>({n:x.n,x})), ...ms.filter(x=>x.w!=="m").map(x=>{ if(x.w==="h") rm1(s.h,x.n); else gyTake(s,x.g); return {n:x.n,x:null,g:x.g}; })];
  all.forEach(a=>{
    if(dest==="gy"){ if(a.x) toGY(s,a.x); else s.g.push(a.n); }
    else if(dest==="ban") s.b.push(a.n);
    else { if(isEx(a.n)) s.x[a.n]=(s.x[a.n]||0)+1; else s.d[a.n]=(s.d[a.n]||0)+1; }
  });
}
const byName=ms=>ms.slice().sort((a,b)=>a.n<b.n?-1:a.n>b.n?1:a.w<b.w?-1:a.w>b.w?1:0);   // same wording whatever order the cards were in
const matTxt=ms=>listN(byName(ms).map(x=>`${x.n} ${where(x.w)}`));
const REC={
  [DK]:(a,b)=>isDMn(a.n)&&race(b.n)==="D",
  [TDM]:(a,b)=>(isDMn(a.n)||isDMGn(a.n))&&isSC(b.n),
  [MOC]:(a,b)=>isDMn(a.n)&&base(b.n)===IOC,
  [KODM]:(a,b)=>isDMn(a.n)&&race(b.n)==="D"&&lvOf(b.n)>=7,
  [DMOD]:(a,b)=>isDMn(a.n)&&(att(b.n)==="D"||att(b.n)==="L"),
  [TUMD]:(a,b)=>(isDMn(a.n)||isDMGn(a.n))&&(race(b.n)==="D"||isSC(b.n))
};
const LISTS={[DK]:"dm",[TDM]:"both",[MOC]:"dm",[KODM]:"dm",[DMOD]:"dm",[TUMD]:"both"};
const lists=(F,n)=>LISTS[F]==="both"? (isDMn(n)||isDMGn(n)) : LISTS[F]==="dm"? isDMn(n) : false;
const fusOK=(F,ms)=>{ if(F===QUIN) return ms.length===5 && ms.every(x=>isSC(x.n)); const r=REC[F]; return !!r && ms.length===2 && (r(ms[0],ms[1])||r(ms[1],ms[0])); };
const canExtra=(s,F)=>s.x[F]>0 && !(F===DMOD && s.o.dmod);

// mode: secrets / tim / magi; pay(s2) applies the cost and returns the opening text
function fusions(s,mode,pay,add){
  const from=mode==="magi"? ["m","g"] : ["m","h"], P=pool(s,from), seen=new Set();
  for(const F of XN){
    if(!canExtra(s,F) || F===MIA) continue;
    if(mode==="magi" && !isSC(F)) continue;
    const k=F===QUIN?5:2; if(P.length<k) continue;
    for(const ms of subsets(P,k)){
      if(!fusOK(F,ms)) continue;
      if(mode==="secrets" && !ms.some(x=>isDMn(x.n)||isDMGn(x.n))) continue;
      if(mode==="tim" && !ms.some(x=>isSC(x.n))) continue;
      const sg=F+"|"+sig(ms); if(seen.has(sg)) continue; seen.add(sg);
      const s2=clone(s), lead=pay(s2);
      takeMats(s2,ms,mode==="magi"?"ban":"gy");
      if(!placeEx(s2,F)) continue;
      if(F===DMOD) s2.o.dmod=1;
      const q5=F===QUIN && new Set(ms.map(x=>x.n)).size===5;
      const verb=mode==="magi"? `by banishing ${matTxt(ms)}` : `using ${matTxt(ms)}`;
      say(s2,`${lead}: Fusion Summon ${F} ${verb}.`+(q5?" All 5 names are different, so it destroys every card your opponent controls.":""));
      add(s2,ssTrig(F));
    }
  }
}
// The Eye of Timaeus / The Gaze of Timaeus: one monster is the whole material
function oneMat(s,mode,pay,add){
  const cands=[];
  up(s).forEach(i=>{ const n=s.m[i].n; if(mode==="eye"? (/Dark Magician/.test(n)||isDMn(n)) : (isDMn(n)||isDMGn(n))) cands.push({w:"m",i,n,g:n}); });
  if(mode==="gaze") uniq(s.g.filter(g=>isDMn(g)||isDMGn(g))).forEach(g=>cands.push({w:"g",n:base(g),g}));
  const seen=new Set();
  for(const c of cands) for(const F of XN){
    if(!canExtra(s,F) || !LISTS[F] || !lists(F,c.n)) continue;
    const sg=F+c.w+c.g; if(seen.has(sg)) continue; seen.add(sg);
    const s2=clone(s), lead=pay(s2);
    takeMats(s2,[c],mode==="gaze"?"deck":"gy");
    if(!placeEx(s2,F,mode==="gaze"?{gz:1}:null)) continue;
    if(F===DMOD) s2.o.dmod=1;
    say(s2, mode==="gaze"? `${lead}: Fusion Summon ${F} by shuffling ${c.n} ${where(c.w)} into the Deck.` : `${lead}: Fusion Summon ${F} using ${c.n} on your field.`);
    add(s2,ssTrig(F));
  }
}
const spellFromHand=(s2,n)=>{ rm1(s2.h,n); s2.g.push(n); s2.sa=1; };

// Ritual Summons of Illusion of Chaos
function rituals(s,mode,pay,add){
  if(!s.h.includes(IOC)) return;
  const P=[], seenH={};
  up(s).forEach(i=>P.push({w:"m",i,n:s.m[i].n,g:s.m[i].n,lv:lvOf(s.m[i].n)}));
  const h2=s.h.slice(); rm1(h2,IOC);
  h2.forEach(n=>{ if(!(isMon(n))) return; seenH[n]=(seenH[n]||0)+1; if(seenH[n]<=2) P.push({w:"h",n,g:n,lv:lvOf(n)}); });
  if(mode==="chaos") uniq(s.g.filter(isDMn)).forEach(g=>P.push({w:"g",n:base(g),g,lv:lvOf(g)}));
  const seen=new Set();
  for(let k=1;k<=3;k++) for(const ms of subsets(P,k)){
    const sum=ms.reduce((a,x)=>a+x.lv,0);
    if(mode==="chaos" && sum!==7) continue;
    if(mode==="secrets"){ if(sum<7 || !ms.some(x=>isDMn(x.n)||isDMGn(x.n))) continue; if(ms.some(x=>sum-x.lv>=7)) continue; }
    const sg=sig(ms); if(seen.has(sg)) continue; seen.add(sg);
    const s2=clone(s), lead=pay(s2);
    rm1(s2.h,IOC);
    const tri=ms.filter(x=>x.w!=="g"), ban=ms.filter(x=>x.w==="g");
    takeMats(s2,tri,"gy"); ban.forEach(x=>{ gyTake(s2,x.g); s2.b.push(x.n); });
    if(!roomMain(s2)) continue;
    s2.m.push({n:IOC,z:"m",p:1});
    const parts=[]; if(tri.length) parts.push(`Tributing ${matTxt(tri)}`); if(ban.length) parts.push(`banishing ${listN(byName(ban).map(x=>x.n))} from your GY`);
    say(s2,`${lead}: Ritual Summon Illusion of Chaos by ${parts.join(" and ")}.`);
    add(s2,[]);
  }
}
function tributes(s,k){ if(!k) return [[]]; const ids=up(s).concat(s.m.map((x,i)=>i).filter(i=>s.m[i].dn)); const out=[], seen=new Set();
  for(const t of subsets(ids,k)){ const g=t.map(i=>s.m[i].n+s.m[i].z).sort().join("+"); if(seen.has(g)) continue; seen.add(g); out.push(t); } return out; }
function normalSummon(s,n,extra,lead,add){
  const L=lvOf(n), k=L<=4?0:L<=6?1:2;
  for(const t of tributes(s,k)){
    const s2=clone(s); if(extra) s2.xns=0; else s2.ns=1;
    const gone=offField(s2,t); gone.forEach(x=>toGY(s2,x)); rm1(s2.h,n);
    if(!roomMain(s2)) continue;
    s2.m.push({n,z:"m"});
    say(s2,`${lead}Normal Summon ${n}${gone.length?` by Tributing ${listN(gone.map(x=>x.n))}`:""}.`);
    add(s2,nsTrig(n));
  }
}

// ---- every move available right now ----
// (a Spell from the hand needs a free Spell & Trap Zone: stRoom)
function moves(s){
  const out=[], add=(s2,trig)=>{ for(const r of resolve(s2,trig||[])) out.push(r); };
  const H=n=>s.h.includes(n)&&!s.lock.includes(n), F=n=>s.m.some(x=>x.n===n&&!x.dn);
  // Normal Summon (and Miasma's extra one)
  if(!s.ns || s.xns) for(const n of uniq(s.h.filter(n=>K(n)==="m"))){ if(s.ns && !isSC(n)) continue; normalSummon(s,n,!!s.ns,"",add); }
  // Apprentice Illusion Magician: discard 1 card
  // its own summon isn't an activated effect, so Miasma's lock doesn't stop it
  if(s.h.includes(AIM) && roomMain(s)){ const h2=s.h.slice(); rm1(h2,AIM);
    for(const c of uniq(h2)){ const s2=clone(s); rm1(s2.h,AIM); rm1(s2.h,c); s2.g.push(c); s2.m.push({n:AIM,z:"m"});
      add(say(s2,`Special Summon Apprentice Illusion Magician from your hand by discarding ${ZN(c)}.`),["aim"]); } }
  // Magicians' Souls in hand
  if(H(SOULS) && !s.o.soulsH) for(const t of [DM,DMG,AIM,IOC].filter(n=>s.d[n])){
    if(roomMain(s)){ const s2=clone(s); s2.o.soulsH=1; deckTake(s2,t); s2.g.push(t); rm1(s2.h,SOULS); s2.m.push({n:SOULS,z:"m"});
      add(say(s2,`Magicians’ Souls (hand): send ${t} from your Deck to the GY and Special Summon Souls.`)); }
    const s3=clone(s); s3.o.soulsH=1; deckTake(s3,t); s3.g.push(t); rm1(s3.h,SOULS); s3.g.push(SOULS);
    if(roomMain(s3)) for(const g of uniq(s3.g.filter(g=>(isDMn(g)&&(K(base(g))==="m"||g[0]==="~"))||isDMGn(g)))){ const s4=clone(s3); gyTake(s4,g); const n=base(g); s4.m.push({n,z:"m",p:1});
      add(say(s4,`Magicians’ Souls (hand): send ${t} from your Deck to the GY, send Souls to the GY, and Special Summon ${n} from your GY.`),ssTrig(n)); }
  }
  // Magicians' Souls on the field: send up to 2 Spells/Traps, draw that many
  if(F(SOULS) && !s.o.soulsD){
    const P=[]; const seen={}; s.h.forEach(n=>{ if(!isST(n)) return; seen[n]=(seen[n]||0)+1; if(seen[n]<=2) P.push({w:"h",n}); });
    s.st.forEach((x,i)=>{ if(x.set) P.push({w:"s",i,n:x.n}); });
    const done=new Set();
    for(const k of [1,2]) for(const ms of subsets(P,k)){ const g=ms.map(x=>x.w+x.n).sort().join("+"); if(done.has(g)) continue; done.add(g);
      const s2=clone(s); s2.o.soulsD=1; ms.filter(x=>x.w==="s").map(x=>x.i).sort((a,b)=>b-a).forEach(i=>s2.st.splice(i,1)); ms.filter(x=>x.w==="h").forEach(x=>rm1(s2.h,x.n));
      ms.forEach(x=>s2.g.push(x.n)); const got=draw(s2,k);
      add(say(s2,`Magicians’ Souls’s effect: send ${listN(byName(ms).map(x=>`${x.n} ${x.w==="h"?"from your hand":"from your field"}`))} to the GY and draw ${k}${drawTxt(got)}.`)); }
  }
  // Timaeus the United Dragon from the hand
  if(H(TUD) && !s.o.timS){
    const P=[]; uniq(s.h.filter(n=>n!==TUD && ((isMon(n)&&isSC(n))||(isST(n)&&mDM(n))))).forEach(n=>P.push({w:"h",n}));
    up(s).forEach(i=>{ if(isSC(s.m[i].n)) P.push({w:"m",i,n:s.m[i].n}); });
    s.st.forEach((x,i)=>{ if(!x.set && mDM(x.n)) P.push({w:"s",i,n:x.n}); }); if(s.fz) P.push({w:"f",n:s.fz});
    const seen=new Set();
    for(const c of P){ const g=c.w+c.n; if(seen.has(g)) continue; seen.add(g);
      const s2=clone(s); s2.o.timS=1; rm1(s2.h,TUD);
      if(c.w==="h"){ rm1(s2.h,c.n); s2.g.push(c.n); } else if(c.w==="m"){ toGY(s2,offField(s2,[c.i])[0]); } else if(c.w==="s"){ s2.st.splice(c.i,1); s2.g.push(c.n); } else { s2.fz=null; s2.g.push(c.n); }
      if(!roomMain(s2)) continue; s2.m.push({n:TUD,z:"m"});
      add(say(s2,`Special Summon Timaeus the United Dragon from your hand by sending ${c.n} ${c.w==="h"?"from your hand":"from your field"} to the GY.`)); }
  }
  // Timaeus the United Dragon on the field: Fusion Summon
  if(F(TUD) && !s.o.timF) fusions(s,"tim",s2=>{ s2.o.timF=1; return "Timaeus the United Dragon’s effect"; },add);
  // Fusion Spells
  if(H(SECR) && stRoom(s)){ fusions(s,"secrets",s2=>{ spellFromHand(s2,SECR); return "Activate Secrets of Dark Magic"; },add);
               rituals(s,"secrets",s2=>{ spellFromHand(s2,SECR); return "Activate Secrets of Dark Magic"; },add); }
  if(H(MAGI) && !s.o.magi && stRoom(s)) fusions(s,"magi",s2=>{ spellFromHand(s2,MAGI); s2.o.magi=1; return "Activate Magicalized Fusion"; },add);
  if(H(EYE) && !s.o.eye && stRoom(s)) oneMat(s,"eye",s2=>{ spellFromHand(s2,EYE); s2.o.eye=1; return "Activate The Eye of Timaeus"; },add);
  if(H(GAZE) && !s.o.gaze && stRoom(s)) oneMat(s,"gaze",s2=>{ spellFromHand(s2,GAZE); s2.o.gaze=1; return "Activate The Gaze of Timaeus"; },add);
  // Dark Magician of Destruction's own summon
  if(s.sa && canExtra(s,DMOD)){ const seen=new Set();
    up(s).forEach(i=>{ const n=s.m[i].n; if(!(isSC(n)&&isDark(n)&&lvOf(n)>=6) || seen.has(n)) return; seen.add(n);
      const s2=clone(s); s2.o.dmod=1; s2.b.push(offField(s2,[i])[0].n); if(!placeEx(s2,DMOD)) return;
      add(say(s2,`Special Summon Dark Magician of Destruction from your Extra Deck by banishing ${n} from your field.`),ssTrig(DMOD)); }); }
  // Chaos Form
  if(H(CF) && stRoom(s)) rituals(s,"chaos",s2=>{ spellFromHand(s2,CF); return "Activate Chaos Form"; },add);
  // Preparation of Rites
  if(H(PREP) && s.d[IOC] && stRoom(s)){ const s2=clone(s); spellFromHand(s2,PREP); deckTake(s2,IOC); s2.h.push(IOC); const cf=s2.g.includes(CF); if(cf){ gyTake(s2,CF); s2.h.push(CF); }
    add(say(s2,`Activate Preparation of Rites: add Illusion of Chaos from your Deck${cf?", and Chaos Form from your GY":""}.`)); }
  // Illusion of Chaos: reveal it
  if(H(IOC) && !s.o.iocR) for(const n of [DM,SOULS,KURI,ROD,DMG,AIM,TUD].filter(n=>s.d[n])){
    const s2=clone(s); s2.o.iocR=1; deckTake(s2,n); s2.h.push(n);
    for(const p of uniq(s2.h)){ const s3=clone(s2); rm1(s3.h,p); if(p!=="?"&&p!=="?+") s3.top.unshift(p);
      add(say(s3,`Reveal Illusion of Chaos: add ${n} from your Deck, then put ${p===IOC?"Illusion of Chaos":ZN(p)} from your hand on top of your Deck.`)); }
  }
  // Dark Magical Circle
  if(H(CIRC) && !s.o.circ && stRoom(s)){
    const seen3=s.top.slice(0,3), hits=uniq(seen3.filter(n=>base(n)===DM||(isST(n)&&mDM(n))));
    const mk=()=>{ const s2=clone(s); s2.o.circ=1; rm1(s2.h,CIRC); s2.st.push({n:CIRC,set:0}); s2.sa=1; return s2; };
    hits.forEach(n=>{ const s2=mk(); rm1(s2.top,n); s2.h.push(n); add(say(s2,`Activate Dark Magical Circle: add ${n} from the top 3 cards of your Deck.`)); });
    if(!hits.length){ const s2=mk(); if(seen3.length<3) s2.h.push("?+");
      add(say(s2,"Activate Dark Magical Circle: look at your top 3 cards and add Dark Magician or a Spell/Trap that mentions it, if one is there.")); }
  }
  // Magician's Salvation
  if(H(SALV) && !s.o.salvA && !s.fz){ const s2=clone(s); s2.o.salvA=1; rm1(s2.h,SALV); s2.fz=SALV; s2.sa=1; const es=s2.d[ES]&&stRoom(s2);
    if(es){ deckTake(s2,ES); s2.st.push({n:ES,set:1}); }
    add(say(s2,`Activate Magician’s Salvation${es?" and Set Eternal Soul from your Deck":""}.`)); }
  // Soul Servant: put a Dark Magician card on top, then (later) banish it from the GY to draw
  if(H(SERV) && stRoom(s) && (!s.o.servD || (H(CIRC)&&!s.o.circ) || (F(SOULS)&&!s.o.soulsD))){
    const cands=[]; DN.filter(n=>s.d[n] && n!==SERV && dmCard(n) && !DEAD.includes(n) && n!==KURI).forEach(n=>cands.push(["d",n]));
    uniq(s.g.filter(g=>{ const n=base(g); return !isEx(n) && n!==SERV && dmCard(n); })).forEach(g=>cands.push(["g",g]));
    for(const [w,g] of cands){ const s2=clone(s); spellFromHand(s2,SERV); const n=base(g); if(w==="d") deckTake(s2,n); else gyTake(s2,g); s2.top.unshift(n);
      add(say(s2,`Activate Soul Servant: put ${n} from your ${w==="d"?"Deck":"GY"} on top of your Deck.`)); }
  }
  if(s.g.includes(SERV) && !s.o.servD){
    const names=new Set(); s.m.forEach(x=>{ if(x.dn) return; if(isDMn(x.n)) names.add(DM); if(isDMGn(x.n)) names.add(DMG); }); s.g.forEach(g=>{ if(isDMn(g)) names.add(DM); if(isDMGn(g)) names.add(DMG); });
    if(names.size){ const s2=clone(s); s2.o.servD=1; s2.sa=1; gyTake(s2,SERV); s2.b.push(SERV); const got=draw(s2,names.size);
      add(say(s2,`Banish Soul Servant from your GY to draw ${names.size}${drawTxt(got)}.`)); }
  }
  // Miasma Necromancer: Link Summon
  if(canExtra(s,MIA) && emzFree(s)){ const U=up(s), seen=new Set();
    for(const [i,j] of subsets(U,2)){ const a=s.m[i].n, b=s.m[j].n; if(!((isSC(a)&&isDark(a))||(isSC(b)&&isDark(b)))) continue;
      const g=[a,b].sort().join("+"); if(seen.has(g)) continue; seen.add(g);
      const s2=clone(s); offField(s2,[i,j]).forEach(x=>toGY(s2,x)); s2.x[MIA]--; s2.m.push({n:MIA,z:"e",p:1});
      add(say(s2,`Link Summon Miasma Necromancer using ${listN([a,b].sort())}.`),["mia"]); } }
  // Miasma Necromancer: send a Spell/Trap, then Normal Summon a Spellcaster
  if(F(MIA) && !s.o.mia2){
    const P=[]; uniq(s.h.filter(isST)).forEach(n=>P.push({w:"h",n})); s.st.forEach((x,i)=>{ if(x.set) P.push({w:"s",i,n:x.n}); });
    const seen=new Set();
    for(const c of P){ const g=c.w+c.n; if(seen.has(g)) continue; seen.add(g);
      const s2=clone(s); s2.o.mia2=1; if(c.w==="h") rm1(s2.h,c.n); else s2.st.splice(c.i,1); s2.g.push(c.n); s2.xns=1;
      for(const n of uniq(s2.h.filter(n=>K(n)==="m"&&isSC(n)))) normalSummon(s2,n,true,`Miasma Necromancer’s effect: send ${c.n} ${c.w==="h"?"from your hand":"from your field"} to the GY, then `,add);
    }
  }
  return out;
}

// ---- how good an end board is (going first, opponent to play) ----
const VAL={[DM]:1.2,[DMG]:1.1,[AIM]:1,[SOULS]:0.4,[KURI]:0.3,[ROD]:0.6,[TUD]:1.3,[IOC]:1.4,[DK]:3,[TDM]:2.4,[MOC]:2.6,[KODM]:2.2,[DMOD]:2.1,[TUMD]:3,[QUIN]:3.2,[MIA]:0.9};
function finish(s){
  const mons=s.m.filter(x=>!x.dn), names=mons.map(x=>x.n), notes=[], has=n=>names.includes(n);
  const gy=s.g, gyDM=gy.some(g=>isDMn(g)&&(K(base(g))==="m"||g[0]==="~")), gyDMG=gy.some(isDMGn);
  const dmToRevive=s.h.includes(DM)||gyDM;
  const circ=s.st.some(x=>x.n===CIRC&&!x.set);
  let sc=0; mons.forEach(x=>sc+=VAL[x.n]||0.4);
  // what to Set from the hand
  const free=5-s.st.length, onField=n=>s.st.some(x=>x.n===n);
  const gazeTgt=()=>names.some(n=>isDMn(n)||isDMGn(n))||gyDM||gyDMG;
  const esField=onField(ES);
  const TV=n=>{ if(n===ES) return esField?0.6:2.5+(dmToRevive?1:0); if(n===TAL) return 1.6; if(n===GAZE) return gazeTgt()?1.7:0.3; if(n===SECR) return names.some(n=>isDMn(n)||isDMGn(n))?0.9:0.3; if(n===SERV) return 0.3; return null; };
  const sets=s.h.filter(n=>TV(n)!=null).sort((a,b)=>TV(b)-TV(a)).slice(0,Math.max(0,free));
  const stAll=s.st.map(x=>x.n).concat(sets), setES=s.st.some(x=>x.n===ES)||sets.includes(ES);
  const quick=setES||stAll.includes(GAZE)&&gazeTgt()||stAll.includes(SECR)||stAll.includes(SERV)||has(TUMD)||(has(IOC)&&gyDM);
  const oppDM=(setES&&dmToRevive)||(has(IOC)&&gyDM)||(stAll.includes(GAZE)&&gazeTgt());
  // Eternal Soul
  if(setES){ sc+=2+(dmToRevive?1:0); if(circ&&dmToRevive) sc+=1.2; if(s.fz===SALV&&gyDMG&&dmToRevive) sc+=0.5; if(gy.includes(TAL)&&s.lp>2500&&dmToRevive) sc+=0.6;
    names.forEach(n=>{ if(isDMn(n)) sc+=0.3; }); }
  sets.forEach(n=>{ if(n!==ES&&n!==TAL) sc+=TV(n); });
  const tal=stAll.filter(n=>n===TAL).length; if(tal) sc+=(quick?1.6:0.8)+(tal>1?0.6:0)+(tal>2?0.3:0);
  if(circ) sc+=0.7+(oppDM?1.3:0);
  if(s.fz===SALV) sc+=0.5;
  if(has(IOC)&&gyDM) sc+=2.2;
  if(has(DK)) sc+=0.35*stAll.length;
  if(gy.includes(ROD)&&names.some(isSC)) sc+=0.3;
  mons.forEach(x=>{ if(x.gz) sc-=0.4; });
  sc-=0.15*Math.round((8000-s.lp)/2500);
  const left=s.h.slice(); sets.forEach(n=>rm1(left,n));
  left.forEach(n=>sc+= n===KNIVES||n===DMA? 0.35 : n==="?"? 0.5 : n==="?+"? 0.8 : n===DM? (setES?0.6:0.4) : 0.3);
  sc-=0.01*s.steps.length;
  // tips for your opponent's turn
  if(setES){ const t=["On your opponent’s turn, flip Eternal Soul to Special Summon Dark Magician"+(s.h.includes(DM)?" from your hand":" from your GY")+"."];
    if(!dmToRevive) t[0]="On your opponent’s turn, flip Eternal Soul to add Dark Magic Attack or Thousand Knives.";
    else { if(circ) t.push("That sets off Dark Magical Circle: banish 1 of their cards."); if(s.fz===SALV&&gyDMG) t.push("Magician’s Salvation can then revive Dark Magician Girl."); if(gy.includes(TAL)&&s.lp>2500) t.push("You can also pay 2500 LP to Set Dark Magic Talisman from your GY."); }
    notes.push(t.join(" ")); notes.push("If Eternal Soul leaves the field face-up, all your monsters are destroyed."); }
  if(has(IOC)&&gyDM) notes.push("When they activate a monster effect, return Illusion of Chaos to your hand to revive Dark Magician and negate it.");
  if(has(TUMD)) notes.push("Timaeus the United Magical Dragon is unaffected by other cards until the end of your next turn, and can destroy 1 Spell/Trap on their turn.");
  if(has(DK)) notes.push("Dragon Knight stops them targeting or destroying your Spells and Traps.");
  if(stAll.includes(GAZE)&&gazeTgt()) notes.push("The Gaze of Timaeus is a Quick-Play: flip it on their turn to Fusion Summon. Dragon Knight counts as summoning Dark Magician"+(circ?", so Circle banishes a card":"")+".");
  if(tal) notes.push("Save Dark Magic Talisman for when they chain a monster effect to one of your Dark Magician cards.");
  return {score:sc, sets, notes, board:names};
}

// potential still in hand/field, used only to try promising moves first
function prio(s){ let p=0;
  p+=s.h.filter(n=>isMon(n)).length*0.5; if(!s.ns && s.h.some(n=>K(n)==="m")) p+=1;
  [SECR,GAZE,EYE,MAGI,CF,PREP,CIRC,SALV,SERV].forEach(n=>{ if(s.h.includes(n)) p+=0.4; });
  if(s.m.some(x=>x.n===TUD) && !s.o.timF) p+=1;
  return p; }
function solve(start,opt={}){
  const cap=opt.cap||150000, ms=opt.ms||1e9, t0=Date.now();
  const seen=new Set(); let best=null, nodes=0, stopped=false;
  const consider=s=>{ const f=finish(s); if(!best||f.score>best.score) best={...f,steps:s.steps.slice(),state:s}; };
  const dfs=s=>{
    if(stopped) return;
    if(++nodes>cap || (nodes%500===0 && Date.now()-t0>ms)){ stopped=true; return; }
    consider(s);
    for(const s2 of moves(s)){ const k=key(s2); if(seen.has(k)) continue; seen.add(k); dfs(s2); if(stopped) return; }
  };
  seen.add(key(start)); dfs(start);
  return {...best, nodes, complete:!stopped};
}
function solveBF(start,opt={}){
  const cap=opt.cap||20000, ms=opt.ms||1e9, t0=Date.now(), w=opt.w==null?1:opt.w;
  const seen=new Set([key(start)]); let best=null, nodes=0;
  const heap=[]; const push=(p,s)=>{ heap.push([p,s]); let i=heap.length-1; while(i>0){ const j=(i-1)>>1; if(heap[j][0]>=heap[i][0]) break; [heap[i],heap[j]]=[heap[j],heap[i]]; i=j; } };
  const pop=()=>{ const top=heap[0], last=heap.pop(); if(heap.length){ heap[0]=last; let i=0; for(;;){ const l=2*i+1, r=l+1; let m=i; if(l<heap.length&&heap[l][0]>heap[m][0]) m=l; if(r<heap.length&&heap[r][0]>heap[m][0]) m=r; if(m===i) break; [heap[i],heap[m]]=[heap[m],heap[i]]; i=m; } } return top[1]; };
  const ev=s=>{ const f=finish(s); if(!best||f.score>best.score) best={...f,steps:s.steps.slice(),state:s}; return f.score; };
  push(ev(start)+w*prio(start),start);
  while(heap.length){
    if(++nodes>cap || (nodes%300===0 && Date.now()-t0>ms)) break;
    const s=pop();
    for(const s2 of moves(s)){ const k=key(s2); if(seen.has(k)) continue; seen.add(k); push(ev(s2)+w*prio(s2),s2); }
  }
  return {...best,nodes,complete:!heap.length};
}
function solveMix(start,opt={}){
  const cap=opt.cap||20000, ms=opt.ms||1e9, t0=Date.now();
  const a=solveBF(start,{cap:Math.round(cap*0.7),ms:ms*0.7,w:1});
  const b=solve(start,{cap:Math.round(cap*0.3),ms:Math.max(50,ms-(Date.now()-t0))});
  const r=b.score>a.score? b : a; return {...r,nodes:a.nodes+b.nodes,complete:a.complete||b.complete};
}
function fromHand(hand){
  const d={...DECK}; hand.forEach(n=>d[n]--);
  return {h:hand.slice().sort(),d,top:[],g:[],b:[],m:[],st:[],fz:null,x:{...EXTRA},ns:0,xns:0,lp:8000,sa:0,o:{},lock:[],steps:[]};
}
// replays saved step texts from a real starting position, so every step is checked against this hand
const norm=t=>t.split(DMA).join(KNIVES);
function replay(start,steps){
  let s=start, i=0;
  while(i<steps.length){
    const ms=moves(s), n0=s.steps.length;
    const fits=(m,f)=>{ const a=m.steps.slice(n0); return a.length && a.every((t,j)=>f(t)===f(steps[i+j]||"")); };
    const pick=f=>ms.filter(m=>fits(m,f)).sort((a,b)=>b.steps.length-a.steps.length)[0];
    const hit=pick(x=>x)||pick(norm);
    if(!hit) return null; i+=hit.steps.length-n0; s=hit;
  }
  return s;
}
// Dark Magical Circle digs blind, so it should go first when it's in the opening hand
const CIRC_BLIND="Activate Dark Magical Circle: look at your top 3 cards";
function circleFirst(start,steps){
  const i=steps.findIndex(t=>t.startsWith(CIRC_BLIND)); if(i<=0) return steps;
  const re=[steps[i],...steps.slice(0,i),...steps.slice(i+1)];
  return replay(start,re)? re : steps;
}
return {solve,solveBF,solveMix,fromHand,finish,moves,resolve,key,replay,circleFirst,norm,C,DECK,EXTRA};
})();
if(typeof module!=="undefined") module.exports=SV;
