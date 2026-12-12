import {experienceChoices,spendExperience} from './experience-rules.mjs';
import {reportImprovement} from './experience-chat.mjs';
import {ATTRIBUTES,SKILLS} from './rules.mjs';
import {t} from './localization.mjs';
export class ExperienceWindow extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  constructor(actor){super();this.actor=actor;}
  _group='attribute';
  get title(){return `${t('Gastar XP')} · ${this.actor.name}`;}
  static DEFAULT_OPTIONS={classes:['boothill','bh-experience'],tag:'section',position:{width:610,height:640},actions:{xpCategory:ExperienceWindow.changeCategory,buy:ExperienceWindow.buy}};
  static PARTS={main:{template:'systems/boothill/templates/experience.hbs',scrollable:['.bh-xp-list']}};
  async _prepareContext(){
    const tabs=[['attribute','Atributos'],['weapon','Perícias de armas'],['work','Perícias de trabalho'],['learn','Aprender perícia']];
    return {name:this.actor.name,xp:this.actor.system.identity.xp,learn:this._group==='learn',tabs:tabs.map(([id,label])=>({id,label:t(label),active:this._group===id})),rows:experienceChoices(this.actor.system,this._group).map(row=>({...row,enabled:this.actor.isOwner&&row.allowed&&row.affordable,reason:!row.allowed?t('Exige Literatura'):!row.affordable?t('XP insuficiente.'):'',costLabel:row.cost.toLocaleString(game.i18n.lang)})),history:(this.actor.getFlag('boothill','experienceHistory')??[]).slice(-5).reverse().map(row=>({...row,label:row.group==='attribute'?ATTRIBUTES[row.id]:SKILLS.find(s=>s.id===row.id)?.label??row.id}))};
  }
  static async changeCategory(event,button){if(['attribute','weapon','work','learn'].includes(button.dataset.id)){this._group=button.dataset.id;await this.render({force:true});}}
  static async buy(event,button){
    button.disabled=true;
    try {
      const entry=await spendExperience(this.actor,this._group,button.dataset.id,{confirm:quote=>foundry.applications.api.DialogV2.confirm({window:{title:t('Confirmar melhoria')},content:`<p><strong>${foundry.utils.escapeHTML(quote.label)}</strong>: ${quote.current} → ${quote.next}</p><p>${t('Custo')}: <strong>${quote.cost} XP</strong></p>`})});
      if(entry) {
        try {await reportImprovement(this.actor,entry);}
        catch(error){console.error(error);ui.notifications.warn(t('Melhoria aplicada, mas não foi possível anunciá-la no chat.'));}
      }
    } catch(error){ui.notifications.warn(error.message);}
    finally{this.render();}
  }
}
