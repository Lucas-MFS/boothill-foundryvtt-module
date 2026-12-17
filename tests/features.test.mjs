import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,eligible,pileChanges,reconcile,registerLoot} from '../scripts/corpse-loot.mjs';
import {registerTheme} from '../scripts/sheet-theme.mjs';

globalThis.CONFIG={specialStatusEffects:{DEFEATED:'dead'}};
const hooks={},options={},values={...defaults};
globalThis.Hooks={on:(name,fn)=>{hooks[name]=fn;}};
globalThis.game={users:[],settings:{register:(_,k,opt)=>options[k]=opt,get:(_,k)=>values[k]}};
registerLoot();

function doc(){
  return {flags:{},texture:{src:'original.png'},async update(changes){
    for(const [path,value] of Object.entries(changes)){
      const parts=path.split('.'),k=parts.pop();
      const target=parts.reduce((t,p)=>t[p]??={},this);
      if(k.startsWith('-='))delete target[k.slice(2)];
      else target[k]=value;
    }
  }};
}
function npc(){
  return {...doc(),token:doc(),isToken:true,type:'npc',effects:[],statuses:new Set(),items:new Set(['weapon']),
    system:{money:12,health:{mortal:true,points:0,temporary:0,locations:{}},attributes:{strength:10}},
    async toggleStatusEffect(status){
      this.statuses.add(status);
      const e={flags:{},setFlag:(scope,key,v)=>e.flags[scope]={[key]:v},delete:()=>{this.effects=[];this.statuses.clear();}};
      this.effects.push(e);
      return e;
    }};
}
const api={unrenderItemPileInterface:async()=>{}};
test('Loot is opt-in for player characters, owned NPCs and unconscious actors',()=>{
  const a=npc();
  assert.ok(eligible(a,defaults));
  assert.ok(!eligible({...a,hasPlayerOwner:true},defaults));
  assert.ok(!eligible({...a,type:'character'},defaults));
  assert.ok(eligible({...a,type:'character'},{...defaults,lootPlayers:true}));
  assert.ok(!eligible({...a,type:'horse'},defaults));
  a.system.health.mortal=false;
  a.system.health.temporary=10;
  assert.ok(!eligible(a,defaults));
  assert.ok(eligible(a,{...defaults,lootUnconscious:true}));
  a.system.health.temporary=9;
  assert.ok(!eligible(a,{...defaults,lootUnconscious:true}));
});
test('Unlinked loot is reversible without restoring spent money or transferred items',async()=>{
  const a=npc(),t=a.token;
  t.flags['item-piles']={data:{distance:4,custom:17}};
  await reconcile(a,[t],defaults,api);
  assert.equal(t.flags['item-piles'].data.enabled,true);
  assert.equal(t.flags['item-piles'].data.distance,1);
  assert.equal(t.texture.src,'original.png');
  assert.equal(a.flags['item-piles'],undefined);
  assert.deepEqual(pileChanges(t,defaults,true),{});
  await reconcile(a,[t],{...defaults,lootKeepImage:false,lootMoney:false},api);
  assert.equal(t.texture.src,'icons/svg/chest.svg');
  assert.deepEqual(t.flags['item-piles'].data.overrideCurrencies,[]);
  assert.equal(a.effects.length,1);
  a.items.clear();a.system.money=3;a.system.health.mortal=false;
  await reconcile(a,[t],defaults,api);
  assert.equal(a.effects.length,0);
  assert.equal(t.texture.src,'original.png');
  assert.deepEqual(t.flags['item-piles'].data,{distance:4,custom:17});
  assert.equal(a.items.size,0);
  assert.equal(a.system.money,3);
});
test('Linked tokens share one pile and cannot be deleted on empty',async()=>{
  const a=npc();a.token=null;a.isToken=false;
  const tokens=[doc(),doc()];
  await reconcile(a,tokens,{...defaults,lootDeleteEmpty:true},api);
  assert.equal(a.flags['item-piles'].data.deleteWhenEmpty,'false');
  assert.ok(tokens.every(t=>!t.flags['item-piles']));
  assert.equal(hooks['item-piles-preDeleteItemPile']({actor:a}),false);
  await reconcile(a,[],defaults,api);
  assert.equal(a.flags['item-piles'].data.enabled,undefined);
});
test('Manual piles, existing death markers and missing module',async()=>{
  const a=npc(),t=a.token;
  t.flags['item-piles']={data:{enabled:true,type:'merchant'}};
  await reconcile(a,[t],defaults,api);
  assert.equal(t.flags['item-piles'].data.type,'merchant');
  assert.equal(a.effects.length,0);
  delete t.flags['item-piles'];
  a.statuses.add('dead');
  await reconcile(a,[t],defaults,null);
  assert.deepEqual(t.flags,{});
  a.system.health.mortal=false;
  await reconcile(a,[t],defaults,api);
  assert.ok(a.statuses.has('dead'));
});
test('World settings limit cash transfers and prevent deleting nonempty corpses',async()=>{
  assert.ok(Object.keys(defaults).every(k=>options[k].scope==='world'&&options[k].restricted));
  const a=npc();
  await reconcile(a,[a.token],defaults,api);
  values.lootMoney=false;values.lootDeleteEmpty=true;
  assert.equal(hooks['item-piles-preTransferCurrencies'](a),false);
  assert.equal(hooks['item-piles-preTransferEverything'](a,{attributeDeltas:{'system.money':-12}}),false);
  assert.equal(hooks['item-piles-preTransferCurrencies'](npc()),undefined);
  a.items.clear();
  assert.equal(hooks['item-piles-preDeleteItemPile']({actor:a}),false);
  a.system.money=0;
  assert.equal(hooks['item-piles-preDeleteItemPile']({actor:a}),undefined);
  Object.assign(values,defaults);
});
test('Theme stays local, restores on ready and updates without rerender',()=>{
  const root={};
  globalThis.document={documentElement:{classList:{toggle:(name,value)=>root[name]=value}}};
  registerTheme();
  assert.equal(options.sheetTheme.scope,'client');
  assert.equal(options.sheetTheme.default,'default');
  values.sheetTheme='dark';hooks.ready();
  assert.equal(root['bh-dark'],true);
  options.sheetTheme.onChange('default');
  assert.equal(root['bh-dark'],false);
});
