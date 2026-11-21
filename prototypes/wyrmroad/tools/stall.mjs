import { loadData, loadT } from './botrun.mjs';
import { createBrawl, step } from '../js/sim/brawl.js';
import { chapterGear } from '../js/sim/items.js';
// Finds fights that never end: no kill for 30 s. Bots wear the previous chapter's set at Fine (as tools/botrun.mjs).
const [chapter='millbrook', n='4', seed='2'] = process.argv.slice(2);
const data=loadData(), T=loadT(); const ch=data.chapters.chapters.find(c=>c.id===chapter);
const cls=['vanguard','arcanist','duelist','warden'];
const G=createBrawl({data,T,chapter,seed:+seed,heroes:Array.from({length:+n},(_,i)=>({pid:'p'+i,cls:cls[i%4],level:ch.level,gear:chapterGear(data.items,cls[i%4],Math.max(0,data.chapters.chapters.indexOf(ch)-1)),ctrl:'bot'}))});
// progress = a kill, or a boss brought to a new low (a long boss fight that keeps losing health is not a stall)
let last=0, hits=0; const low=new Map();
while(!G.over && G.t<900){ step(G,{}); for(const e of G.events){ if(e.type==='kill') last=G.t; if(e.type==='hit') hits++; }
  for(const f of G.foes) if(f.boss && f.team===1 && f.hp < (low.get(f.id) ?? Infinity) - f.max*0.01){ low.set(f.id,f.hp); last=G.t; }
  if(G.t-last>30){ console.log('STALL t',G.t.toFixed(0),'phase',G.phase,'sec',G.secI,'cam',G.camX.toFixed(1),'hits',hits);
    for(const f of G.foes) console.log(' foe',f.kind,f.state,'x',f.x.toFixed(1),'y',f.y.toFixed(2),'z',f.z.toFixed(1),'hp',f.hp+'/'+f.max,'inv',f.invT.toFixed(2),'dir',f.dir,'token',f.ai?.token);
    for(const h of G.heroes) console.log(' hero',h.cls,h.state,'x',h.x.toFixed(1),'z',h.z.toFixed(1),'dir',h.dir,'mv',h.mv?.anim);
    break; } }
