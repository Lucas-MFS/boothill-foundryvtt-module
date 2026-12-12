import {ATTRIBUTES,SKILLS,isWorkTrained,generatedScore} from './rules.mjs';
import {t} from './localization.mjs';
const ATTRIBUTES_WITH_XP=['strength','coordination','observation'];
const LITERACY_REQUIRED=['burocracia','contabilidade','direito','engenharia-civil','impressao-jornalismo','linguas','medicina','odontologia','quimica','sondagem-mapas'];
export function improvementCost(kind,next) {
  if(!Number.isInteger(next)) return null;
  if(kind==='attribute') return next<7?null:next<=15?500:next<=19?1000:1500;
  if(kind==='work') return next<7?null:next<=15?100:next<=19?200:300;
  if(kind==='weapon') return next<2?null:next<=4?100:next<=6?300:500;
  return null;
}
export function experienceChoice(system,group,id) {
  const balance=system.identity?.xp??0;
  if(group==='attribute') {
    if(!ATTRIBUTES_WITH_XP.includes(id)) return null;
    const current=system.attributes[id],next=current+1,cost=improvementCost('attribute',next);
    return cost===null?null:{group,id,label:ATTRIBUTES[id],current,next,cost,allowed:true,affordable:balance>=cost};
  }
  const skill=SKILLS.find(s=>s.id===id);if(!skill) return null;
  const current=system.skills[id]??0,known=skill.kind==='work'?isWorkTrained(id,system.skills,system.trained):current>0;
  if(group==='learn') {
    if(known) return null;
    const allowed=skill.kind!=='work'||!LITERACY_REQUIRED.includes(id)||isWorkTrained('literatura',system.skills,system.trained);
    return {group,id,label:skill.label,current,next:skill.kind==='weapon'?1:'2d10',cost:250,allowed,affordable:balance>=250,roll:skill.kind==='work'};
  }
  if(group!==skill.kind||!known) return null;
  const next=current+1,cost=improvementCost(group,next);
  return cost===null?null:{group,id,label:skill.label,current,next,cost,allowed:true,affordable:balance>=cost};
}
export function experienceChoices(system,group) {
  const ids=group==='attribute'?ATTRIBUTES_WITH_XP:SKILLS.filter(s=>group==='learn'||s.kind===group).map(s=>s.id);
  return ids.map(id=>experienceChoice(system,group,id)).filter(Boolean);
}
const spending=new Set();
export async function spendExperience(actor,group,id,{confirm=async()=>true,roll=async()=>new Roll('2d10').evaluate()}={}) {
  if(actor?.type!=='character'||!actor.isOwner) throw new Error(t('Você não pode gastar XP nesta ficha.'));
  const key=actor.uuid??actor.id;
  if(spending.has(key)) return null;
  spending.add(key);
  try {
    const quote=experienceChoice(actor.system,group,id);
    if(!quote?.allowed) throw new Error(t('Esta melhoria não está disponível.'));
    if(!quote.affordable) throw new Error(t('XP insuficiente.'));
    if(!await confirm(quote)) return null;
    const dice=quote.roll?await roll():null;
    const next=quote.roll?generatedScore(dice.total):quote.next;
    const fresh=experienceChoice(actor.system,group,id);
    if(!fresh?.allowed||fresh.cost!==quote.cost||fresh.current!==quote.current) throw new Error(t('A ficha mudou. Confira os valores e tente novamente.'));
    if(!fresh.affordable) throw new Error(t('XP insuficiente.'));
    const entry={group,id,before:quote.current,after:next,cost:quote.cost,time:Date.now(),userId:globalThis.game?.user?.id??null,...(dice?{dice:dice.total}:{})};
    const history=actor.getFlag('boothill','experienceHistory')??[];
    const changes={'system.identity.xp':actor.system.identity.xp-quote.cost,[`system.${group==='attribute'?'attributes':'skills'}.${id}`]:next,'flags.boothill.experienceHistory':[...history,entry].slice(-50)};
    if(group==='learn'&&quote.roll) changes[`system.trained.${id}`]=true;
    await actor.update(changes);
    return entry;
  } finally {spending.delete(key);}
}
