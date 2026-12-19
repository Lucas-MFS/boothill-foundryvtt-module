import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ATTRIBUTES,NPC_ATTRIBUTES,generatedNpcScore,generatedScore} from '../scripts/rules.mjs';
test('NPC conserva os cinco atributos e acrescenta Ganância e Bravura',()=>{
 assert.deepEqual(Object.keys(NPC_ATTRIBUTES),[...Object.keys(ATTRIBUTES),'greed','bravery']);
 assert.equal(generatedNpcScore(5),5);assert.equal(generatedScore(5),10);
 assert.equal(generatedNpcScore(9,true),5);assert.throws(()=>generatedNpcScore(21));
});
test('modelos NPC e personagem são independentes e NPC compartilha saúde e combate',async()=>{
 class Field {constructor(options={}){this.options=options;}}
 class Schema extends Field {constructor(fields){super();this.fields=fields;}}
 class Sheet {async _prepareContext(){return {};}}
 const hooks={};globalThis.Hooks={once:(name,fn)=>hooks[name]=fn,on:(name,fn)=>{if(name==='preUpdateItem')hooks[name]=fn;}};
 globalThis.foundry={abstract:{TypeDataModel:class{}},data:{fields:{SchemaField:Schema,NumberField:Field,StringField:Field,BooleanField:Field,ArrayField:Field}},applications:{api:{ApplicationV2:Sheet,HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:Sheet,ItemSheetV2:Sheet},apps:{DocumentSheetConfig:{registerSheet:()=>{}}}}};
 globalThis.CONFIG={Actor:{dataModels:{}},Item:{dataModels:{}}};globalThis.Actor=class{};globalThis.Item=class{};
 const {CharacterSheet}=await import('../scripts/boothill.mjs');hooks.init();
 const {inventoryCapacity}=await import('../scripts/boothill.mjs');
 const load={attributes:{strength:12},carryCapacity:0};
 assert.equal(inventoryCapacity(load),12);
 load.attributes.strength=14;
 assert.equal(inventoryCapacity(load),14);
 assert.equal(inventoryCapacity({...load,carryCapacity:9}),9);
 assert.equal(inventoryCapacity({...load,manualCapacity:true}),0);
 globalThis.game={user:{isGM:false}};
 foundry.utils={expandObject:data=>data};
 for(const [type,key] of Object.entries({weapon:'model',equipment:'kind',ammunition:'ammoKind'})){
   const item={type,system:{[key]:'original'}};
   game.user.isGM=false;
   assert.equal(hooks.preUpdateItem(item,{system:{[key]:'changed'}}),false);
   assert.equal(hooks.preUpdateItem(item,{system:{[key]:'original',weight:1}}),undefined);
   game.user.isGM=true;
   assert.equal(hooks.preUpdateItem(item,{system:{[key]:'changed'}}),undefined);
 }
 delete foundry.utils;
 const pc=CONFIG.Actor.dataModels.character.defineSchema(),npc=CONFIG.Actor.dataModels.npc.defineSchema();
 assert.equal('greed' in pc.attributes.fields,false);assert.equal('greed' in npc.attributes.fields,true);
 assert.ok(npc.inventory);assert.ok(npc.carryCapacity);assert.equal('player' in npc.identity.fields,false);
 assert.deepEqual(Object.keys(npc.health.fields),Object.keys(pc.health.fields));
 globalThis.game={user:{isGM:true}};
 const sheet=new CharacterSheet();sheet.actor={getFlag:()=>undefined,type:'npc',system:{attributes:Object.fromEntries(Object.keys(NPC_ATTRIBUTES).map(id=>[id,5])),skills:{},trained:{},health:{points:0,temporary:0,locations:Object.fromEntries(['head','leftShoulder','rightShoulder','leftArm','rightArm','chest','abdomen','leftLeg','rightLeg'].map(id=>[id,{light:0,serious:0}]))},combat:{movement:'still',range:'short'},identity:{ambidextrous:false}},items:[]};
 assert.equal((await sheet._prepareContext({})).extraAttributes.length,2);
 assert.deepEqual((await sheet._prepareContext({})).extraAttributes.map(a=>a.icon),['hand-holding-dollar','face-angry']);
 sheet.isEditable=true;
 game.users=[{isGM:true,id:'gm'},{isGM:false,id:'player'}];
 game.i18n={localize:key=>key};
 const messages=[];
 globalThis.ChatMessage={getSpeaker:()=>({}),create:m=>messages.push(m)};
 globalThis.CONST={CHAT_MESSAGE_STYLES:{ROLL:5}};
 globalThis.Roll=class {async evaluate(){return {total:4}}};
 const button={dataset:{group:'attributes',id:'bravery'}};
 const check=shiftKey=>CharacterSheet.check.call(sheet,{shiftKey},button);
 await check(false);
 assert.equal(messages[0].flags.boothill.check.target,5);
 foundry.applications.api.DialogV2={prompt:async()=>null};
 await check(true);
 assert.equal(messages.length,1);
 foundry.applications.api.DialogV2.prompt=async({ok,content})=>{
   assert.equal(content.match(/type="checkbox"/g).length,10);
   return ok.callback(null,null,{element:{querySelector:selector=>{
     const id=selector.split('"')[1];
     return {checked:['avenge','unarmed'].includes(id),value:id==='companions'?9:3};
   }}});
 };
 await check(true);
 assert.equal(messages[1].flags.boothill.check.target,10);
 assert.deepEqual(messages[1].whisper,['gm']);
 assert.match(messages[1].content,/fa-face-angry/);
 delete game.i18n;
 game.user.isGM=false;assert.equal((await sheet._prepareContext({})).extraAttributes.length,0);
});

test('desvincular montaria remove só o vínculo e encerra movimento montado',async()=>{
 const {CharacterSheet}=await import('../scripts/boothill.mjs');let changes;
 const sheet=new CharacterSheet();sheet.isEditable=true;
 sheet.actor={system:{combat:{movement:'gallop'}},update:async value=>{changes=value;}};
 await CharacterSheet.removeMount.call(sheet);
 assert.deepEqual(changes['system.mount'],{uuid:'',tokenUuid:'',mounted:false});assert.equal(changes['system.combat.movement'],'still');
 changes=null;sheet.isEditable=false;await CharacterSheet.removeMount.call(sheet);assert.equal(changes,null);
});

test('Cavalo tem atributos próprios, inventário e regiões compatíveis com dano',async()=>{
 const {HorseSheet,HORSE_ATTRIBUTES,HORSE_SKILLS}=await import('../scripts/boothill.mjs');
 const schema=CONFIG.Actor.dataModels.horse.defineSchema();
 assert.deepEqual(Object.keys(schema.attributes.fields),['strength','coordination','intelligence','luck']);
 assert.deepEqual(Object.keys(schema.skills.fields),Object.keys(HORSE_SKILLS));
 assert.ok(schema.inventory);assert.ok(schema.tricks);assert.equal('identity' in schema,false);
 const sheet=new HorseSheet();sheet.isEditable=true;
 sheet.actor={type:'horse',system:{attributes:{strength:20,coordination:12,intelligence:5,luck:10},skills:{},trained:{},tricks:[],inventory:[{id:'rope',name:'Corda',quantity:2,weight:1.5}],health:{points:1,temporary:2,locations:Object.fromEntries(Object.keys(schema.health.fields.locations.fields).map(id=>[id,{light:0,serious:0}]))}},items:[]};
 const context=await sheet._prepareContext();assert.equal(context.totalWeight,3);assert.equal(context.health.total,3);assert.equal(context.locations.find(l=>l.id==='leftArm').label,'Dianteira esq.');assert.equal(context.locations.find(l=>l.id==='rightLeg').label,'Traseira dir.');assert.equal(context.attributes.length,Object.keys(HORSE_ATTRIBUTES).length);
 assert.equal(context.skills.length,0);sheet._editingSkills=true;assert.equal((await sheet._prepareContext({})).skills.length,4);sheet._editingSkills=false;sheet.actor.system.trained.herding=true;assert.deepEqual((await sheet._prepareContext({})).skills.map(s=>s.id),['herding']);
});

test('soltar Cavalo cria referência sem copiar ator e inicia desmontado',async()=>{
 const {CharacterSheet}=await import('../scripts/boothill.mjs');
 const sheet=new CharacterSheet();sheet.isEditable=true;let change;
 sheet.actor={type:'character',update:async value=>{change=value;}};
 const horse={type:'horse',uuid:'Actor.horse',token:{uuid:'Scene.s.Token.h'}};
 assert.equal(await sheet._onDropActor(null,horse),horse);
 assert.deepEqual(change,{'system.mount':{uuid:'Actor.horse',tokenUuid:'Scene.s.Token.h',mounted:false}});
});
test('vínculo abre a mesma cópia de montaria usada no deslocamento',async()=>{
 const {CharacterSheet}=await import('../scripts/boothill.mjs');
 const base={id:'h',uuid:'Actor.h',name:'Cavalo',system:{health:{points:0},attributes:{strength:20}}};let opened=false;
 const actual={...base,uuid:'Scene.s.Token.h.Actor.h',system:{health:{points:3},attributes:{strength:20}},sheet:{render:()=>{opened=true;}}};
 const token={uuid:'Scene.s.Token.h',name:'Cavalo da cena',actor:actual};
 globalThis.fromUuid=async uuid=>uuid===base.uuid?base:uuid===token.uuid?token:actual;
 globalThis.canvas={scene:{tokens:[token]}};
 const sheet=new CharacterSheet();sheet.actor={system:{mount:{uuid:base.uuid,tokenUuid:token.uuid,mounted:true}}};
 const mount=await sheet.mountContext();assert.equal(mount.health.points,3);assert.equal(mount.sourceUuid,actual.uuid);
 await sheet.openMount();assert.equal(opened,true);
});

test('remoção de inventário separa armas incorporadas, itens manuais e permissões',async()=>{
 const {CharacterSheet,HorseSheet}=await import('../scripts/boothill.mjs');
 for(const Sheet of [CharacterSheet,HorseSheet]) {
  const deleted=[],updates=[];
  const sheet=new Sheet();sheet.isEditable=true;
  sheet.actor={items:new Map([['gun',{type:'weapon'}]]),system:{inventory:[{id:'rope'},{id:'keep'}]},deleteEmbeddedDocuments:async(...args)=>deleted.push(args),update:async data=>updates.push(data)};
  const event={stopPropagation:()=>{}};
  await CharacterSheet.removeGear.call(sheet,event,{dataset:{id:'gun',weapon:'true'}});
  assert.deepEqual(deleted,[['Item',['gun']]]);assert.equal(updates.length,0);
  await CharacterSheet.removeGear.call(sheet,event,{dataset:{id:'rope',weapon:'false'}});
  assert.deepEqual(updates,[{'system.inventory':[{id:'keep'}]}]);
  await CharacterSheet.removeGear.call(sheet,event,{dataset:{id:'missing',weapon:'true'}});assert.equal(deleted.length,1);
  sheet.isEditable=false;
  await CharacterSheet.removeGear.call(sheet,event,{dataset:{id:'gun',weapon:'true'}});assert.equal(deleted.length,1);
 }
});

test('animal selvagem possui saúde de quadrúpede e modificadores próprios',async()=>{
 const {WildAnimalData,WildAnimalSheet}=await import('../scripts/boothill.mjs');
 const schema=WildAnimalData.defineSchema();
 assert.deepEqual(Object.keys(schema.animal.fields),['attack','severity','defense']);
 assert.equal(Object.keys(schema.health.fields.locations.fields).length,9);
 assert.equal(WildAnimalSheet.DEFAULT_OPTIONS.actions.attackAnimal instanceof Function,true);
 assert.equal(WildAnimalSheet.PARTS.main.template,'systems/boothill/templates/wild-animal.hbs');
});
test('arma marcial usa rapidez, arremesso e ferimento no chat sem gastar o item',async()=>{
 const {CharacterSheet}=await import('../scripts/boothill.mjs');
 const {attackMelee}=await import('../scripts/melee-actions.mjs');
 const sheet=new CharacterSheet(),item={id:'a',type:'martial',name:'Lança',img:'test.webp',system:{speed:2,wound:3,throwWound:-1,short:4,medium:8,long:12}};
 sheet.isEditable=true;
 sheet.submit=async()=>{};
 sheet.actor={uuid:'Actor.one',type:'character',getFlag:()=>undefined,items:[item],system:{attributes:{strength:12,coordination:10,luck:4},skills:{arremesso:12,'faca-espada':5},trained:{arremesso:true},identity:{},combat:{movement:'still'},health:{points:0,temporary:0,locations:Object.fromEntries(['head','leftShoulder','rightShoulder','leftArm','rightArm','chest','abdomen','leftLeg','rightLeg'].map(id=>[id,{light:0,serious:0}]))}}};
 sheet.actor.items.get=()=>item;
 const defender={...sheet.actor,uuid:'Actor.two'};
 game.user.targets=[{document:{uuid:'Token.two',actor:defender}}];
 game.i18n={localize:key=>key};
 const checks=[];
 globalThis.ChatMessage={getSpeaker:()=>({}),create:m=>checks.push(m.flags.boothill.check)};
 globalThis.Roll=class {async evaluate(){return {total:12}}};
 foundry.applications.api.DialogV2.prompt=async()=>({band:'long',modifier:-2});
 assert.equal(sheet.rapidityFor(item).total,12);
 await CharacterSheet.throwMartial.call(sheet,{}, {dataset:{id:'a'}});
 assert.equal(checks[0].target,8);
 assert.equal(checks[0].shot.wound,-1);
 assert.equal(checks[0].shot.range,'long');
 await attackMelee.call(sheet,{}, {dataset:{mode:'knife',id:'a'}});
 assert.equal(checks[1].bladeHit,true);
 assert.match(checks[1].title,/Lança/);
 assert.equal(sheet.actor.items.length,1);
});
test('arremesso sem treino, distâncias da cena, limites de alcance',async()=>{
 const {throwBase,measuredBand,throwScene,penalty}=await import('../scripts/throwing.mjs');
 const system={short:2,medium:4,long:8};
 assert.equal(throwBase({attributes:{coordination:13},skills:{},trained:{}}),5);
 assert.deepEqual([2,2.1,4,4.1,8,9].map(d=>measuredBand(system,d)),['short','long','long','extreme','extreme',undefined]);
 assert.deepEqual(Object.values(penalty),[0,-2,-5]);
 const actor={},target={center:{x:200,y:200},document:{}};
 globalThis.canvas={ready:true,scene:{grid:{units:'ft'}},grid:{size:100,measurePath:()=>({distance:12})},tokens:{placeables:[{actor,center:{x:0,y:0}}]}};
 assert.equal(measuredBand(system,throwScene(actor,target).distance),'long');
 delete globalThis.canvas;
});
test('Item Piles só recebe uma transferência após criar destino válido',async()=>{
 const {dropThrown}=await import('../scripts/throwing.mjs');
 const item={id:'faca'},actor={items:new Map([[item.id,item]])};
 let calls=0;
 const token={actor:{items:new Map()},isOwner:true,delete:async()=>{token.removed=true}};
 globalThis.fromUuid=async()=>token;
 const api={createItemPile:async()=>false,transferItems:async()=>{calls++;return false}};
 await assert.rejects(dropThrown(actor,item,{api}));
 assert.equal(calls,0);
 api.createItemPile=async()=>({tokenUuid:'Token.pile'});
 await assert.rejects(dropThrown(actor,item,{api}));
 assert.equal(token.removed,true);
 assert.ok(actor.items.has(item.id));
 api.transferItems=async(source,dest,ids)=>{
   assert.deepEqual(ids,['faca']);
   dest.actor.items.set(item.id,source.items.get(item.id));
   source.items.delete(item.id);
   return [item];
 };
 await dropThrown(actor,item,{api});
 assert.equal(actor.items.size,0);
 assert.equal(token.actor.items.size,1);
 await assert.rejects(dropThrown(actor,item,{api}));
 delete globalThis.fromUuid;
});

test('diálogo de arremesso usa somente alcance e modificador',async()=>{
 const {throwDialog}=await import('../scripts/throwing.mjs');
 foundry.applications.api.DialogV2.prompt=async({content,ok})=>{
   assert.equal(content.match(/<label/g).length,2);
   assert.match(content,/BOOTHILL.Text.7eee82f2/);
   assert.match(content,/BOOTHILL.Text.6844e764/);
   assert.doesNotMatch(content,/ yd|<output|<p>|%/);
   return ok.callback(null,null,{element:{querySelector:()=>({value:'-1'})}});
 };
 const result=await throwDialog({name:'Faca',system:{short:2,medium:4,long:8}},{distance:3});
 assert.deepEqual(result,{band:'long',modifier:-1});
});
test('alcances em cada limite, inclusive distância mínima e máxima',async()=>{
 const {firearmBand}=await import('../scripts/throwing.mjs');
 const w={short:10,long:20,extreme:55};
 assert.deepEqual([2,2.1,10,10.1,20,20.1,55,55.1,null].map(d=>firearmBand(w,d,'long')),
   ['close','short','short','long','long','extreme','extreme','beyond','long']);
});
test('distância automática por arma, alcance salvo no chat e bloqueio antes de gastar munição',async()=>{
 const {CharacterSheet}=await import('../scripts/boothill.mjs');
 const sheet=new CharacterSheet();
 sheet.submit=async()=>{};
 sheet.isEditable=true;
 const gun={id:'gun',type:'weapon',name:'Revólver',system:{equipped:true,model:'singleAction',short:10,long:20,extreme:55,ammo:6,capacity:6,roundsPerLoad:3,turnsPerLoad:1},update:async data=>{gun.system.ammo=data['system.ammo'];}};
 const second={...gun,id:'second',system:{...gun.system,short:5,long:10,extreme:20}};
 const items=[gun,second];
 items.get=id=>items.find(i=>i.id===id);
 sheet.actor={type:'character',getFlag:()=>undefined,items,system:{attributes:{coordination:10,luck:5,strength:10},skills:{pistola:2},identity:{ambidextrous:true},combat:{primaryWeapon:'gun',range:'short',movement:'still'},health:{locations:{},points:0,temporary:0}}};
 let distance=15;
 globalThis.canvas={ready:true,scene:{grid:{units:'m'}},grid:{measurePath:()=>({distance})},tokens:{placeables:[{actor:sheet.actor,center:{x:0,y:0}}]}};
 globalThis.ui={notifications:{warn:()=>{}}};
 const target={center:{x:1,y:1},document:{uuid:'Token.target'}};
 game.user.targets=new Set([target]);
 assert.equal(sheet.chanceFor(gun,'aimed').total,10);
 assert.equal(sheet.chanceFor(second,'aimed').total,7);
 const checks=[];
 globalThis.ChatMessage={getSpeaker:()=>({}),create:m=>checks.push(m.flags.boothill.check)};
 globalThis.Roll=class{async evaluate(){return {total:20}}};
 const fire=()=>CharacterSheet.shoot.call(sheet,{}, {dataset:{id:'gun',mode:'aimed'}});
 await fire();
 assert.equal(checks[0].shot.range,'long');
 assert.equal(checks[0].shot.targetTokenUuid,'Token.target');
 assert.equal(gun.system.ammo,5);
 distance=56;
 await fire();
 assert.equal(checks.length,1);
 assert.equal(gun.system.ammo,5);
 game.user.targets.clear();
 assert.equal(sheet.chanceFor(gun,'aimed').range,'short');
 delete globalThis.canvas;
});
test('arco usa Arquearia, consome só flechas e transfere uma por disparo com recuperação',async()=>{
 const {CharacterSheet}=await import('../scripts/boothill.mjs');
 const {WEAPON_MODELS}=await import('../scripts/weapon-rules.mjs');
 const {reserves,reloadWithReserve}=await import('../scripts/ammunition-rules.mjs');
 const {handsRequired}=await import('../scripts/combat-rules.mjs');
 const sheet=new CharacterSheet();
 sheet.submit=async()=>{};sheet.isEditable=true;
 const bow={type:'weapon',name:'Arco',id:'b',system:{...WEAPON_MODELS.bow,model:'bow',ammo:0,equipped:true}};
 const arrow={type:'ammunition',id:'a',system:{quantity:3,ammoKind:'arrow'},update:async data=>{arrow.system.quantity=data['system.quantity'];}};
 const cartridge={type:'ammunition',id:'c',system:{quantity:10}};
 const items=[bow,arrow,cartridge];
 items.get=id=>items.find(i=>i.id===id);items.has=id=>!!items.get(id);
 const actor=sheet.actor={type:'npc',items,getFlag:()=>undefined,system:{attributes:{coordination:12,strength:10,luck:5},health:{locations:{},points:0,temporary:0},identity:{},combat:{range:'short'},skills:{arquearia:4,pistola:0,rifle:1}}};
 assert.equal(handsRequired(bow.system),2);
 assert.deepEqual(reserves(actor,bow.system),[arrow]);
 assert.deepEqual(reserves(actor,{model:'singleAction'}),[cartridge]);
 assert.equal(await reloadWithReserve(bow,{}),null);
 const cards=[],drops=[];
 const target={document:{uuid:'Token.target'},center:{x:200,y:200}};
 game.user.targets=new Set([target]);
 game.users=[{active:true,isGM:true}];
 let recover=false;
 game.settings={get:(ns,k)=>k==='recoverArrows'&&recover};
 game.itempiles={API:{createItemPile:async()=>({tokenUuid:'Token.ground'}),transferItems:async(source,dest,entries)=>{drops.push(entries);arrow.system.quantity-=entries[0].quantity;return entries;}}};
 globalThis.canvas={ready:true,scene:{id:'scene',grid:{units:'m'}},grid:{size:100,measurePath:()=>({distance:35})},tokens:{placeables:[{actor,center:{x:0,y:0}}]}};
 globalThis.fromUuid=async()=>({actor:{items:new Map()}});
 globalThis.ChatMessage={getSpeaker:()=>({}),create:m=>cards.push(m)};
 globalThis.Roll=class{async evaluate(){return {total:20}}};
 const shoot=()=>CharacterSheet.shoot.call(sheet,{}, {dataset:{id:'b',mode:'aimed'}});
 assert.equal(sheet.chanceFor(bow,'fan'),null);
 await shoot();
 assert.equal(cards[0].flags.boothill.check.target,14);
 assert.equal(cards[0].flags.boothill.check.shot.wound,-1);
 assert.doesNotMatch(cards[0].content,/data-bh-defect/);
 assert.equal(arrow.system.quantity,2);
 assert.equal(drops.length,0);
 recover=true;
 await shoot();
 assert.deepEqual(drops,[[{_id:'a',quantity:1}]]);
 assert.equal(arrow.system.quantity,1);
 assert.equal(cartridge.system.quantity,10);
 assert.equal(bow.system.ammo,0);
 delete globalThis.canvas;delete globalThis.fromUuid;
});
test('equipamentos usam a mesma pilha no inventário e no painel, sem duplicar o peso',async()=>{
 const {equipmentRows,blastEffect,EquipmentData}=await import('../scripts/equipment.mjs');
 const {inventoryItems}=await import('../scripts/ammunition-rules.mjs');
 assert.equal(CONFIG.Item.dataModels.equipment,EquipmentData);
 for(const type of ['character','npc']){
  const actor={type,items:[{type:'equipment',id:'item',name:'Dinamite',system:{weight:0.5,quantity:3,kind:'explosive'}}]};
  assert.equal(equipmentRows(actor)[0].id,inventoryItems(actor)[0].id);
  assert.equal(inventoryItems(actor).reduce((total,i)=>total+i.weight*i.quantity,0),1.5);
 }
 assert.deepEqual(blastEffect(3,6),[11,0]);
 assert.deepEqual(blastEffect(1,1),[18,0]);
 assert.deepEqual(blastEffect(18,16),[17,1]);
 assert.equal(blastEffect(1,16.1),null);
 assert.equal(blastEffect(0,1),null);
});
test('iluminação usa o token selecionado e restaura a fonte anterior mesmo após troca',async()=>{
 const {lightUpdate,equipmentToken}=await import('../scripts/equipment.mjs');
 const original={dim:2,bright:1,color:'#123456',animation:{type:'pulse'}};
 let flag;
 const actor={},token={light:{toObject:()=>original},getFlag:()=>flag};
 const c={ready:true,tokens:{placeables:[{actor,document:token},{actor,document:{}}]}};
 assert.equal(equipmentToken(actor,c),null);
 c.tokens.placeables[0].controlled=true;
 assert.equal(equipmentToken(actor,c),token);
 const a={id:'a',system:{dim:8,bright:4,color:'#ffcc00',animation:'torch',intensity:5}};
 const on=lightUpdate(token,a,1);
 assert.equal(on.light.dim,8);
 flag=on['flags.boothill.equipmentLight'];
 const b={...a,id:'b'};
 token.light.toObject=()=>on.light;
 flag=lightUpdate(token,b,1)['flags.boothill.equipmentLight'];
 assert.deepEqual(lightUpdate(token,b,1).light,original);
});
test('posicionamento cancelado não consome a pilha, confirmação cria uma região e um cartão',async()=>{
 const {useEquipment}=await import('../scripts/equipment.mjs');
 const actor={type:'character',testUserPermission:()=>true},item={type:'equipment',actor,uuid:'Item.test',name:'Dinamite',system:{kind:'explosive',quantity:4},update:async d=>{item.system.quantity=d['system.quantity'];return item;}};
 actor.items={get:()=>item};
 const sheet={actor,isEditable:true,minimize:async()=>{},maximize:async()=>{}};
 const cards=[],regions=[];
 game.user={id:'gm',isGM:true};game.users={activeGM:game.user};
 globalThis.fromUuid=async()=>item;
 globalThis.CONST={REGION_VISIBILITY:{ALWAYS:1}};
 globalThis.ChatMessage={getSpeaker:()=>({}),create:async data=>cards.push(data)};
 foundry.utils={escapeHTML:s=>s};
 foundry.applications.api.DialogV2.prompt=async()=>({count:2,modifier:0});
 globalThis.canvas={ready:true,level:{id:'lvl'},dimensions:{distancePixels:25},regions:{placeRegion:async()=>null},scene:{id:'scene',grid:{units:'m'},createEmbeddedDocuments:async(type,rows)=>{regions.push(...rows);return [{uuid:'Region.1'}]}}};
 const place=()=>useEquipment.call(sheet,{}, {dataset:{mode:'place',id:'test'}});
 await place();assert.equal(item.system.quantity,4);
 canvas.regions.placeRegion=async()=>({toObject:()=>({shapes:[{x:20,y:40}]})});
 await place();
 assert.equal(regions.length,1);
 assert.equal(regions[0].shapes[0].radius,400);
 assert.equal(item.system.quantity,2);
 assert.equal(cards[0].flags.boothill.blast.region,'Region.1');
 delete globalThis.canvas;delete globalThis.fromUuid;
});
test('detonação respeita revisão, alcance e resolução única pelo mestre',async()=>{
 const {resolveBlast}=await import('../scripts/equipment.mjs');
 const {HIT_REGIONS}=await import('../scripts/injury.mjs');
 const actor={type:'npc',system:{health:{points:0,locations:Object.fromEntries(HIT_REGIONS.map(([k])=>[k,{light:0,serious:0}]))}}};
 const tokens=[2,5,18].map((x,i)=>({actor,name:'NPC '+i,document:{uuid:'Token.'+i},center:{x,y:0}}));
 const scene={id:'scene',grid:{units:'m'},regions:new Set(['r'])};
 const region={getFlag:()=>({count:1}),parent:scene,levels:new Set(['level']),id:'r',toObject:()=>({shapes:[{x:0,y:0}]}),delete:async()=>scene.regions.delete('r')};
 globalThis.canvas={level:{id:'level'},scene,dimensions:{distancePixels:1},tokens:{placeables:tokens}};
 globalThis.fromUuid=async()=>region;
 const ref={region:'Region.r',title:'Teste'},cards=[];
 const message={author:{isGM:true},id:'m',getFlag:()=>ref,setFlag:async()=>{ref.done=true;},update:async()=>{}};
 globalThis.ChatMessage={create:async data=>cards.push(data)};
 globalThis.CONST={CHAT_MESSAGE_STYLES:{ROLL:5}};
 globalThis.Roll=class{async evaluate(){return {total:19}}};
 foundry.applications.api.DialogV2.prompt=async()=>null;
 await resolveBlast(message,false);
 assert.equal(scene.regions.size,1);
 foundry.applications.api.DialogV2.prompt=async({content})=>{assert.match(content,/NPC 1/);assert.doesNotMatch(content,/NPC 2/);return [0];};
 await resolveBlast(message,false);
 await resolveBlast(message,false);
 assert.equal(scene.regions.size,0);
 assert.equal(cards.length,1);
 assert.equal(cards[0].flags.boothill.check.target,12);
 delete globalThis.canvas;delete globalThis.fromUuid;
});

test('som do explosivo usa só um arquivo e preserva o volume zero',async()=>{
 const {WeaponAudioConfig}=await import('../scripts/weapon-audio-config.mjs');
 let saved;
 const modal=new WeaponAudioConfig({type:'equipment',system:{kind:'explosive',sound:'old.ogg'},isOwner:true,update:data=>saved=data});
 const context=await modal._prepareContext();
 assert.equal(context.src,'old.ogg');
 assert.equal(context.volume,70);
 assert.equal(context.explosion,true);
 modal.close=()=>{};
 modal.values=kind=>{assert.equal(kind,undefined);return {src:'new.ogg',volume:0};};
 await WeaponAudioConfig.save.call(modal);
 assert.deepEqual(saved,{'system.sound':'new.ogg','system.soundVolume':0});
});
