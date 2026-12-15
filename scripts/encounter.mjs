import {t} from './localization.mjs';
import {SIDE_IDS,combatantSide,encounterGroups,tiedSides,encounterPhases} from './encounter-rules.mjs';
const FLAG='flags.boothill.encounter';
const busy=new WeakSet();
const escape=value=>foundry.utils.escapeHTML(String(value??''));
export const sideName=id=>t(({friendly:'Amigáveis',neutral:'Neutros',hostile:'Hostis',secret:'Ocultos'})[id]??'Neutros');
function stateOf(combat) {return combat.getFlag('boothill','encounter')??{mode:game.settings.get('boothill','movementPeriod'),scores:{},tactics:{},phase:0,round:0};}
function currentPhase(combat) {const state=stateOf(combat);return encounterPhases(state.mode,state.scores)[state.phase]??{kind:'initiative'};}
function phaseText(combat) {
  const state=stateOf(combat),phase=currentPhase(combat),side=phase.side?sideName(phase.side):'';
  const title=phase.kind==='initiative'?t('Iniciativa dos lados'):phase.kind==='declare'?`${t('Declarações')} · ${side}`:phase.kind==='beat'?`${t('Lance')} ${phase.beat} / 6`:phase.kind==='fire'?`${t('Disparos')} · ${side}`:phase.kind==='delayed'?t('Movimento adiado'):side?`${t('Movimento')} · ${side}`:t('Movimento');
  const detail=phase.kind==='declare'?t('Declare seu movimento e sua ação.'):phase.kind==='beat'?t('Resolva as ações deste lance por Rapidez. Empates são simultâneos.'):phase.kind==='initiative'?t('O maior resultado vence. O lado com menor resultado declara primeiro.'):phase.kind==='delayed'?t('O lado com iniciativa realiza os movimentos que adiou.'):phase.kind==='fire'?t('Resolva os disparos deste lado; aplique os ferimentos imediatamente.'):t('Realize o movimento declarado.');
  return {title,detail};
}
function phaseIsPrivate(combat) {
  const side=currentPhase(combat).side;
  const group=encounterGroups(combat.combatants).find(g=>g.id===side);
  return Boolean(group&&(side==='secret'||group.members.every(c=>c.hidden)));
}
async function gmTask(combat,callback) {
  if(!game.user.isGM) {ui.notifications.warn(t('Somente o juiz pode avançar as fases do combate.'));return combat;}
  if(busy.has(combat)) return combat;
  busy.add(combat);
  try {await callback();return combat;}
  finally {busy.delete(combat);}
}
export function createEncounterClass(Base) {
  return class BootHillCombat extends Base {
    getTimeDelta(fromRound,fromTurn,toRound,toTurn) {
      return (Math.max(toRound,1)-Math.max(fromRound,1))*(stateOf(this).mode==='firefight'?1:6);
    }
    async bhRollSides({tiesOnly=false}={}) {return gmTask(this,()=>this._bhRollSides(tiesOnly));}
    async _bhRollSides(tiesOnly=false) {
      const groups=encounterGroups(this.combatants);
      if(!groups.length) {ui.notifications.warn(t('Adicione participantes ativos ao combate.'));return;}
      const old=stateOf(this),scores={...old.scores},ties=tiedSides(scores);
      if(this.started&&old.round===this.round&&old.phase>0) {ui.notifications.warn(t('A iniciativa já foi resolvida nesta rodada.'));return;}
      for(const id of Object.keys(scores)) if(!groups.some(g=>g.id===id)) delete scores[id];
      for(const group of groups) {
        if(tiesOnly&&!ties.includes(group.id)&&Number.isFinite(scores[group.id])) continue;
        const bonus=old.tactics?.[group.id]?1:0,roll=await new Roll(`1d6 + ${bonus}`).evaluate();
        scores[group.id]=roll.total;
        await roll.toMessage({speaker:{alias:sideName(group.id)},flavor:escape(t('Iniciativa dos lados'))+(bonus?` · ${escape(t('Táticas'))} +1`:''),...(group.id==='secret'||group.members.every(c=>c.hidden)?{whisper:game.users.filter(u=>u.isGM).map(u=>u.id)}:{})});
      }
      await this.updateEmbeddedDocuments('Combatant',groups.flatMap(g=>g.members.map(c=>({_id:c.id,initiative:scores[g.id]}))),{turnEvents:false});
      await this.update({turn:null,[FLAG]:{...old,scores,phase:0,round:this.round}},{turnEvents:false});
    }
    async startCombat() {return gmTask(this,async()=>{
      if(!encounterGroups(this.combatants).length) {ui.notifications.warn(t('Adicione participantes ativos ao combate.'));return;}
      await super.startCombat();await this._bhRollSides();
    });}
    async nextRound() {return gmTask(this,async()=>{await super.nextRound();await this._bhRollSides();});}
    async previousRound() {return gmTask(this,async()=>{
      await super.previousRound();
      const old=stateOf(this);await this.update({turn:null,[FLAG]:{...old,scores:{},phase:0,round:this.round}},{turnEvents:false});
    });}
    async nextTurn() {return gmTask(this,async()=>{
      if(!this.started) {await super.startCombat();await this._bhRollSides();return;}
      const state=stateOf(this);
      if(state.round!==this.round||!Object.keys(state.scores).length) {await this._bhRollSides();return;}
      if(state.phase===0&&tiedSides(state.scores).length) {ui.notifications.warn(t('Desempate os lados antes de iniciar as declarações.'));return;}
      const phases=encounterPhases(state.mode,state.scores);
      if(state.phase+1>=phases.length) {await super.nextRound();await this._bhRollSides();}
      else await this.update({turn:null,[`${FLAG}.phase`]:state.phase+1},{turnEvents:false});
    });}
    async previousTurn() {return gmTask(this,async()=>{
      const state=stateOf(this);if(state.phase>0) await this.update({turn:null,[`${FLAG}.phase`]:state.phase-1},{turnEvents:false});
    });}
    async rollInitiative() {return this.bhRollSides();}
    async rollAll() {return this.bhRollSides();}
    async rollNPC() {return this.bhRollSides();}
    async setInitiative(id,value) {return gmTask(this,async()=>{
      const state=stateOf(this),member=this.combatants.get(id);
      if(!member||state.phase>0||!Number.isFinite(value)) return;
      const side=combatantSide(member),group=encounterGroups(this.combatants).find(g=>g.id===side);
      if(!group) return;
      await this.updateEmbeddedDocuments('Combatant',group.members.map(c=>({_id:c.id,initiative:value})),{turnEvents:false});
      await this.update({turn:null,[`${FLAG}.scores.${side}`]:value},{turnEvents:false});
    });}
  };
}
async function configureEncounter(combat) {
  if(!game.user.isGM) return;
  const old=stateOf(combat);
  if(combat.started&&old.phase>0) return;
  const content=`<div class="bh-encounter-config"><label>${t('Modo de combate')} <select name="mode"><option value="combat" ${old.mode!=='firefight'?'selected':''}>${t('Combate · 6 segundos')}</option><option value="firefight" ${old.mode==='firefight'?'selected':''}>${t('Tiroteio · 1 segundo')}</option></select></label><table><thead><tr><th>${t('Participante')}</th><th>${t('Lado')}</th></tr></thead><tbody>${[...combat.combatants].map(c=>`<tr><td>${escape(c.name)}</td><td><select data-combatant="${escape(c.id)}"><option value="">${t('Disposição do token')}</option>${SIDE_IDS.map(id=>`<option value="${id}" ${c.getFlag('boothill','side')===id?'selected':''}>${sideName(id)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table><p>${t('Táticas: marque após um teste bem-sucedido no início da luta. O bônus de +1 dura o encontro inteiro.')}</p>${SIDE_IDS.map(id=>`<label><input type="checkbox" name="tactics-${id}" ${old.tactics?.[id]?'checked':''}> ${sideName(id)} · ${t('Táticas')} +1</label>`).join('')}</div>`;
  const result=await foundry.applications.api.DialogV2.prompt({window:{title:t('Lados e modo de combate')},classes:['boothill'],content,rejectClose:false,ok:{label:t('Confirmar'),callback:(event,button,dialog)=>{
    const root=dialog.element;return {mode:root.querySelector('[name="mode"]').value,tactics:Object.fromEntries(SIDE_IDS.map(id=>[id,root.querySelector(`[name="tactics-${id}"]`).checked])),overrides:[...root.querySelectorAll('[data-combatant]')].map(s=>({_id:s.dataset.combatant,'flags.boothill.side':s.value}))};
  }}});
  if(!result) return;
  await gmTask(combat,async()=>{
    if(combat.started&&stateOf(combat).phase>0) return;
    await combat.updateEmbeddedDocuments('Combatant',result.overrides);
    await combat.update({[FLAG]:{...old,mode:result.mode,tactics:result.tactics,scores:{},phase:0,round:combat.round},turn:null},{turnEvents:false});
  });
}
async function renderEncounter(app,html) {
  const combat=app.viewed,root=html instanceof HTMLElement?html:html?.[0];
  if(!root||!combat) return;
  root.querySelector('.bh-encounter')?.remove();
  const state=stateOf(combat),phase=currentPhase(combat),privatePhase=phaseIsPrivate(combat)&&!game.user.isGM;
  const text=privatePhase?{title:t('Aguardando o juiz'),detail:''}:phaseText(combat);
  const groups=encounterGroups(combat.combatants).filter(g=>game.user.isGM||(g.id!=='secret'&&g.members.some(c=>!c.hidden)));
  const panel=document.createElement('section');panel.className='bh-encounter';
  panel.innerHTML=`<header><i class="fa-solid fa-people-group" inert></i><strong>${t('Combate por lados')}</strong><span>${state.mode==='firefight'?t('Tiroteio'):t('Combate')}</span></header><div class="bh-side-scores">${groups.map(g=>`<span>${sideName(g.id)} <b>${escape(state.scores[g.id]??'—')}</b></span>`).join('')}</div><strong class="bh-phase-title">${combat.started?escape(text.title):t('Prepare os lados e inicie o combate.')}</strong><p>${combat.started?escape(text.detail):''}</p>${game.user.isGM?`<div class="bh-phase-controls"><button type="button" data-bh-action="configure" ${combat.started&&state.phase>0?'disabled':''}><i class="fa-solid fa-gear" inert></i> ${t('Lados e modo')}</button>${combat.started?`<button type="button" data-bh-action="roll" ${state.phase>0?'disabled':''}><i class="fa-solid fa-dice" inert></i> ${tiedSides(state.scores).length?t('Desempatar'):t('Rolar lados')}</button><button type="button" data-bh-action="previous" ${state.phase===0?'disabled':''} aria-label="${t('Fase anterior')}"><i class="fa-solid fa-arrow-left" inert></i></button><button type="button" data-bh-action="next">${t('Próxima fase')} <i class="fa-solid fa-arrow-right" inert></i></button>`:''}</div>`:''}`;
  (root.querySelector('.combat-tracker-header')??root.querySelector('header'))?.after(panel);
  if(!panel.isConnected) root.prepend(panel);
  panel.addEventListener('click',async event=>{
    const button=event.target.closest('[data-bh-action]');if(!button||button.disabled) return;
    event.stopPropagation();button.disabled=true;
    try {await ({configure:()=>configureEncounter(combat),roll:()=>combat.bhRollSides({tiesOnly:tiedSides(stateOf(combat).scores).length>0}),next:()=>combat.nextTurn(),previous:()=>combat.previousTurn()})[button.dataset.bhAction]?.();}
    catch(error){console.error(error);ui.notifications.error(error.message);}
    finally {app.render();}
  });
  // The native arrows delegate to our Combat class; do not allow player phase changes.
  for(const button of root.querySelectorAll('[data-action="nextTurn"],[data-action="previousTurn"]')) {
    button.disabled=!game.user.isGM;
    button.setAttribute('aria-label',t(button.dataset.action==='nextTurn'?'Próxima fase':'Fase anterior'));
  }
  // An external group-initiative engine must not roll a second time.
  for(const button of root.querySelectorAll('.group-initiative')) button.hidden=true;
}
export function registerEncounters() {
  Hooks.on('init',()=>{CONFIG.Combat.documentClass=createEncounterClass(CONFIG.Combat.documentClass);CONFIG.Combat.initiative.formula='1d6';CONFIG.Combat.initiative.decimals=0;});
  Hooks.on('renderCombatTracker',renderEncounter);
  Hooks.on('updateCombat',async(combat,changes,options,userId)=>{
    const change=foundry.utils.expandObject(changes).flags?.boothill?.encounter;
    if(!change) return;
    ui.combat.render();
    if(!combat.started||!('phase' in change)||!Object.keys(stateOf(combat).scores).length) return;
    const text=phaseText(combat),privatePhase=phaseIsPrivate(combat);
    if(!privatePhase||game.user.isGM) ui.notifications.info(`${t('Rodada')} ${combat.round} · ${text.title} — ${text.detail}`);
    if(game.user.id!==userId||!game.user.isGM) return;
    try {await ChatMessage.create({speaker:{alias:'Boot Hill'},content:`<section class="bh-encounter-message"><small>${escape(t('Rodada'))} ${combat.round}</small><h3>${escape(text.title)}</h3><p>${escape(text.detail)}</p></section>`,...(privatePhase?{whisper:game.users.filter(u=>u.isGM).map(u=>u.id)}:{})});}
    catch(error){console.error('Boot Hill | phase announcement',error);}
  });
  Hooks.on('updateToken',(token,changes)=>{if('disposition' in changes) ui.combat.render();});
}
