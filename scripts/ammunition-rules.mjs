import {t} from './localization.mjs';
import {advanceReload} from './weapon-rules.mjs';
export function reloadPlan(weapon,quantity) {
 if(weapon.ammo>=weapon.capacity) return {...advanceReload(weapon),used:0};
 if(!Number.isInteger(quantity)||quantity<=0) return null;
 const next=advanceReload(weapon),used=Math.min(quantity,next.ammo-weapon.ammo);
 return {...next,ammo:weapon.ammo+used,used};
}
const reloading=new Set();
export async function reloadWithReserve(item,previous) {
 if(item.system.model==='bow')return null;
 const actor=item.actor;
 if(!actor) {
  const next=advanceReload({...item.system.toObject(),...previous});
  await item.update({'system.ammo':next.ammo,'system.reloadProgress':next.reloadProgress});return next;
 }
 if(reloading.has(actor.uuid)) return null;
 reloading.add(actor.uuid);
 try {
  const data={...item.system.toObject(),...previous};
  const reserve=actor.items.get(item.system.ammunitionId);
  if(data.ammo<data.capacity&&(reserve?.type!=='ammunition'||reserve.system.ammoKind==='arrow')) {ui.notifications.warn(t("Selecione a munição desta arma no painel de armamento."));return null;}
  const next=reloadPlan(data,reserve?.system.quantity??0);
  if(!next) {ui.notifications.warn(t("A munição selecionada acabou."));return null;}
  await actor.updateEmbeddedDocuments('Item',[
   {_id:item.id,'system.ammo':next.ammo,'system.reloadProgress':next.reloadProgress},
   ...(next.used?[{_id:reserve.id,'system.quantity':reserve.system.quantity-next.used}]:[])
  ]);
  return next;
 } finally {reloading.delete(actor.uuid);}
}
export function inventoryItems(actor) {
 return actor.items.filter(i=>['weapon','ammunition','basic','martial','equipment'].includes(i.type)).map(i=>({id:i.id,name:i.name,img:i.img,documentItem:true,weapon:i.type==='weapon',single:!['ammunition','equipment'].includes(i.type),quantity:['ammunition','equipment'].includes(i.type)?i.system.quantity:1,weight:i.system.weight??0}));
}

export function reserves(actor,weapon){
  const bow=weapon.model==='bow';
  return actor.items.filter(i=>i.type==='ammunition'&&(i.system.ammoKind==='arrow')===bow);
}
export function arrows(actor,weapon){
  const stacks=reserves(actor,weapon);
  return stacks.find(i=>i.id===weapon.ammunitionId)??stacks.find(i=>i.system.quantity>0)??stacks[0];
}
export function shotsLeft(actor,weapon){
  return weapon.model==='bow'?(arrows(actor,weapon)?.system.quantity??0):weapon.ammo;
}
