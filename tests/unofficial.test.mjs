import {test} from 'node:test';
import assert from 'node:assert/strict';
import {creationSummary} from '../scripts/rules.mjs';

test('Charme é opcional, restrito ao mestre e preserva a soma de criação',async()=>{
  class Field {constructor(options){this.options=options;}}
  class Schema {constructor(fields){this.fields=fields;}}
  class App {}
  const hooks={},registered={},menus={};
  globalThis.Hooks={once:(k,fn)=>hooks[k]=fn,on:()=>{}};
  globalThis.foundry={abstract:{TypeDataModel:class{}},data:{fields:{SchemaField:Schema,NumberField:Field,StringField:Field,BooleanField:Field,ArrayField:Field}},applications:{instances:new Map(),api:{ApplicationV2:App,HandlebarsApplicationMixin:b=>b},sheets:{ActorSheetV2:App,ItemSheetV2:App},apps:{DocumentSheetConfig:{registerSheet(){}}}}};
  globalThis.CONFIG={Actor:{dataModels:{}},Item:{dataModels:{}}};
  globalThis.Actor=class{};
  globalThis.Item=class{};
  let enabled=false,recovery=false;
  globalThis.game={user:{isGM:true},users:[],i18n:{localize:k=>k==='BOOTHILL.Unofficial.Charm'?'Charm':k},settings:{
    register:(ns,k,o)=>registered[k]=o,registerMenu:(ns,k,o)=>menus[k]=o,
    get:(ns,k)=>k==='recoverArrows'?recovery:k==='unofficialCharm'&&enabled,set:(ns,k,v)=>{if(k==='recoverArrows')recovery=v;else {enabled=v;registered[k].onChange(v);}}
  }};
  const {CharacterSheet}=await import('../scripts/boothill.mjs');
  hooks.init();
  const setting=registered.unofficialCharm,menu=menus.unofficial;
  assert.ok(setting.restricted&&menu.restricted);
  assert.equal(setting.scope,'world');
  assert.equal(setting.default,false);
  assert.equal(registered.recoverArrows.default,false);
  assert.equal(registered.recoverArrows.restricted,true);
  const input={checked:true},arrow={checked:true},form={querySelector:s=>s.includes('arrows')?arrow:input};
  const save=()=>menu.type.DEFAULT_OPTIONS.form.handler(null,form);
  game.user.isGM=false;
  await save();
  assert.equal(enabled,false);
  assert.equal(recovery,false);
  game.user.isGM=true;
  const data={strength:10,coordination:10,observation:10,stature:5,luck:5,charm:17};
  assert.equal(creationSummary(data,{}).total,40);
  assert.equal(creationSummary(data,{}).budget,10);
  for(const type of ['character','npc']){
    const sheet=new CharacterSheet();
    sheet.actor={type,system:{attributes:data}};
    assert.equal(CONFIG.Actor.dataModels[type].defineSchema().attributes.fields.charm.options.initial,0);
    assert.ok(!('charm' in sheet.attributeLabels));
    input.checked=true;arrow.checked=true;
    await save();
    assert.equal(recovery,true);
    assert.equal(sheet.attributeLabels.charm,'Charm');
    assert.deepEqual(Object.keys(sheet.visibleAttributes),['strength','coordination','observation','charm','stature','luck']);
    let update;
    sheet.actor.update=changes=>{update=changes;};
    sheet.isEditable=true;
    foundry.applications.api.DialogV2={confirm:async()=>true};
    globalThis.ChatMessage={getSpeaker:()=>({})};
    const messages=[];
    globalThis.Roll=class {
      async evaluate(){return {total:10,toMessage:async({flavor})=>messages.push(flavor)};}
    };
    await CharacterSheet.generate.call(sheet);
    assert.match(messages[3],/fa-champagne-glasses.*Charm/);
    const {rollCard,ATTRIBUTE_ICONS}=await import('../scripts/chat.mjs');
    for(const attributeId of [...Object.keys(sheet.attributeLabels),'intelligence']){
      const card=rollCard({attributeId,title:'<Test>',target:10,die:4,luck:5});
      assert.ok(card.includes('fa-'+ATTRIBUTE_ICONS[attributeId]));
      assert.ok(card.includes('&lt;Test&gt;'));
    }
    assert.equal(update['system.attributes.charm'],type==='npc'?10:13);
    menu.type.DEFAULT_OPTIONS.actions.reset.call({element:form});
    assert.equal(enabled,true);
    await save();
    assert.equal(recovery,false);
    assert.ok(!('charm' in sheet.attributeLabels));
    await CharacterSheet.generate.call(sheet);
    assert.ok(!('system.attributes.charm' in update));
    assert.equal(data.charm,17);
  }
});
