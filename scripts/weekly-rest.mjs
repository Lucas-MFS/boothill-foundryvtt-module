import {LOCATIONS} from './combat-rules.mjs';
import {preview} from './recovery.mjs';

const label=key=>game.i18n.localize('BOOTHILL.Rest.'+key);
const number=ticks=>(ticks/14).toLocaleString(game.i18n.lang,{maximumFractionDigits:2});

export class RestWindow extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2){
  constructor(actor){super();this.actor=actor;}
  static DEFAULT_OPTIONS={classes:['boothill','bh-rest'],tag:'section',position:{width:440,height:'auto'},actions:{applyRest:RestWindow.applyRest}};
  static PARTS={main:{template:'systems/boothill/templates/weekly-rest.hbs'}};
  get title(){return label('Title')+' · '+this.actor.name;}
  snapshot(){
    const {points,temporary,mortal,locations,wounds}=this.actor.system.health;
    return JSON.stringify({health:{points,temporary,mortal,locations,wounds},luck:this.actor.system.attributes.luck,
      weekly:this.actor.getFlag('boothill','weeklyRest')??{}});
  }
  async _prepareContext(){
    this.original=this.snapshot();
    const {health,weekly}=JSON.parse(this.original);
    const {rows,estimated,unassigned,blocked}=preview(health,7,false,weekly);
    return {rows:rows.map(row=>({...row,label:LOCATIONS[row.id]})),estimated,unassigned,blocked,
      mortal:health.mortal,temporary:health.temporary};
  }
  _onRender(context,options){
    super._onRender(context,options);
    const root=this.element;
    const input=root.querySelector('[name="days"]');
    input.addEventListener('input',()=>this.refresh());
    root.querySelector('[name="medicalCare"]').addEventListener('change',()=>this.refresh());
    for(const b of root.querySelectorAll('[data-days]')){
      b.addEventListener('click',()=>{input.value=b.dataset.days;this.refresh();});
    }
    this.refresh();
  }
  refresh(){
    const root=this.element;
    const days=root.querySelector('[name="days"]').valueAsNumber;
    const care=root.querySelector('[name="medicalCare"]').checked;
    const submit=root.querySelector('[data-action="applyRest"]');
    const valid=Number.isSafeInteger(days)&&days>0;
    for(const b of root.querySelectorAll('[data-days]'))b.setAttribute('aria-pressed',String(+b.dataset.days===days));
    root.querySelector('[data-invalid]').hidden=valid;
    root.querySelector('[data-preview]').hidden=!valid;
    if(!valid){submit.disabled=true;return;}
    const {health,weekly}=JSON.parse(this.original);
    const plan=preview(health,days,care,weekly);
    submit.disabled=plan.blocked||!!this.saving;
    const icons=plan.rows.flatMap(row=>row.icons);
    root.querySelectorAll('[data-wound]').forEach((el,i)=>{
      const w=icons[i];
      el.className=w.healed?'fa-solid fa-bandage':'fa-solid fa-droplet bh-'+w.kind;
      el.style.setProperty('--fill',Math.round((1-w.ratio)*100)+'%');
      const hint=[label(w.kind)+' · '+LOCATIONS[w.id],label('Original')+' '+w.damage,
        label('Remaining')+' '+number(w.start)+' → '+number(w.end),
        w.left===null?label('NeedsCare'):label('DaysLeft')+' '+w.left].join('\n');
      el.title=hint;
      el.setAttribute('aria-label',hint);
    });
    const set=(key,text)=>{const el=root.querySelector('[data-value="'+key+'"]');if(el)el.textContent=text;};
    set('count',plan.healed+' / '+plan.total);
    set('points',plan.before+' → '+plan.points);
    set('gain',plan.before-plan.points);
    const warning=root.querySelector('[data-check]');
    warning.hidden=!plan.checks.length;
    warning.textContent=label('Risk').replace('{days}',plan.elapsed).replace('{count}',plan.checks.length);
    return plan;
  }
  static async applyRest(){
    if(this.saving||!this.actor.isOwner)return;
    const stale=()=>this.original!==this.snapshot();
    const reload=()=>{ui.notifications.warn(label('Changed'));return this.render({force:true});};
    if(stale())return reload();
    const plan=this.refresh();
    if(!plan||plan.blocked)return;
    this.saving=true;
    try{
      const rolls=[];
      if(plan.checks.length){
        const proceed=await foundry.applications.api.DialogV2.confirm({window:{title:label('Luck')},
          content:'<p>'+this.element.querySelector('[data-check]').textContent+'</p>',rejectClose:false});
        if(!proceed)return;
        if(stale())return reload();
        const luck=this.actor.system.attributes.luck;
        for(const wound of plan.checks){
          const roll=await new Roll('1d20').evaluate();
          const pass=roll.total<=luck;
          rolls.push({roll,flavor:label('Luck')+' · '+LOCATIONS[wound.id]+' · '+luck+' · '+label(pass?'Passed':'Failed')});
          wound.stable=true;
          if(!pass){
            plan.changes['system.health.mortal']=true;
            plan.changes['system.health.mortalLocation']=wound.id;
            break;
          }
        }
      }
      if(stale())return reload();
      await this.actor.update(plan.changes);
      await this.close();
      for(const {roll,flavor} of rolls)await roll.toMessage({speaker:ChatMessage.getSpeaker({actor:this.actor}),flavor});
    }finally{this.saving=false;}
  }
}
