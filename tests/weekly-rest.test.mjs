import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preview,fresh,remaining,reconcile} from '../scripts/recovery.mjs';
import {healthSummary,movementDistances} from '../scripts/combat-rules.mjs';
import {healthDamage} from '../scripts/damage.mjs';
const example=()=>({points:7,temporary:0,mortal:false,locations:{abdomen:{light:2,serious:1},leftShoulder:{light:2,serious:0}}});
function update(h,changes){
  const copy=structuredClone(h);
  for(const [key,value] of Object.entries(changes)){
    if(!key.startsWith('system.health.'))continue;
    const path=key.split('.').slice(2),last=path.pop();
    path.reduce((v,k)=>v[k],copy)[last]=value;
  }
  return copy;
}
const rest=(h,d,c)=>update(h,preview(h,d,c).changes);
test('7 pontos, quatro leves e uma grave: recuperação independente',()=>{
  const h=example(), a=preview(h,7,false),b=preview(h,7,true);
  assert.deepEqual(h,example());
  assert.deepEqual([a.points,a.healed,a.total],[5,0,5]);
  assert.deepEqual([b.points,b.healed,b.total],[2,4,5]);
  assert.equal(b.rows.flatMap(r=>r.icons).filter(w=>w.healed).length,4);
  assert.equal(rest(h,14,false).points,3);
  assert.equal(rest(h,21,true).points,0);
});
test('fracionar os dias não muda a recuperação e o atendimento acelera leves',()=>{
  let h=example();
  for(let i=0;i<7;i++)h=rest(h,1,false);
  assert.deepEqual(h,rest(example(),7,false));
  h=rest(example(),4,false);
  assert.equal(preview(h,3,true).healed,0);
  assert.equal(preview(h,5,true).healed,4);
  assert.equal(remaining(rest(h,3,true).wounds.find(w=>w.kind==='serious')),36);
});
test('graves de 3 e 5 pontos fecham em datas diferentes e sem transferência',()=>{
  const h={...example(),points:8,locations:{abdomen:{light:0,serious:2}},wounds:[fresh('abdomen','serious',3),fresh('abdomen','serious',5)]};
  const after=rest(h,21,true);
  assert.equal(after.points,2);
  assert.equal(after.locations.abdomen.serious,1);
  assert.equal(after.wounds[0].damage,5);
  assert.equal(rest(after,14,true).wounds.length,0);
});
test('golpe novo na mesma região mantém o progresso antigo e o dano real',()=>{
  let h=rest(example(),7,false);
  h=update(h,healthDamage(h,{id:'abdomen',total:2}).changes);
  const after=rest(h,7,false);
  assert.equal(after.locations.abdomen.light,1);
  assert.equal(after.wounds.find(w=>w.kind==='light').damage,2);
  assert.equal(after.points,4);
});
test('fichas semanais preservam meia recuperação e não repetem a migração',()=>{
  const h={...example(),points:1,locations:{abdomen:{light:1,serious:0}}};
  const plan=preview(h,3,false,{abdomen:1});
  assert.equal(plan.changes['flags.boothill.-=weeklyRest'],null);
  const next=update(h,plan.changes);
  assert.equal(preview(next,4,false).healed,1);
  assert.equal(reconcile(next).estimated,false);
});
test('risco de sepse interrompe o período no 21º dia e estabilização libera cura',()=>{
  const h=rest(example(),14,false),p=preview(h,30,false);
  assert.equal(p.elapsed,7);
  assert.equal(p.checks.length,1);
  p.checks[0].stable=true;
  assert.equal(rest(update(h,p.changes),7,false).points,2);
  assert.equal(preview(h,21,true).checks.length,0);
});
test('penalidades deixam de contar em 7 e 14 dias, movimento normaliza',()=>{
  const h={...example(),locations:{leftLeg:{light:4,serious:1},rightLeg:{light:0,serious:0}}};
  assert.equal(healthSummary(rest(h,7,false),15).penalty,-4);
  const after=rest(h,14,true);
  assert.equal(healthSummary(after,15).penalty,0);
  assert.equal(movementDistances(after)[1].combat,6);
});
test('dias inválidos, mortal, dano temporário, totais inconsistentes e zero',()=>{
  for(const n of [0,-1,NaN,1.5,Infinity])assert.throws(()=>preview(example(),n,false));
  assert.ok(preview({...example(),mortal:true},7,true).blocked);
  const h={points:0,temporary:0,locations:{}};
  assert.ok(preview(h,1,false).blocked);
  assert.ok(preview({...h,points:2},1,false).blocked);
  assert.equal(rest({...h,temporary:10},1,false).temporary,0);
  const zero={...h,locations:{head:{light:1,serious:0}},wounds:[fresh('head','light',0)]};
  assert.equal(preview(zero,7,true).healed,1);
});
test('não grava prévia, rejeita estado obsoleto e evita clique duplo',async()=>{
  globalThis.foundry={applications:{api:{ApplicationV2:class{},HandlebarsApplicationMixin:Base=>Base}}};
  globalThis.ui={notifications:{warn(){}}};
  globalThis.game={i18n:{localize:key=>key}};
  const {RestWindow}=await import('../scripts/weekly-rest.mjs');
  const updates=[];
  const actor={system:{health:example(),attributes:{luck:10}},isOwner:true,getFlag:()=>({}),update:async c=>updates.push(c)};
  const win=new RestWindow(actor);
  win.render=()=>win._prepareContext();
  win.close=async()=>{};
  win.refresh=()=>preview(actor.system.health,7,true);
  await win.render();
  assert.equal(updates.length,0);
  actor.system.health.temporary=2;
  const submit=()=>RestWindow.applyRest.call(win);
  await submit();
  assert.equal(updates.length,0);
  await Promise.all([submit(),submit()]);
  assert.equal(updates.length,1);
  assert.equal(updates[0]['system.health.points'],2);
});

test('trocar de atendimento para repouso comum não mantém bônus nem perde progresso',()=>{
  const h=rest(example(),7,true);
  const next=rest(h,4,false);
  assert.equal(next.points,2);
  assert.equal(next.wounds[0].progress,7);
  assert.equal(next.wounds[0].untreated,4);
  assert.equal(rest(next,7,true).points,1);
});
