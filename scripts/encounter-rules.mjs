// Side initiative and phases are independent of individual combatant turns.
export const SIDE_IDS=['friendly','neutral','hostile','secret'];
export function combatantSide(combatant) {
  const override=combatant.getFlag?.('boothill','side');
  if(SIDE_IDS.includes(override)) return override;
  return ({1:'friendly',0:'neutral','-1':'hostile','-2':'secret'})[combatant.token?.disposition]??'neutral';
}
export function encounterGroups(combatants) {
  const groups=new Map();
  for(const c of combatants) {
    if(c.isDefeated) continue;
    const id=combatantSide(c);
    if(!groups.has(id)) groups.set(id,{id,members:[]});
    groups.get(id).members.push(c);
  }
  return [...groups.values()];
}
export function tiedSides(scores) {
  return Object.keys(scores).filter(id=>Object.values(scores).filter(n=>n===scores[id]).length>1);
}
export function encounterPhases(mode,scores) {
  const order=Object.keys(scores).sort((a,b)=>scores[b]-scores[a]);
  const phases=[{kind:'initiative'},...order.toReversed().map(side=>({kind:'declare',side}))];
  if(mode==='firefight') {
    for(let beat=1;beat<=6;beat++) phases.push({kind:'beat',beat});
    phases.push({kind:'move'});
  } else {
    phases.push(...order.map(side=>({kind:'fire',side})),...order.map(side=>({kind:'move',side})),{kind:'delayed',side:order[0]});
  }
  return phases;
}
export function encounterPeriod(combat,actor,fallback='combat') {
  const state=combat?.getFlag?.('boothill','encounter');
  if(!combat?.started||!state||![...combat.combatants].some(c=>c.actor?.uuid===actor?.uuid)) return fallback;
  return state.mode==='firefight'?'firefight':'combat';
}
