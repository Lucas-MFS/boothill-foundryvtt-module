import {d20} from './d20.mjs';
import {t} from './localization.mjs';
import {LOCATIONS} from './combat-rules.mjs';
export const HIT_REGIONS=[['leftLeg',1,2],['rightLeg',3,4],['leftArm',5,6],['rightArm',7,8],['leftShoulder',9,9],['rightShoulder',10,10],['abdomen',11,14],['chest',15,18],['head',19,20]];
export function locationAllowance({skill,mode,range}) {
 const divisor=({aimed:1,steady:2,draw:4,fan:Infinity}[mode]??Infinity)*({close:1,short:1,long:2,extreme:4}[range]??Infinity);
 return divisor>4?0:Math.floor(skill/divisor);
}
export function locationChoices(die,shot) {
 const allowance=locationAllowance(shot);
 return HIT_REGIONS.map(([id,min,max])=>({id,label:LOCATIONS[id],value:Math.max(min,Math.min(max,die)),available:Math.max(min,die-allowance)<=Math.min(max,die+allowance)}));
}
export function injuryResult(die,id,weapon=0) {
 if(!HIT_REGIONS.some(r=>r[0]===id)) throw new Error(t("Local inválido"));
 const location=['head','chest'].includes(id)?1:['leftLeg','rightLeg','leftArm','rightArm'].includes(id)?-1:0;
 const total=die+location+weapon;
 return {id,die,location,weapon,total,severity:total<0?t("Arranhão"):total<=2?t("Ferimento leve"):total<=5?t("Ferimento sério"):t("Ferimento mortal")};
}
export function injuryChoiceShot(data) {return data.mountResolution?{...data.shot,skill:0}:data.shot;}
export function selectableLocationChoices(data) {
 const shot=injuryChoiceShot(data),rows=locationChoices(data.locationDie,shot);
 if(!data.riderMounted||data.mountResolution||data.animalTarget||data.bladeHit) return rows;
 const allowance=locationAllowance(shot);
 return rows.map(row=>{
  if(!['leftLeg','rightLeg','abdomen'].includes(row.id)) return row;
  const [,min,max]=HIT_REGIONS.find(([id])=>id===row.id);
  const values=Array.from({length:max-min+1},(_,i)=>min+i).filter(value=>value%2===0&&Math.abs(value-data.locationDie)<=allowance).sort((a,b)=>Math.abs(a-data.locationDie)-Math.abs(b-data.locationDie)||a-b);
  return {...row,available:values.length>0,value:values[0]??row.value};
 });
}
export function horseLocationChoice(data) {
 if(!data.riderMounted||!data.targetTokenUuid||data.mountResolution||data.animalTarget||data.bladeHit||!data.locationDie) return null;
 const allowance=locationAllowance(data.shot);
 const values=HIT_REGIONS.filter(([id])=>['leftLeg','rightLeg','abdomen'].includes(id)).flatMap(([id,min,max])=>Array.from({length:max-min+1},(_,i)=>({id,value:min+i}))).filter(r=>r.value%2===1&&Math.abs(r.value-data.locationDie)<=allowance).sort((a,b)=>Math.abs(a.value-data.locationDie)-Math.abs(b.value-data.locationDie)||a.value-b.value);
 return values[0]??null;
}
export function injuryCard(data) {
 if(!data.shot) return '';
 const labels=data.animalTarget?{...LOCATIONS,leftArm:t("Pata dianteira esq."),rightArm:t("Pata dianteira dir."),leftLeg:t("Pata traseira esq."),rightLeg:t("Pata traseira dir.")}:LOCATIONS;
 if(data.injury) {const r=data.injury;return `<div class="bh-injury-result">${data.mountResolution?`<p>${t("Transferência de montaria:")} ${String(data.mountResolution.fromName).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))} → ${String(data.mountResolution.toName).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))} ${t("· Local")} ${data.mountResolution.originalLocation} ${t("→ nova localização")} ${data.mountResolution.newLocation}.</p>`:''}<strong>${labels[r.id]} · ${data.animalTarget&&r.die===6?t("Ferimento mortal"):t(r.severity)}</strong><small>d6 ${r.die} ${t("· Local")} ${r.location>0?'+':''}${r.location} · ${data.bladeHit?t("Golpe"):t("Arma")} ${r.weapon>0?'+':''}${r.weapon}${data.defenseAdjustment?` ${t("· Defesa")} ${data.defenseAdjustment}`:''}${data.damageAdjustment&&!data.damageAdjustment.blocked?` ${t("· Ajuste")} ${data.damageAdjustment.total>=0?'+':''}${data.damageAdjustment.total}`:''} = ${r.total}</small>${(r.total>=6||data.animalTarget&&r.die===6)&&!data.applied?`<p>${t("Ferimento mortal: o alvo deve testar Sorte para tentar reduzi-lo a leve (1 ponto).")}</p>`:''}${data.damageAdjustment?`<small>${data.damageAdjustment.blocked?t("Proteção rígida: tiro bloqueado"):`${t("Cobertura")} ${data.damageAdjustment.cover} ${t("· Modificador")} ${data.damageAdjustment.modifier>=0?'+':''}${data.damageAdjustment.modifier}`}</small>`:''}${data.applied?`<p>${t("Dano aplicado a")} <strong>${String(data.applied.name).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</strong>: ${data.applied.points} ${t("ponto(s) ·")} ${t(data.applied.severity)}.</p>${data.applied.luckDie?`<small>${t("Sorte do alvo:")} ${data.applied.luck} / ${d20(data.applied.luckDie)}</small>`:''}`:`<button type="button" data-bh-damage>${t("Aplicar dano")}</button>`}</div>`;}
 if(data.die===20&&!data.defectCleared) return `<button type="button" data-bh-injury="defect">${t("Juiz: confirmar arma sem defeito")}</button>`;
 if(!data.locationDie) return `<button type="button" data-bh-injury="location">${t("Determinar localização · d20")}</button>`;
 const shot=injuryChoiceShot(data);
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const transfer=data.mountResolution?`<p class="bh-mount-notice">${t("O tiro foi transferido para")} ${escape(data.mountResolution.toName)}${t(". Nova localização:")} ${d20(data.locationDie)}${t(". Escolha a região indicada para rolar a gravidade.")}</p>`:'';
 const hint=data.mountedHint?`<p class="bh-mount-notice">${escape(data.mountedHint)}</p>`:'';
 return `<div class="bh-location-choice">${transfer||hint}${horseLocationChoice(data)?`<button type="button" class="bh-horse-target" data-bh-injury="horse"><i class="fas fa-horse" aria-hidden="true"></i> ${t("Cavalo")}</button>`:''}<p>${t("Localização:")} ${d20(data.locationDie)} ${t("· Ajuste permitido: ±")}${locationAllowance(shot)}</p><div class="bh-choice-map ${data.animalTarget?'bh-horse-choice':''}"><img src="systems/boothill/assets/${data.wildTarget?'bear':data.animalTarget?'horse':'cowboy'}.png" alt="${t("Silhueta para escolher o local atingido")}">${selectableLocationChoices(data).map(r=>`<button type="button" class="bh-choice-${r.id}" data-bh-injury="${r.id}" ${r.available?'':'disabled'}>${labels[r.id]}<small>${r.value}</small></button>`).join('')}</div><small>${t("Escolha uma região disponível para rolar a gravidade.")}</small></div>`;
}
