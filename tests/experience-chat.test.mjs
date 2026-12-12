import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {reportImprovement} from '../scripts/experience-chat.mjs';
test('chat distingue atributo, perícia aprimorada e aprendizado em português e inglês',async()=>{
 const messages=[];globalThis.foundry={utils:{escapeHTML:s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}};
 globalThis.ChatMessage={getSpeaker:({actor})=>({actor:actor.id}),create:async message=>messages.push(message)};
 const actor={id:'a',name:'<Maria>'};
 for(const lang of ['pt-BR','en']) {
  const dictionary=JSON.parse(fs.readFileSync(new URL(`../lang/${lang}.json`,import.meta.url)));
  globalThis.game={i18n:{localize:key=>dictionary[key]??key,format:(key,data)=>dictionary[key].replace(/\{(\w+)\}/g,(_,name)=>data[name])}};
  await reportImprovement(actor,{group:'attribute',id:'strength'});await reportImprovement(actor,{group:'weapon',id:'pistola'});await reportImprovement(actor,{group:'learn',id:'natacao'});
 }
 assert.match(messages[0].content,/&lt;Maria&gt; aprimorou sua Força/);assert.match(messages[1].content,/aprimorou sua perícia Pistola/);assert.match(messages[2].content,/aprendeu a perícia Natação/);
 assert.match(messages[3].content,/improved their Strength/);assert.match(messages[5].content,/learned the Swimming skill/);
 await reportImprovement(actor,null);assert.equal(messages.length,6);
});
