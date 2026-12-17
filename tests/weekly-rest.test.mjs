import {test} from 'node:test';
import assert from 'node:assert/strict';
globalThis.foundry={applications:{api:{ApplicationV2:class{},HandlebarsApplicationMixin:Base=>Base}}};
const {weeklyRest,WeeklyRestWindow}=await import('../scripts/weekly-rest.mjs');
const example=()=>({points:8,temporary:2,mortal:false,locations:{head:{light:2,serious:0},chest:{light:0,serious:1}}});

test('atendimento: duas leves e uma grave recuperam cinco pontos e duas feridas',()=>{
  const h=example(), result=weeklyRest(h,{},true);
  assert.deepEqual(h,example());
  assert.equal(result.points,3);
  assert.equal(result.healed,2);
  assert.deepEqual(result.rows.flatMap(r=>r.icons.map(i=>i.healed)),[true,true,false]);
  assert.equal(result.changes['system.health.temporary'],0);
  assert.equal(result.changes['system.health.locations.head.light'],0);
});
test('sem atendimento: leves fecham na segunda semana, sem antecipar uma lesão nova',()=>{
  const h=example(), first=weeklyRest(h);
  assert.equal(first.healed,0);
  assert.equal(first.points,6);
  h.points=first.points+2;
  h.locations.head.light++;
  const second=weeklyRest(h,first.changes['flags.boothill.weeklyRest']);
  assert.equal(second.healed,2);
  assert.equal(second.points,5);
  assert.equal(second.changes['system.health.locations.head.light'],1);
  assert.equal(second.changes['system.health.locations.chest.serious'],undefined);
});
test('atendimento após meia recuperação não conta pontos em dobro',()=>{
  assert.equal(weeklyRest({...example(),points:6},{head:2},true).points,3);
});
test('graves terminam juntas ao zerar pontos, apenas com atendimento',()=>{
  const h={...example(),points:1,locations:{chest:{light:0,serious:2}}};
  assert.equal(weeklyRest(h).points,1);
  const plan=weeklyRest(h,{},true);
  assert.equal(plan.points,0);
  assert.equal(plan.healed,2);
  assert.equal(plan.changes['system.health.locations.chest.serious'],0);
});
test('sem ferimentos, com dano temporário e com ferimento mortal',()=>{
  const h={points:0,temporary:0,locations:{}};
  assert.ok(weeklyRest(h).blocked);
  assert.equal(weeklyRest({...h,temporary:3}).blocked,false);
  assert.ok(weeklyRest({...example(),mortal:true},{},true).blocked);
});
test('prévia sem gravação, recusa dados obsoletos e confirma só uma vez',async()=>{
  globalThis.ui={notifications:{warn(){}}};
  globalThis.game={i18n:{localize:key=>key}};
  const updates=[];
  const actor={system:{health:example()},isOwner:true,getFlag:()=>({}),update:async c=>updates.push(c)};
  const win=new WeeklyRestWindow(actor);
  win.element={querySelector:()=>({checked:true})};
  win.render=()=>win._prepareContext();
  win.close=async()=>{};
  await win.render();
  assert.equal(updates.length,0);
  actor.system.health.points=9;
  const submit=()=>WeeklyRestWindow.applyWeek.call(win);
  await submit();
  assert.equal(updates.length,0);
  await Promise.all([submit(),submit()]);
  assert.equal(updates.length,1);
  assert.equal(updates[0]['system.health.points'],4);
});
