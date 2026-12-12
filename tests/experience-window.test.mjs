import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('botões do template trocam todas as categorias sem usar ações reservadas do Foundry',async()=>{
 class App {async render(){this.context=await this._prepareContext();}}
 globalThis.foundry={applications:{api:{ApplicationV2:App,HandlebarsApplicationMixin:Base=>Base}}};
 globalThis.game={i18n:{lang:'pt-BR',localize:key=>key}};
 const {ExperienceWindow}=await import('../scripts/experience.mjs');
 const actor={name:'Teste',isOwner:true,system:{identity:{xp:1000},attributes:{strength:12,coordination:12,observation:12},skills:{pistola:2,cavalgar:10},trained:{cavalgar:true}},getFlag:()=>[]};
 const window=new ExperienceWindow(actor);
 const template=fs.readFileSync(new URL('../templates/experience.hbs',import.meta.url),'utf8');
 const [,action]=template.match(/role="tab" data-action="([^"]+)"/);
 assert.ok(!['tab','close','toggleControls'].includes(action));
 const handler=ExperienceWindow.DEFAULT_OPTIONS.actions[action];assert.equal(typeof handler,'function');
 for(const [category,expected]of [['weapon','pistola'],['work','cavalgar'],['learn','rifle'],['attribute','strength']]) {
  await handler.call(window,{button:0},{dataset:{id:category}});
  assert.ok(window.context.rows.some(row=>row.id===expected),category);
  assert.equal(window.context.tabs.find(tab=>tab.id===category).active,true);
  assert.equal(window.context.learn,category==='learn');
 }
 assert.equal(actor.system.identity.xp,1000);
});

test('comprar anuncia a melhoria somente após atualizar a ficha; cancelar não anuncia',async()=>{
 const {ExperienceWindow}=await import('../scripts/experience.mjs');const messages=[];let confirmed=false,updated=false;
 globalThis.game.i18n.format=(key,{name,label})=>`${name} aprimorou sua ${label}.`;
 foundry.utils={escapeHTML:s=>s.replaceAll('<','&lt;').replaceAll('>','&gt;')};
 foundry.applications.api.DialogV2={confirm:async()=>confirmed};
 globalThis.ChatMessage={getSpeaker:({actor})=>({actor:actor.id}),create:async message=>{assert.equal(updated,true);messages.push(message);}};
 globalThis.ui={notifications:{warn:message=>assert.fail(message)}};
 const actor={id:'xp',uuid:'Actor.xp-chat',name:'<João>',type:'character',isOwner:true,system:{identity:{xp:1000},attributes:{strength:12,coordination:12,observation:12},skills:{},trained:{}},getFlag:()=>[],update:async changes=>{updated=true;actor.system.identity.xp=changes['system.identity.xp'];actor.system.attributes.strength=changes['system.attributes.strength'];}};
 const window=new ExperienceWindow(actor),button={disabled:false,dataset:{id:'strength'}};
 await ExperienceWindow.buy.call(window,{},button);assert.equal(messages.length,0);assert.equal(updated,false);
 confirmed=true;await ExperienceWindow.buy.call(window,{},button);
 assert.equal(messages.length,1);assert.equal(messages[0].content,'<p>&lt;João&gt; aprimorou sua Força.</p>');assert.equal(actor.system.identity.xp,500);
});
