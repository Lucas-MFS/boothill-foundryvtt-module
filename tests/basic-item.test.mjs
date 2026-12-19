import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {inventoryItems} from '../scripts/ammunition-rules.mjs';

const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
test('item básico tem descrição HTML, preço e peso, além do nome nativo',async()=>{
  class Field {constructor(options){this.options=options;}}
  class RichText extends Field {}
  globalThis.foundry={abstract:{TypeDataModel:class{}},data:{fields:{NumberField:Field,HTMLField:RichText}},
    applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ItemSheetV2:class{_processFormData(e,f,data){return data;}async _prepareContext(){return {};}}},
      ux:{TextEditor:{implementation:{enrichHTML:async(html,options)=>options.secrets?html:'public'}}}}};
  const {BasicItemData,BasicItemSheet}=await import('../scripts/basic-item.mjs');
  const fields=BasicItemData.defineSchema();
  assert.deepEqual(Object.keys(fields).sort(),['description','price','quantity','weight']);
  assert.ok(fields.description instanceof RichText);
  for(const field of [fields.price,fields.weight])assert.equal(field.options.min,0);
  assert.deepEqual(JSON.parse(read('system.json')).documentTypes.Item.basic.htmlFields,['description']);
  const template=read('templates/basic-item.hbs');
  for(const name of ['name','system.price','system.weight','system.description'])assert.ok(template.includes('name="'+name+'"'));
  const sheet=new BasicItemSheet();
  sheet.document={isOwner:false,system:{description:'<p>secret</p>',schema:{fields}},getRollData:()=>({})};
  assert.equal((await sheet._prepareContext({})).description,'public');
  sheet.document.isOwner=true;
  assert.equal((await sheet._prepareContext({})).description,'<p>secret</p>');
});
test('roupa pesa uma unidade e não altera quantidade de munição',()=>{
  const items=[{type:'basic',name:'Colete',system:{weight:.525,price:2.25}},
    {type:'ammunition',system:{quantity:5,weight:.01}},{type:'weapon',system:{weight:1}}];
  const gear=inventoryItems({items});
  assert.deepEqual(gear.map(row=>row.quantity),[1,5,1]);
  assert.equal(gear[0].allowZero,false);
  assert.equal(gear[0].weapon,false);
  assert.equal(gear[0].documentItem,true);
  assert.equal(Math.round(gear.reduce((sum,row)=>sum+row.quantity*row.weight,0)*1000),1575);
});

test('arma marcial respeita faixas opcionais e peso unitário',async()=>{
 const {MartialData,throwBands}=await import('../scripts/basic-item.mjs');
 const schema=MartialData.defineSchema();
 for(const key of ['speed','price','wound','short','medium','long'])assert.ok(schema[key]);
 assert.deepEqual(throwBands({short:2,medium:4,long:8}),['short','long','extreme']);
 assert.deepEqual(throwBands({short:3,medium:2,long:8}),[]);
 assert.deepEqual(throwBands({short:3,medium:0,long:0}),['short']);
 assert.deepEqual(throwBands({}),[]);
 assert.equal(inventoryItems({items:[{type:'martial',system:{weight:2}}]})[0].weight,2);
});

test('observações marciais preservam HTML antigo até o texto ser editado',async()=>{
 const {MartialSheet}=await import('../scripts/basic-item.mjs');
 const sheet=new MartialSheet();
 const form={querySelector:()=>({defaultValue:'Antigo'})};
 const save=description=>sheet._processFormData(null,form,{system:{description,price:5}}).system;
 assert.deepEqual(save('Antigo'),{price:5});
 foundry.utils={escapeHTML:text=>text.replaceAll('<','&lt;').replaceAll('>','&gt;')};
 assert.equal(save('A\n<B>').description,'A<br>&lt;B&gt;');
 assert.equal(save('').description,'');
 const html=read('templates/basic-item.hbs');
 assert.match(html,/<textarea name="system.description" rows="2"/);
 for(const lang of ['pt-BR','en']){
   const dict=JSON.parse(read('lang/'+lang+'.json'));
   for(const [,key] of html.matchAll(/localize ['"]([^'"]+)['"]/g))assert.ok(dict[key],key);
 }
});

test('inventário usa quantidades salvas e peso unitário em todas as fichas',()=>{
 const items=['weapon','martial','basic','equipment','ammunition'].map((type,i)=>({type,system:{quantity:i===4?0:3,weight:0.5}}));
 const rows=inventoryItems({items});
 assert.deepEqual(rows.map(row=>row.quantity),[3,3,3,3,0]);
 assert.deepEqual(rows.map(row=>row.allowZero),[false,false,false,true,true]);
 assert.equal(rows.reduce((total,row)=>total+row.quantity*row.weight,0),6);
 for(const sheet of ['character','horse']){
   const template=read('templates/'+sheet+'.hbs');
   assert.ok(!template.includes('{{#if single}}'));
   assert.match(template,/data-field="quantity".*?{{#unless @root.editable}}disabled/);
 }
});
