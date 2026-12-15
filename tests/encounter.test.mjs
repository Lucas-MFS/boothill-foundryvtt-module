import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {combatantSide,encounterGroups,tiedSides,encounterPhases,encounterPeriod} from '../scripts/encounter-rules.mjs';
import {createEncounterClass} from '../scripts/encounter.mjs';
const member=(id,disposition,extra={})=>({id,token:{disposition},actor:{uuid:`Actor.${id}`},getFlag:()=>undefined,...extra});
test('lados vêm dos tokens, com substituição por encontro e exclusão dos derrotados',()=>{
  const a=member('a',1),b=member('b',-1),c=member('c',-1),d=member('d',0,{isDefeated:true});
  assert.deepEqual(encounterGroups([a,b,c,d]).map(g=>[g.id,g.members.length]),[['friendly',1],['hostile',2]]);
  assert.equal(combatantSide(member('e',-2)),'secret');
  assert.equal(combatantSide({...b,getFlag:()=> 'friendly'}),'friendly');
  assert.equal(combatantSide(member('f',undefined)),'neutral');
});
test('menor iniciativa declara primeiro; lances não são turnos individuais',()=>{
  const phases=encounterPhases('firefight',{friendly:6,hostile:2});
  assert.deepEqual(phases.slice(1,3),[{kind:'declare',side:'hostile'},{kind:'declare',side:'friendly'}]);
  assert.deepEqual(phases.filter(p=>p.kind==='beat').map(p=>p.beat),[1,2,3,4,5,6]);
  assert.deepEqual(phases.at(-1),{kind:'move'});
  const normal=encounterPhases('combat',{friendly:6,hostile:2});
  assert.deepEqual(normal.slice(3).map(p=>[p.kind,p.side]),[['fire','friendly'],['fire','hostile'],['move','friendly'],['move','hostile'],['delayed','friendly']]);
  assert.deepEqual(tiedSides({friendly:4,hostile:4,neutral:2}),['friendly','hostile']);
});
test('modo do combate só controla a régua de seus participantes',()=>{
  const actor={uuid:'Actor.a'},combat={started:true,combatants:[member('a',1)],getFlag:()=>({mode:'firefight'})};
  assert.equal(encounterPeriod(combat,actor),'firefight');
  assert.equal(encounterPeriod(combat,{uuid:'Actor.other'}),'combat');
  assert.equal(encounterPeriod({...combat,started:false},actor),'combat');
});
let dice,rolls,warnings;
beforeEach(()=>{
  dice=[6,2,5,1];rolls=[];warnings=[];
  globalThis.game={user:{isGM:true},settings:{get:()=> 'firefight'},users:[]};
  globalThis.ui={notifications:{warn:message=>warnings.push(message)}};
  globalThis.foundry={utils:{escapeHTML:String}};
  globalThis.Roll=class {constructor(formula){this.formula=formula;}async evaluate(){this.total=dice.shift()+Number(this.formula.split('+')[1]??0);return this;}async toMessage(data){rolls.push(data);}};
});
class BaseCombat {
  constructor(){this.round=0;this.turn=null;this.flags={};this.combatants=[member('a',1),member('b',-1),member('c',-1)];this.combatants.get=id=>this.combatants.find(c=>c.id===id);}
  get started(){return this.round>0;}
  getFlag(scope,key){return this.flags[scope]?.[key];}
  async update(changes){for(const [path,value] of Object.entries(changes)){const keys=path.split('.');let parent=this;for(const key of keys.slice(0,-1)) parent=parent[key]??={};parent[keys.at(-1)]=structuredClone(value);}return this;}
  async updateEmbeddedDocuments(type,changes){for(const change of changes) Object.assign(this.combatants.get(change._id),change);}
  async startCombat(){await this.update({round:1,turn:0});return this;}
  async nextRound(){await this.update({round:this.round+1,turn:0});return this;}
  async previousRound(){await this.update({round:Math.max(0,this.round-1),turn:null});return this;}
}
const Combat=createEncounterClass(BaseCombat);
test('uma rolagem por lado, Táticas persistente e fases mantêm a rodada até o fim do movimento',async()=>{
  const combat=new Combat();combat.flags={boothill:{encounter:{mode:'firefight',phase:0,round:0,scores:{},tactics:{hostile:true}}}};
  await combat.startCombat();
  assert.equal(rolls.length,2);assert.equal(combat.turn,null);
  assert.deepEqual(combat.combatants.map(c=>c.initiative),[6,3,3]);
  assert.equal(combat.getTimeDelta(1,null,2,null),1);
  for(let i=0;i<9;i++){await combat.nextTurn();assert.equal(combat.round,1);}
  assert.equal(combat.getFlag('boothill','encounter').phase,9);
  await combat.nextTurn();assert.equal(combat.round,2);assert.equal(rolls.length,4);
  assert.equal(combat.getFlag('boothill','encounter').phase,0);
  assert.equal(combat.getFlag('boothill','encounter').tactics.hostile,true);
});
test('empates exigem desempate explícito; jogador não pode avançar',async()=>{
  dice=[3,3,5,1];const combat=new Combat();await combat.startCombat();
  await combat.nextTurn();assert.equal(combat.getFlag('boothill','encounter').phase,0);assert.equal(warnings.length,1);
  await combat.bhRollSides({tiesOnly:true});await combat.nextTurn();assert.equal(combat.getFlag('boothill','encounter').phase,1);
  game.user.isGM=false;await combat.nextTurn();await combat.nextRound();await combat.rollAll();assert.equal(combat.round,1);assert.equal(rolls.length,4);
});
test('retroceder fase não mexe em rodada; edição manual vale para todo o lado',async()=>{
  const combat=new Combat();await combat.startCombat();await combat.setInitiative('b',7);
  assert.deepEqual(combat.combatants.map(c=>c.initiative),[6,7,7]);
  await combat.nextTurn();await combat.previousTurn();assert.equal(combat.round,1);assert.equal(combat.getFlag('boothill','encounter').phase,0);
  await combat.previousRound();assert.equal(combat.round,0);assert.deepEqual(combat.getFlag('boothill','encounter').scores,{});
});
test('falha de rolagem libera o controle para uma nova tentativa',async()=>{
  const combat=new Combat();Roll.prototype.evaluate=async function(){throw Error('dice failure');};
  await assert.rejects(combat.startCombat(),/dice failure/);
  Roll.prototype.evaluate=async function(){this.total=4;return this;};
  await combat.bhRollSides();assert.equal(rolls.length,2);
});
