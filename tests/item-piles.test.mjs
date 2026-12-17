import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerItemPiles,itemPilesConfig,enablePileDrag} from '../scripts/item-piles.mjs';

test('integração opcional registra os tipos do manifesto e os campos reais',()=>{
  assert.doesNotThrow(()=>registerItemPiles());
  let config;
  globalThis.game={itempiles:{API:{addSystemIntegration:c=>config=c}}};
  registerItemPiles();
  const types=JSON.parse(readFileSync(new URL('../system.json',import.meta.url))).documentTypes;
  assert.ok(Object.hasOwn(types.Actor,config.ACTOR_CLASS_TYPE));
  for(const key of ['ITEM_CLASS_LOOT_TYPE','ITEM_CLASS_WEAPON_TYPE','ITEM_CLASS_EQUIPMENT_TYPE'])assert.ok(Object.hasOwn(types.Item,config[key]));
  assert.equal(config.CURRENCIES[0].data.path,'system.money');
  assert.equal(config.CURRENCIES[0].abbreviation.replace('{#}',2.25),'2.25 USD');
  assert.equal(config.CURRENCY_DECIMAL_DIGITS,0.01);
  assert.equal(config.ITEM_PRICE_ATTRIBUTE,'system.price');
  assert.equal(config.ITEM_QUANTITY_ATTRIBUTE,'system.quantity');
  assert.deepEqual(config.UNSTACKABLE_ITEM_TYPES,['weapon','basic']);
  assert.ok(config.ITEM_SIMILARITIES.includes('system.caliber'));
  assert.ok(config.ITEM_SIMILARITIES.includes('system.price'));
});

test('transferência não altera a origem e mantém os cartuchos carregados',()=>{
  const transform=itemPilesConfig().ITEM_TRANSFORMER;
  const source={type:'weapon',system:{ammo:4,equipped:true,ammunitionId:'old',price:15.5}};
  assert.deepEqual(transform(source).system,{ammo:4,equipped:false,ammunitionId:'',price:15.5});
  assert.equal(source.system.equipped,true);
  assert.equal(source.system.ammunitionId,'old');
  const ammo={type:'ammunition',system:{quantity:40}};
  assert.equal(transform(ammo),ammo);
  assert.deepEqual(transform({}),{});
});

test('arraste envia UUID do item do ator apenas para proprietário com o módulo',()=>{
  const button={dataset:{id:'123'},querySelectorAll:()=>[]};
  const root={querySelectorAll:()=>[button]};
  const data={type:'Item',uuid:'Actor.abc.Item.123'};
  const actor={isOwner:true,items:new Map([['123',{toDragData:()=>data}]])};
  globalThis.game={};
  enablePileDrag(root,actor);
  assert.equal(button.draggable,undefined);
  game.itempiles={API:{}};
  enablePileDrag(root,{...actor,isOwner:false});
  assert.equal(button.draggable,undefined);
  enablePileDrag(root,actor);
  assert.equal(button.draggable,true);
  let payload;
  button.ondragstart({dataTransfer:{setData:(type,value)=>{assert.equal(type,'text/plain');payload=JSON.parse(value);}}});
  assert.deepEqual(payload,data);
});
