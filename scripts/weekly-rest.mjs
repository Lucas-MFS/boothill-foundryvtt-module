import {LOCATIONS} from './combat-rules.mjs';

const label = key => game.i18n.localize('BOOTHILL.Rest.'+key);

export function weeklyRest(health, progress={}, care=false) {
  const rows=[];
  let recovery=0, healed=0, total=0;
  const changes={}, next={};
  for(const [id,{light,serious}] of Object.entries(health.locations)){
    const halfway=Math.min(light,progress[id]??0);
    const remaining=care?0:light-halfway;
    next[id]=remaining;
    recovery+=halfway+(light-halfway)*(care?2:1)+(care?serious:0);
    total+=light+serious;
    healed+=light-remaining;
    if(light!==remaining) changes['system.health.locations.'+id+'.light']=remaining;
    if(light+serious) rows.push({id,light,serious,remaining});
  }
  const points=Math.max(0,health.points-recovery);
  for(const row of rows){
    const resolved=care&&points===0;
    if(resolved&&row.serious){
      changes['system.health.locations.'+row.id+'.serious']=0;
      healed+=row.serious;
    }
    row.label=LOCATIONS[row.id];
    row.icons=[
      ...Array.from({length:row.light},(_,i)=>({kind:'light',key:'BOOTHILL.Rest.light',healed:i<row.light-row.remaining})),
      ...Array.from({length:row.serious},()=>({kind:'serious',key:'BOOTHILL.Rest.serious',healed:resolved}))
    ];
  }
  changes['system.health.points']=points;
  changes['system.health.temporary']=0;
  changes['flags.boothill.weeklyRest']=next;
  return {rows,healed,total,points,changes,temporary:health.temporary,before:health.points,
    blocked:health.mortal||(!total&&!health.temporary),mortal:health.mortal};
}

export class WeeklyRestWindow extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2){
  constructor(actor){super();this.actor=actor;}
  static DEFAULT_OPTIONS={classes:['boothill','bh-rest'],tag:'section',position:{width:420,height:'auto'},actions:{applyWeek:WeeklyRestWindow.applyWeek}};
  static PARTS={main:{template:'systems/boothill/templates/weekly-rest.hbs'}};
  get title(){return label('Title')+' · '+this.actor.name;}
  snapshot(){
    const {points,temporary,mortal,locations}=this.actor.system.health;
    return JSON.stringify({health:{points,temporary,mortal,locations},progress:this.actor.getFlag('boothill','weeklyRest')??{}});
  }
  async _prepareContext(){
    this.original=this.snapshot();
    const {health,progress}=JSON.parse(this.original);
    this.plans=[false,true].map(care=>weeklyRest(health,progress,care));
    return {plans:this.plans,blocked:this.plans[0].blocked,mortal:health.mortal};
  }
  _onRender(context,options){
    super._onRender(context,options);
    const checkbox=this.element.querySelector('[name="medicalCare"]');
    checkbox.addEventListener('change',()=>{
      this.element.querySelectorAll('[data-preview]').forEach(panel=>{
        panel.hidden=Number(panel.dataset.preview)!==Number(checkbox.checked);
      });
    });
  }
  static async applyWeek(){
    if(this.saving||!this.actor.isOwner)return;
    if(this.original!==this.snapshot()){
      ui.notifications.warn(label('Changed'));
      return this.render({force:true});
    }
    const plan=this.plans[Number(this.element.querySelector('[name="medicalCare"]').checked)];
    if(plan.blocked)return;
    this.saving=true;
    try{
      await this.actor.update(plan.changes);
      await this.close();
    }finally{this.saving=false;}
  }
}
