import {healthSummary} from './combat-rules.mjs';

export const defaults={
  lootNPC:true,lootPlayers:false,lootUnconscious:false,lootNearby:true,
  lootMoney:true,lootDeleteEmpty:false,lootKeepImage:true
};
const settings=()=>Object.fromEntries(Object.keys(defaults).map(k=>[k,game.settings.get('boothill',k)]));
const holder=actor=>actor?.token??actor;
const saved=doc=>doc?.flags?.boothill?.corpseLoot;
const pile=doc=>doc?.flags?.['item-piles']?.data??{};
const managed=actor=>saved(holder(actor));
const chest='icons/svg/chest.svg';

export function eligible(actor,prefs){
  if(!['character','npc'].includes(actor?.type))return false;
  if(!(actor.type==='character'||actor.hasPlayerOwner?prefs.lootPlayers:prefs.lootNPC))return false;
  const {health,attributes}=actor.system;
  return health.mortal||(prefs.lootUnconscious&&healthSummary(health,attributes.strength).unconscious);
}

// Item Piles reads synthetic actors from the token and linked actors from the world document.
// Keep only the original values of the keys we manage. Never copy inventory or currency.
export function pileChanges(doc,prefs,canDelete){
  const old=saved(doc),data=pile(doc),changes={};
  if(!prefs){
    if(!old)return changes;
    for(const [key,value] of Object.entries(old)){
      changes['flags.item-piles.data.'+(value===null?'-=':'')+key]=value;
    }
    changes['flags.boothill.-=corpseLoot']=null;
    return changes;
  }
  if(!old&&data.enabled)return changes;
  const fields={enabled:true,type:'pile',distance:prefs.lootNearby?1:0,
    deleteWhenEmpty:String(canDelete&&prefs.lootDeleteEmpty),displayOne:false,
    showItemName:false,overrideSingleItemScale:false,macro:'',
    shareItemsEnabled:false,shareCurrenciesEnabled:false,takeAllEnabled:true,
    splitAllEnabled:prefs.lootMoney,overrideCurrencies:prefs.lootMoney?false:[],
    overrideSecondaryCurrencies:prefs.lootMoney?false:[]};
  if(!old)changes['flags.boothill.corpseLoot']=Object.fromEntries(Object.keys(fields).map(k=>[k,data[k]??null]));
  for(const [key,value] of Object.entries(fields)){
    if(JSON.stringify(data[key])!==JSON.stringify(value))changes['flags.item-piles.data.'+key]=value;
  }
  return changes;
}

async function appearance(token,replace){
  const original=token.flags?.boothill?.lootImage;
  if(replace&&!original&&token.texture.src!==chest){
    await token.update({'flags.boothill.lootImage':token.texture.src,'texture.src':chest});
  }else if(!replace&&original){
    const changes={'flags.boothill.-=lootImage':null};
    if(token.texture.src===chest)changes['texture.src']=original;
    await token.update(changes);
  }
}

function linkedTokens(actor){
  return game.scenes.contents.flatMap(s=>s.tokens.filter(t=>t.actorLink&&t.actorId===actor.id));
}

export async function reconcile(actor,tokens,prefs,api){
  if(!['character','npc'].includes(actor?.type))return;
  const doc=holder(actor);
  if(!saved(doc)&&(pile(doc).enabled||pile(actor).enabled))return;
  const mortal=actor.system.health.mortal;
  const status=CONFIG.specialStatusEffects?.DEFEATED||'dead';
  const marker=actor.effects.find(e=>e.flags?.boothill?.deathMarker);
  if(mortal&&tokens.length&&!actor.statuses.has(status)&&!marker){
    const effect=await actor.toggleStatusEffect(status,{active:true,overlay:true});
    const created=effect?.setFlag?effect:actor.effects.find(e=>e.statuses?.has(status));
    await created?.setFlag?.('boothill','deathMarker',true);
  }else if(!mortal&&marker)await marker.delete();

  const enable=!!api&&tokens.length>0&&eligible(actor,prefs);
  const changes=pileChanges(doc,enable?prefs:null,!!actor.isToken&&mortal);
  if(Object.keys(changes).length){
    if(saved(doc)&&api&&pile(doc).enabled){
      try{
        await api.unrenderItemPileInterface(doc,{userIds:game.users.filter(u=>u.active).map(u=>u.id)});
      }catch(error){console.warn('Boot Hill | Item Piles',error);}
    }
    await doc.update(changes);
  }
  for(const token of tokens)await appearance(token,enable&&!prefs.lootKeepImage);
}

const pending=new Map();
function schedule(actor){
  if(!game.ready||game.users.activeGM?.id!==game.user.id||!['npc','character'].includes(actor?.type))return;
  const key=actor.uuid;
  const task=(pending.get(key)??Promise.resolve()).then(async()=>{
    if(game.users.activeGM?.id!==game.user.id)return;
    const current=actor.token?.actor??actor;
    await reconcile(current,current.isToken?[current.token]:linkedTokens(current),settings(),game.itempiles?.API);
  }).catch(error=>console.error('Boot Hill | Corpse loot',key,error))
    .finally(()=>{if(pending.get(key)===task)pending.delete(key);});
  pending.set(key,task);
}
function refresh(){
  if(!game.ready||game.users.activeGM?.id!==game.user.id)return;
  const actors=new Set(game.actors.filter(a=>managed(a)||a.effects.find(e=>e.flags?.boothill?.deathMarker)));
  for(const scene of game.scenes)for(const token of scene.tokens)if(token.actor)actors.add(token.actor);
  for(const actor of actors)schedule(actor);
}

export function registerLoot(){
  for(const [key,value] of Object.entries(defaults)){
    game.settings.register('boothill',key,{name:'BOOTHILL.Options.'+key,hint:'BOOTHILL.Options.'+key+'Hint',
      scope:'world',restricted:true,config:true,type:Boolean,default:value,onChange:refresh});
  }
  for(const event of ['ready','item-piles-ready','userConnected','canvasReady'])Hooks.on(event,refresh);
  Hooks.on('updateActor',(a,c)=>{
    if(c.system?.health||c.system?.attributes||c.ownership)schedule(a);
  });
  Hooks.on('createToken',t=>schedule(t.actor));
  Hooks.on('deleteToken',t=>{if(t.actorLink)schedule(game.actors.get(t.actorId));});
  Hooks.on('updateToken',(t,c)=>{if('actorLink' in c||'actorId' in c)refresh();});
  Hooks.on('item-piles-preClickItemPile',token=>{
    const actor=token.actor;
    if(!managed(actor))return;
    if(game.user.isGM&&game.keyboard.isModifierActive('Shift')){
      actor.sheet.render({force:true,bypassItemPiles:true},{bypassItemPiles:true});
      return false;
    }
    if(!eligible(actor,settings()))return false;
  });
  Hooks.on('item-piles-preDeleteItemPile',token=>{
    const a=token.actor;
    if(!managed(a))return;
    if(!a.isToken||!a.system.health.mortal||!settings().lootDeleteEmpty||a.system.money||a.system.inventory?.length||a.items.size)return false;
  });
  Hooks.on('item-piles-preSplitItemPileContent',a=>{if(managed(a)&&!settings().lootMoney)return false;});
  for(const event of ['preTransferCurrencies','preTransferAllCurrencies','preTransferAttributes','preTransferAllAttributes']){
    Hooks.on('item-piles-'+event,a=>{if(managed(a)&&!settings().lootMoney)return false;});
  }
  Hooks.on('item-piles-preTransferEverything',(source,changes)=>{
    if([].concat(source).some(managed)&&!settings().lootMoney&&[].concat(changes).some(c=>Object.keys(c.attributeDeltas??{}).length))return false;
  });
}
