import {penaltyLocations} from './recovery.mjs';
import {t,localized} from './localization.mjs';
import {WEAPON_MODELS} from './weapon-rules.mjs';
export const LOCATIONS=localized({head:'Cabeça',leftShoulder:'Ombro esq.',rightShoulder:'Ombro dir.',leftArm:'Braço esq.',rightArm:'Braço dir.',chest:'Peito',abdomen:'Abdômen',leftLeg:'Perna esq.',rightLeg:'Perna dir.'});
export const SHOTS=localized({aimed:{label:'Tiro Mirado',beats:6},steady:{label:'Tiro Firme',beats:3},draw:{label:'Tiro de Saque',beats:2},fan:{label:'Tiro Seguido',beats:1}});
export const MOVEMENTS=localized({crawl:'Rastejando',still:'Parado',walk:'Andando a pé',dodge:'Esquivando',run:'Correndo',horseWalk:'Montaria: andando',trot:'Montaria: trotando',gallop:'Montaria: galopando'});
export function movementDistances(health,mountHealth=null,mountStrength=0) {
  const locations=penaltyLocations(health);
  const {leftLeg,rightLeg}=locations;
  const legWounds=leftLeg.light+rightLeg.light+leftLeg.serious+rightLeg.serious;
  const legSerious=leftLeg.serious+rightLeg.serious;
  const both=leftLeg.serious>0&&rightLeg.serious>0;
  const other=Object.entries(locations).filter(([k])=>!['leftLeg','rightLeg'].includes(k)).reduce((n,[,v])=>n+v.serious,0);
  const paws=mountHealth?['leftArm','rightArm','leftLeg','rightLeg'].map(id=>mountHealth.locations[id]):[];
  const pawWounds=paws.reduce((sum,p)=>sum+p.light+p.serious,0);
  const seriousPaws=paws.filter(p=>p.serious>0).length;
  const otherSerious=mountHealth?Object.entries(mountHealth.locations).filter(([id])=>!['leftArm','rightArm','leftLeg','rightLeg'].includes(id)).reduce((sum,[,p])=>sum+p.serious,0):0;
  const stopped=mountHealth&&healthSummary(mountHealth,mountStrength).unconscious;
  const walkRatio=stopped||seriousPaws>=2?0:1/2**pawWounds;
  const fastRatio=stopped||seriousPaws>0?0:1/2**(pawWounds+otherSerious);
  return [{label:t("Rastejar"),combat:2,firefight:.3},{label:t("Andar"),combat:both?0:6/2**legWounds,firefight:both?0:1/2**legWounds},{label:t("Esquivar"),combat:legSerious?0:12/2**(legWounds+other),firefight:legSerious?0:3/2**(legWounds+other)},{label:t("Correr"),combat:legSerious?0:24/2**(legWounds+other),firefight:legSerious?0:4/2**(legWounds+other)},{label:t("Montado: andar"),combat:8*walkRatio,firefight:walkRatio},{label:t("Montado: trotar"),combat:16*fastRatio,firefight:3*fastRatio},{label:t("Montado: galopar"),combat:32*fastRatio,firefight:5*fastRatio}];
}
export function rapidity({coordination,weapon,woundPenalty=0,movement='still',dual=false}) {
  const motion=['walk','horseWalk','trot'].includes(movement)?-1:['run','gallop'].includes(movement)?-3:0;
  return {base:coordination,weapon:weapon.speed,wounds:woundPenalty,motion,dual:dual?-2:0,total:coordination+weapon.speed+woundPenalty+motion+(dual?-2:0)};
}
export function handsRequired(data) {const minimum=['rifle','shotgun','bow'].includes(WEAPON_MODELS[data.model]?.category)?2:1;return Math.max(minimum,data.hands??minimum);}
export function canHold(items,candidate,id) {
  if(!candidate.equipped) return true;
  return handsRequired(candidate)+items.filter(i=>i.id!==id&&i.system.equipped).reduce((n,i)=>n+handsRequired(i.system),0)<=2;
}
export function healthSummary(health,strength) {
  const wounds=Object.values(health.locations);
  const light=wounds.reduce((n,w)=>n+w.light,0),serious=wounds.reduce((n,w)=>n+w.serious,0);
  const total=health.points+health.temporary;
  const penalty=Object.values(penaltyLocations(health)).reduce((n,w)=>n-w.light-4*w.serious,0);
  return {light,serious,total,penalty,unconscious:health.mortal||(strength>0&&total>=strength)};
}
export function shotTarget({coordination,skill,mode,weapon,secondary=false,dual=false,ambidextrous=false,woundPenalty=0,movementPenalty=0,range='short'}) {
  const category=WEAPON_MODELS[weapon.model].category;
  if(category==='bow'&&mode!=='aimed')return null;
  if(mode==='fan'&&category!=='revolver') return null;
  const base=mode==='aimed'?coordination:mode==='steady'?Math.ceil(coordination/2):mode==='draw'?Math.floor(coordination/4):Math.max(1,skill);
  const training=mode==='fan'?0:skill;
  const offhand=secondary&&!ambidextrous?-2:0;
  const twoWeapons=dual?-6:0;
  const distance=range==='close'?(['revolver','pistol'].includes(category)?4:category==='bow'?0:-2):range==='long'?-2:range==='extreme'?-5:0;
  const spread=weapon.model==='shotgun'?2:weapon.model==='sawedOff'?4:0;
  return {base,training,offhand,twoWeapons,distance,spread,woundPenalty,movementPenalty,total:base+training+offhand+twoWeapons+distance+spread+woundPenalty+movementPenalty};
}
