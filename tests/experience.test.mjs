import {test} from 'node:test';
import assert from 'node:assert/strict';
import {improvementCost,experienceChoice,experienceChoices,spendExperience} from '../scripts/experience-rules.mjs';
function character(xp=2000){
 const history=[];const actor={type:'character',uuid:'Actor.xp-test',isOwner:true,system:{identity:{xp},attributes:{strength:15,coordination:12,observation:10,luck:10,stature:5},skills:{pistola:4,cavalgar:15},trained:{cavalgar:true}},getFlag:()=>history,updates:[]};
 actor.update=async changes=>{actor.updates.push(changes);for(const[key,value]of Object.entries(changes)){if(key.startsWith('flags.')){history.splice(0,history.length,...value);continue;}const parts=key.split('.');let data=actor;for(const part of parts.slice(0,-1))data=data[part]??=( {} );data[parts.at(-1)]=value;}};
 return actor;
}
test('custos usam o novo nível, com faixas distintas para atributo, trabalho e arma',()=>{
 assert.equal(improvementCost('attribute',15),500);assert.equal(improvementCost('attribute',16),1000);assert.equal(improvementCost('attribute',20),1500);
 assert.equal(improvementCost('work',15),100);assert.equal(improvementCost('work',16),200);assert.equal(improvementCost('work',20),300);
 assert.equal(improvementCost('weapon',4),100);assert.equal(improvementCost('weapon',5),300);assert.equal(improvementCost('weapon',7),500);
 const actor=character();assert.equal(experienceChoice(actor.system,'attribute','luck'),null);assert.equal(experienceChoice(actor.system,'attribute','stature'),null);
 assert.equal(experienceChoices(actor.system,'attribute').length,3);
});
test('compra desconta XP junto com a melhoria e registra o gasto em uma atualização',async()=>{
 const actor=character();const result=await spendExperience(actor,'attribute','strength');
 assert.equal(result.cost,1000);assert.equal(actor.system.identity.xp,1000);assert.equal(actor.system.attributes.strength,16);assert.equal(actor.updates.length,1);assert.equal(actor.getFlag().length,1);
 await spendExperience(actor,'weapon','pistola');assert.equal(actor.system.identity.xp,700);assert.equal(actor.system.skills.pistola,5);
});
test('aprender trabalho gera nível, ativa treinamento e respeita Literatura; arma nova começa em 1',async()=>{
 const actor=character(1000);
 await assert.rejects(spendExperience(actor,'learn','medicina'),/disponível/);
 const result=await spendExperience(actor,'learn','natacao',{roll:async()=>({total:11})});
 assert.equal(result.after,13);assert.equal(actor.system.skills.natacao,13);assert.equal(actor.system.trained.natacao,true);assert.equal(actor.system.identity.xp,750);
 await spendExperience(actor,'learn','rifle',{roll:async()=>assert.fail('arma não rola 2d10')});assert.equal(actor.system.skills.rifle,1);assert.equal(actor.system.identity.xp,500);
});
test('cancelamento, falta de XP, permissão e mudanças durante a compra não descontam pontos',async()=>{
 const actor=character(2000);
 assert.equal(await spendExperience(actor,'work','cavalgar',{confirm:async()=>false}),null);assert.equal(actor.updates.length,0);
 actor.system.identity.xp=100;await assert.rejects(spendExperience(actor,'attribute','strength'),/insuficiente/);assert.equal(actor.updates.length,0);
 actor.isOwner=false;await assert.rejects(spendExperience(actor,'work','cavalgar'),/não pode/);actor.isOwner=true;
 actor.system.identity.xp=2000;await assert.rejects(spendExperience(actor,'work','cavalgar',{confirm:async()=>{actor.system.skills.cavalgar=16;return true;}}),/ficha mudou/);assert.equal(actor.system.identity.xp,2000);assert.equal(actor.updates.length,0);
});
test('cliques simultâneos não executam a mesma compra duas vezes',async()=>{
 const actor=character();let release;const first=spendExperience(actor,'work','cavalgar',{confirm:()=>new Promise(resolve=>release=resolve)});
 assert.equal(await spendExperience(actor,'work','cavalgar'),null);release(true);await first;assert.equal(actor.updates.length,1);assert.equal(actor.system.identity.xp,1800);
});
