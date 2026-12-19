import {metersPerUnit} from './movement-ruler.mjs';
import {isWorkTrained} from './rules.mjs';
import {throwBands} from './basic-item.mjs';

const label=k=>game.i18n.localize('BOOTHILL.Martial.'+k);
export const penalty={short:0,long:-2,extreme:-5};
// Preserve the three saved slots on existing items.
export const limit=(system,band)=>system[{short:'short',long:'medium',extreme:'long'}[band]];
export function throwBase({attributes,skills,trained}){
  return isWorkTrained('arremesso',skills,trained)?skills.arremesso:Math.ceil(attributes.coordination/3);
}
export function chance(target,luck){
  return target<1?Math.min(20,luck)/4:target>=20?95+Math.min(20,luck)/4:target*5;
}
export function measuredBand(system,yards){
  return throwBands(system).find(b=>yards<=limit(system,b)+1e-7);
}
export function throwScene(actor,target){
  const c=globalThis.canvas;
  if(!target||!c?.ready)return {};
  const tokens=c.tokens.placeables.filter(t=>t.actor===actor);
  const selected=tokens.filter(t=>t.controlled);
  const source=actor.token?.object??(selected.length===1?selected[0]:tokens.length===1?tokens[0]:null);
  const factor=metersPerUnit(c.scene.grid.units);
  const distance=source&&factor?c.grid.measurePath([source.center,target.center]).distance:NaN;
  const size=c.grid.size;
  const position={x:Math.round(target.center.x-size/2),y:Math.round(target.center.y-size/2)};
  const api=game.itempiles?.API;
  const ground=api?.createItemPile&&api.transferItems&&game.users.some(u=>u.active&&u.isGM)
    ?{api,position,sceneId:c.scene.id,elevation:target.document.elevation??0}:null;
  return {ground,yards:Number.isFinite(distance)?distance*factor/.9144:null};
}
export async function dropThrown(actor,item,ground){
  const {api,position,sceneId,elevation}=ground;
  if(!actor.items.has(item.id))throw Error('Missing thrown item');
  const created=await api.createItemPile({position,sceneId,tokenOverrides:{elevation,actorLink:false,sort:-1}});
  if(!created?.tokenUuid)throw Error('No ground token');
  // A player can receive the GM response before the new scene token.
  let token;
  for(let i=0;i<12&&!token?.actor;i++){
    if(i)await new Promise(resolve=>setTimeout(resolve,150));
    token=await fromUuid(created.tokenUuid);
  }
  if(!token?.actor||token.actorLink||token.actor===actor)throw Error('Invalid destination');
  const moved=await api.transferItems(actor,token,[item.id]);
  if(!moved||Array.isArray(moved)&&!moved.length){
    if(token.isOwner&&!token.actor.items.size&&actor.items.has(item.id))await token.delete();
    throw Error('Item Piles refused transfer');
  }
}
export async function throwDialog(item,base,effect,luck,{yards,ground}){
  const system=item.system,bands=throwBands(system);
  if(!bands.length)return ui.notifications.warn(label('Missing')),null;
  const fixed=Number.isFinite(yards);
  const band=fixed?measuredBand(system,yards):bands[0];
  if(!band)return ui.notifications.warn(label('Beyond')+' ('+yards.toFixed(2)+' yd)'),null;
  const options=bands.map(k=>'<option value="'+k+'" '+(k===band?'selected':'')+'>'+label(k)+' · '+limit(system,k)+' yd ('+penalty[k]+')</option>').join('');
  const read=root=>({band:fixed?band:root.querySelector('[name=band]').value,modifier:Number(root.querySelector('[name=modifier]').value)});
  const preview=root=>{
    const choice=read(root),target=base+effect+penalty[choice.band]+choice.modifier;
    root.querySelector('output').textContent=label('Chance')+' '+target+' / 20 · '+chance(target,luck)+'%';
  };
  return foundry.applications.api.DialogV2.prompt({
    window:{title:label('Throw')+' · '+item.name},rejectClose:false,
    content:'<p>'+label('Base')+' '+base+' · '+label('Effect')+' '+effect+' · '+label('Cost')+'</p>'+
      '<div class="form-group"><label>'+label('Ranges')+(fixed?' ('+yards.toFixed(2)+' yd)':'')+'</label><select name="band" '+(fixed?'disabled':'')+'>'+options+'</select></div>'+
      '<div class="form-group"><label>'+label('Adjust')+'</label><input type="number" name="modifier" step="1" value="0"></div>'+
      '<strong><output></output></strong><p class="hint">'+label(ground?'Drop':'Keep')+'</p>',
    render:(event,dialog)=>{
      const root=dialog?.element??event.target.element;
      preview(root);
      root.addEventListener('input',()=>preview(root));
    },
    ok:{label:label('Throw'),callback:(e,b,d)=>read(d.element)}
  });
}

