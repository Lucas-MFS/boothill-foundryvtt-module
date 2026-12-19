import {syncAudioButton} from './weapon-audio-config.mjs';
import {t,distanceUnit} from './localization.mjs';
import {sceneDistanceFactor} from './movement-ruler.mjs';
import {throwBase} from './throwing.mjs';
import {succeeds,needsLuck} from './rules.mjs';
import {HIT_REGIONS,injuryResult,injuryCard} from './injury.mjs';
import {requestDamage,supportsHealth,queueWorldUpdate} from './damage.mjs';
import {d20,attachDice} from './d20.mjs';

const esc=value=>foundry.utils.escapeHTML(String(value));
const lightKey='equipmentLight';
export class EquipmentData extends foundry.abstract.TypeDataModel {
 static defineSchema(){
  const {StringField,NumberField}=foundry.data.fields;
  const num=(initial,integer=false,max)=>new NumberField({initial,integer,min:0,required:true,nullable:false,...(max?{max}:{})});
  return {
    kind:new StringField({initial:'light',required:true,nullable:false,choices:['light','explosive']}),
    price:num(0),weight:num(0),quantity:num(1,true),notes:new StringField({initial:''}),
    bright:num(5),dim:num(10),color:new StringField({initial:'#ffab56'}),
    animation:new StringField({initial:'torch',choices:['torch','pulse','none']}),intensity:num(5,true,10),
    sound:new StringField({initial:''}),soundVolume:num(.7,false,1)
  };
 }
 static validateJoint(data){
  if(data.kind==='light'&&data.dim<data.bright)throw Error(t('A luz fraca deve alcançar pelo menos a distância da luz intensa.'));
 }
}
export class EquipmentSheet extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.sheets.ItemSheetV2){
 static DEFAULT_OPTIONS={classes:['boothill','bh-weapon-sheet'],tag:'form',position:{width:430,height:430},window:{resizable:true},form:{submitOnChange:true,closeOnSubmit:false}};
 static PARTS={main:{template:'systems/boothill/templates/equipment.hbs'}};
 async _onRender(context,options){await super._onRender(context,options);syncAudioButton(this);}
 async _prepareContext(options){
  const item=this.document,system=item.system;
  return {...await super._prepareContext(options),item,system,isGM:game.user.isGM,editable:this.isEditable,unit:distanceUnit(),light:system.kind==='light',
    animations:Object.entries({torch:t('Chama'),pulse:t('Pulsar'),none:t('Sem animação')}).map(([id,label])=>({id,label,selected:id===system.animation}))};
 }
}
export function equipmentToken(actor,c=globalThis.canvas){
 if(!c?.ready)return null;
 const matches=c.tokens.placeables.filter(token=>token.actor===actor);
 const controlled=matches.filter(token=>token.controlled);
 return controlled.length===1?controlled[0].document:matches.length===1?matches[0].document:null;
}
export function equipmentRows(actor){
 const lit=equipmentToken(actor)?.getFlag?.('boothill',lightKey)?.id;
 return actor.items.filter(i=>i.type==='equipment').map(i=>({id:i.id,name:i.name,img:i.img,quantity:i.system.quantity,light:i.system.kind==='light',lit:i.id===lit}));
}
export function lightUpdate(token,item,factor){
 const active=token.getFlag('boothill',lightKey);
 if(active?.id===item.id)return {light:active.original,'flags.boothill.-=equipmentLight':null};
 const s=item.system;
 return {light:{bright:s.bright/factor,dim:s.dim/factor,color:s.color,angle:360,alpha:.5,negative:false,
   animation:{type:s.animation==='none'?null:s.animation,speed:5,intensity:s.intensity}},
   'flags.boothill.equipmentLight':{id:item.id,original:active?.original??token.light.toObject()}};
}
async function power(actor,item){
 const token=equipmentToken(actor);
 if(!token?.isOwner)return ui.notifications.warn(t('Selecione o token deste personagem na cena.'));
 await token.update(lightUpdate(token,item,sceneDistanceFactor(canvas.scene.grid.units)??1));
}
export async function createEquipment(){
 if(!this.isEditable)return;
 const [item]=await this.actor.createEmbeddedDocuments('Item',[{type:'equipment',name:t('Equipamento'),img:'icons/svg/item-bag.svg'}]);
 item?.sheet.render({force:true});
}

// Boot Hill 3e, Table 20. Rows by quantity, columns by distance.
const thresholds=[1,2,3,4,6,8,10,13,17,Infinity];
const distances=[1,2,4,8,16];
const table=[
 [[18,0],[12,0],[8,-1],[5,-2],[2,-3]],
 [[18,1],[14,0],[11,0],[8,-1],[2,-2]],
 [[20,2],[16,1],[13,0],[11,0],[3,-2]],
 [[20,3],[18,2],[15,0],[13,0],[4,-2]],
 [[20,4],[19,3],[17,1],[14,0],[6,-2]],
 [[20,4],[20,3],[19,2],[17,1],[8,-2]],
 [[20,4],[20,3],[20,3],[19,2],[10,-1]],
 [[20,4],[20,4],[20,4],[20,3],[13,0]],
 [[20,4],[20,4],[20,4],[20,3],[15,0]],
 [[20,4],[20,4],[20,4],[20,3],[17,1]]
];
export function blastEffect(quantity,distance){
 if(!Number.isInteger(quantity)||quantity<1||!Number.isFinite(distance)||distance<0)return null;
 const index=distances.findIndex(n=>distance<=n+1e-7);
 return index<0?null:table[thresholds.findIndex(n=>quantity<=n)][index];
}
const authority=()=>game.users.activeGM;
function regionData(name,x,y,level){
 const radius=16*canvas.dimensions.distancePixels/(sceneDistanceFactor(canvas.scene.grid.units)??1);
 return {name,color:'#cb582d',shapes:[{type:'circle',x,y,radius,gridBased:false}],levels:[level],
   displayMeasurements:true,visibility:CONST.REGION_VISIBILITY.ALWAYS};
}
async function prepareBlast(sheet,item,thrown){
 if(!globalThis.canvas?.ready||!authority())return ui.notifications.warn(t('Abra a cena com um mestre conectado.'));
 const actor=sheet.actor;
 const choice=await foundry.applications.api.DialogV2.prompt({
   window:{title:thrown?t('Arremessar'):t('Posicionar')},rejectClose:false,
   content:'<div class="form-group"><label>'+t('Quantidade')+'</label><input type="number" name="count" min="1" max="'+item.system.quantity+'" value="1" step="1"></div>'+
    (thrown?'<div class="form-group"><label>'+t('Modificador')+'</label><input type="number" name="modifier" value="0" step="1"></div>':''),
   ok:{label:t('Posicionar'),callback:(e,b,d)=>({count:Number(d.element.querySelector('[name=count]').value),modifier:Number(d.element.querySelector('[name=modifier]')?.value??0)})}
 });
 if(!choice||!Number.isInteger(choice.count)||choice.count<1||choice.count>item.system.quantity||!Number.isInteger(choice.modifier))return;
 const scene=canvas.scene.id,level=canvas.level.id;
 let preview;
 await sheet.minimize();
 try {preview=await canvas.regions.placeRegion(regionData(item.name,0,0,level),{create:false});}
 finally {await sheet.maximize();}
 if(!preview||canvas.scene.id!==scene)return;
 const {x,y}=preview.toObject().shapes[0];
 const request={item:item.uuid,scene,level,x,y,thrown,...choice};
 if(game.user.id===authority()?.id)return queueWorldUpdate(()=>deploy(request,game.user));
 if(!authority())return ui.notifications.warn(t('Abra a cena com um mestre conectado.'));
 await ChatMessage.create({content:t('Posicionamento solicitado ao mestre.'),whisper:[game.user.id,authority().id],flags:{boothill:{deployRequest:request}}});
}
export async function useEquipment(event,button){
 if(!this.isEditable||this._equipmentBusy)return;
 const item=this.actor.items.get(button.dataset.id);
 if(item?.type!=='equipment'||!item.system.quantity)return;
 this._equipmentBusy=true;
 try{
  if(item.system.kind==='light')await power(this.actor,item);
  else await prepareBlast(this,item,button.dataset.mode==='throw');
 }finally{this._equipmentBusy=false;}
}
async function deploy(req,user){
 const item=await fromUuid(req.item),actor=item?.actor;
 if(!['character','npc'].includes(actor?.type)||!actor?.testUserPermission(user,'OWNER')||item.type!=='equipment'||item.system.kind!=='explosive')return;
 const {count,modifier,x,y,level,scene,thrown}=req;
 if(!Number.isInteger(count)||count<1||count>item.system.quantity||!Number.isInteger(modifier)||![x,y].every(Number.isFinite))return;
 if(!canvas.ready||canvas.scene.id!==scene||canvas.level.id!==level){
   return ChatMessage.create({whisper:[user.id,game.user.id],content:t('O mestre precisa estar na mesma cena e nível. Tente novamente.')});
 }
 const rolls=[];
 let placed=true,summary='';
 if(thrown){
   const target=throwBase(actor.system)+modifier;
   const die=await new Roll('1d20').evaluate();
   rolls.push(die);
   const luck=needsLuck(die.total,target)?await new Roll('1d20').evaluate():null;
   if(luck)rolls.push(luck);
   placed=succeeds(die.total,target,luck?.total,actor.system.attributes.luck);
   summary='<p>'+t('Arremesso')+' · '+target+' / '+d20(die.total)+(luck?' · '+t('Sorte')+' '+d20(luck.total):'')+'</p>';
 }
 const title=item.name+' × '+count;
 const content='<article class="bh-roll-card"><h3>'+esc(title)+'</h3>'+summary+'<p>'+ (placed?t('Aguardando detonação'):t('Arremesso perdido, sem dano.'))+'</p></article>';
 const before=item.system.quantity;
 let region,spent=false;
 try{
  if(placed)[region]=await canvas.scene.createEmbeddedDocuments('Region',[{...regionData(title,x,y,level),flags:{boothill:{blast:{count,sound:item.system.sound,volume:item.system.soundVolume}}}}]);
  if(placed&&!region)throw Error('Region creation cancelled');
  if(item.system.quantity!==before||!await item.update({'system.quantity':before-count}))throw Error('Equipment quantity changed');
  spent=true;
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content,rolls,...(rolls.length?{style:CONST.CHAT_MESSAGE_STYLES.ROLL}:{}),
    flags:{boothill:{equipmentCard:true,...(placed?{blast:{region:region.uuid,title}}:{})}}});
 }catch(error){
  if(region)await region.delete();
  if(spent)await item.update({'system.quantity':before});
  ui.notifications.error(t('Falha ao posicionar equipamento.'));
  throw error;
 }
}
async function rollBlast(token,effect,distance,title){
 const [target,wound]=effect;
 const hit=await new Roll('1d20').evaluate(),rolls=[hit];
 const data={blast:true,title:title+' · '+token.name,die:hit.total,target,defectCleared:true,
   targetTokenUuid:token.document.uuid,animalTarget:['horse','wildAnimal'].includes(token.actor.type),
   note:distance.toFixed(1)+' '+distanceUnit(),shot:{wound,skill:0,mode:'fan',range:'close'}};
 if(hit.total<=target){
  const location=await new Roll('1d20').evaluate(),severity=await new Roll('1d6').evaluate();
  rolls.push(location,severity);
  const id=HIT_REGIONS.find(([,lo,hi])=>location.total>=lo&&location.total<=hi)[0];
  data.injury=injuryResult(severity.total,id,wound);
  data.locationDie=location.total;
  data.locationValue=location.total;
  data.bladeHit=true;
 }
 const {blastCard}=await import("./chat.mjs");
 const message=await ChatMessage.create({content:blastCard(data),rolls,style:CONST.CHAT_MESSAGE_STYLES.ROLL,
   whisper:token.document.hidden?game.users.filter(u=>u.isGM).map(u=>u.id):[],flags:{boothill:{check:data}}});
 if(data.injury)await requestDamage(message,token.document.uuid);
}
const resolving=new Set();
export async function resolveBlast(message,remove){
 if(game.user.id!==authority()?.id||resolving.has(message.id))return;
 resolving.add(message.id);
 try{
  const ref=message.getFlag('boothill','blast');
  if(!ref||ref.done||!message.author?.isGM)return;
  const region=await fromUuid(ref.region);
  const config=region?.getFlag('boothill','blast');
  if(!config||region.parent.id!==canvas.scene?.id||!Array.from(region.levels).some(l=>(l.id??l)===canvas.level.id))return ui.notifications.warn(t('Abra a cena e o nível do explosivo.'));
  const {x,y}=region.toObject().shapes[0];
  const factor=sceneDistanceFactor(canvas.scene.grid.units)??1;
  const targets=[];
  if(!remove){
   for(const token of canvas.tokens.placeables){
    if((token.document.level&&(token.document.level.id??token.document.level)!==canvas.level.id)||!supportsHealth(token.actor)||token.actor.isItemPile||token.actor.flags?.['item-piles']?.data?.enabled)continue;
    const distance=Math.hypot(token.center.x-x,token.center.y-y)*factor/canvas.dimensions.distancePixels;
    const effect=blastEffect(config.count,distance);
    if(effect)targets.push({token,distance,effect});
   }
   const rows=targets.map(({token,distance,effect},i)=>'<label class="form-group"><input type="checkbox" name="victim" value="'+i+'" checked> '+esc(token.name)+' · '+distance.toFixed(1)+' '+distanceUnit()+' · '+effect[0]+'/20</label>').join('');
   const selected=await foundry.applications.api.DialogV2.prompt({window:{title:t('Detonar')},rejectClose:false,
    content:'<p>'+t('Desmarque os alvos protegidos. Confirmar aplica os ferimentos.')+'</p>'+(rows||t('Nenhum alvo na área.')),
    ok:{label:t('Detonar'),callback:(e,b,d)=>Array.from(d.element.querySelectorAll('[name=victim]:checked'),el=>Number(el.value))}});
   if(!Array.isArray(selected))return;
   if(!region.parent.regions.has(region.id)||game.user.id!==authority()?.id)return;
   await message.setFlag('boothill','blast.done',true);
   if(config.sound)try{await foundry.audio.AudioHelper.play({src:config.sound,volume:config.volume??.7,loop:false},true);}catch(e){console.warn(e);}
   for(const index of selected){
    const {token,effect,distance}=targets[index];
    await rollBlast(token,effect,distance,ref.title);
   }
  }
  await region.delete();
  await message.update({'flags.boothill.blast.done':true,content:'<article class="bh-roll-card"><h3>'+esc(ref.title)+'</h3><p>'+(remove?t('Removido'):t('Detonado'))+'</p></article>'});
 }finally{resolving.delete(message.id);}
}
export function registerEquipment(){
 Hooks.on('createChatMessage',message=>{
  const req=message.getFlag('boothill','deployRequest');
  if(!req||game.user.id!==authority()?.id)return;
  queueWorldUpdate(async()=>{
    if(!message.author||typeof req.item!=='string')return;
    await deploy(req,message.author);
    await message.delete();
  });
 });
 Hooks.on('renderChatMessageHTML',(message,html)=>{
  if(!message.isContentVisible||!message.getFlag('boothill','equipmentCard'))return;
  const content=html.querySelector('.message-content');
  if(!content)return;
  attachDice(content,message);
  const ref=message.getFlag('boothill','blast');
  if(!ref||ref.done||!message.author?.isGM||game.user.id!==authority()?.id)return;
  const actions=document.createElement('div');
  actions.className='bh-melee-buttons';
  for(const remove of [false,true]){
   const b=document.createElement('button');
   b.type='button';b.textContent=remove?t('Remover'):t('Detonar');
   b.addEventListener('click',()=>resolveBlast(message,remove).catch(error=>{console.error(error);ui.notifications.error(error.message);}));
   actions.append(b);
  }
  content.append(actions);
 });
 Hooks.on('controlToken',token=>{
  for(const app of foundry.applications.instances.values())if(app.rendered&&app.actor===token.actor&&app.element?.querySelector('.bh-equipment'))app.render();
 });
 Hooks.on('updateToken',(token,changes)=>{
  if(!changes.flags?.boothill)return;
  for(const app of foundry.applications.instances.values())if(app.rendered&&app.actor===token.actor&&app.element?.querySelector('.bh-equipment'))app.render();
 });
 for(const hook of ['deleteItem','updateItem'])Hooks.on(hook,item=>{
  if(item.type!=='equipment'||!item.actor||game.user.id!==(authority()?.id??game.user.id))return;
  if(hook==='updateItem'&&item.system.kind==='light'&&item.system.quantity)return;
  for(const scene of game.scenes)for(const token of scene.tokens){
   if(token.actor?.uuid===item.actor.uuid&&token.getFlag('boothill',lightKey)?.id===item.id&&token.isOwner)token.update(lightUpdate(token,item,1));
  }
 });
}

