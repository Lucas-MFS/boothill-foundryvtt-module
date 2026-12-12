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
