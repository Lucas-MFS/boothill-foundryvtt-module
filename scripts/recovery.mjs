// Keep fractions in fourteenths of a wound point. Only the sheet total is rounded.
export function remaining(w) {
  return Math.max(0, w.damage*14 - w.progress*(w.kind==='light'?w.damage:2));
}
function total(wounds) {
  return Math.ceil(wounds.reduce((sum,w)=>sum+remaining(w),0)/14);
}
export function fresh(id,kind,damage) {
  return {id,kind,damage,progress:0,days:0,untreated:0,stable:false};
}
export function duration(w) {
  return w.kind==='light'?14:w.damage*7;
}

// Retain the oldest records when the GM removes a wound manually.
export function retained(health) {
  const slots=structuredClone(health.locations);
  return (health.wounds??[]).filter(w=>{
    const slot=slots[w.id];
    if(!slot?.[w.kind])return false;
    slot[w.kind]--;
    return true;
  }).map(w=>({...w}));
}

export function reconcile(health,weekly={}) {
  let wounds=retained(health);
  const counts=structuredClone(health.locations);
  for(const w of wounds)counts[w.id][w.kind]--;
  const added=[];
  for(const [id,region] of Object.entries(counts)){
    for(const kind of ['light','serious']){
      for(let i=0;i<region[kind];i++){
        const w=fresh(id,kind,kind==='light'?1:3);
        if(kind==='light'&&i<(weekly[id]??0)){
          w.days=w.progress=7;
          w.damage=2;
        }
        added.push(w);
      }
    }
  }
  // Old sheets only have a shared total. Preserve recorded damage on newer wounds.
  const estimated=added.length>0||health.points!==total(wounds);
  let budget=health.points-total(wounds);
  if(!added.length&&budget!==0&&wounds.length){
    // A manual point correction keeps elapsed days and adjusts damage where possible.
    added.push(...wounds);
    wounds=[];
    budget=health.points;
  }
  let delta=budget-total(added);
  for(const kind of ['light','serious']){
    for(const w of added.filter(w=>w.kind===kind)){
      if(!delta)break;
      const limit=kind==='light'?2:5;
      while(delta>0&&w.damage<limit){
        const old=total(added);
        w.damage++;
        delta-=total(added)-old;
      }
      while(delta<0&&w.damage>(kind==='light'?0:1)){
        const old=total(added);
        w.damage--;
        delta+=old-total(added);
      }
    }
  }
  wounds.push(...added);
  return {wounds,estimated,unassigned:health.points-total(wounds)};
}

export function penaltyLocations(health) {
  const locations=structuredClone(health.locations);
  for(const w of retained(health)){
    if((w.kind==='light'?w.days:w.progress)>=(w.kind==='light'?7:14))locations[w.id][w.kind]--;
  }
  return locations;
}

export function preview(health,days,care,weekly={}) {
  if(!Number.isSafeInteger(days)||days<1)throw new RangeError('days');
  const {wounds,estimated,unassigned}=reconcile(health,weekly);
  const pending=wounds.filter(w=>w.kind==='serious'&&!w.stable&&!care);
  // Pause at the first Luck check rather than silently skipping past it.
  const elapsed=pending.reduce((n,w)=>Math.min(n,21-w.untreated),days);
  const changes={},rows=[],survivors=[],checks=[];
  for(const id of Object.keys(health.locations)){
    const icons=[];
    for(const w of wounds.filter(w=>w.id===id)){
      const start=remaining(w);
      const rate=w.kind==='light'?(care?2:1):(care||w.stable?1:0);
      if(w.kind==='serious'&&care)w.untreated=0;
      w.days+=elapsed;
      w.progress=Math.min(duration(w),w.progress+elapsed*rate);
      if(!rate){
        w.untreated+=elapsed;
        if(w.untreated>=21)checks.push(w);
      }
      const healed=w.progress>=duration(w);
      icons.push({...w,start,end:remaining(w),healed,ratio:w.progress/duration(w),
        left:rate?Math.ceil((duration(w)-w.progress)/rate):null});
      if(healed){
        const key='system.health.locations.'+id+'.'+w.kind;
        changes[key]=(changes[key]??health.locations[id][w.kind])-1;
      }else survivors.push(w);
    }
    if(icons.length)rows.push({id,icons});
  }
  const points=Math.max(0,total(survivors)+unassigned);
  changes['system.health.points']=points;
  changes['system.health.temporary']=0;
  changes['system.health.wounds']=survivors;
  if(Object.keys(weekly).length)changes['flags.boothill.-=weeklyRest']=null;
  return {rows,checks,elapsed,estimated,unassigned,changes,points,before:health.points,
    temporary:health.temporary,healed:wounds.length-survivors.length,total:wounds.length,
    blocked:health.mortal||unassigned!==0||(!wounds.length&&!health.temporary)};
}
