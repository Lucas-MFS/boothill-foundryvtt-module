import {t} from './localization.mjs';
import {playWeaponSound} from './weapon-audio.mjs';
export function syncAudioButton(sheet){
    const header=sheet.element.querySelector('.window-header');
    if(!header)return;
    const current=header.querySelector('[data-bh-weapon-audio]');
    const equipment=sheet.document.type==='equipment';
    if(equipment&&sheet.document.system.kind!=='explosive'){current?.remove();return;}
    if(current)return;
    const title=equipment?t("Som da explosão"):t("Configurar som do disparo");
    const button=document.createElement('button');button.type='button';button.className='header-control icon fa-solid fa-volume-high';button.dataset.bhWeaponAudio='';button.title=title;button.setAttribute('aria-label',title);
    button.addEventListener('click',event=>{event.stopPropagation();new WeaponAudioConfig(sheet.document).render({force:true});});
    header.insertBefore(button,header.querySelector('[data-action="close"]'));
}
export class WeaponAudioConfig extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
 constructor(item) {super();this.item=item;}
 get explosion(){return this.item.type==="equipment";}
 get title() {if(this.explosion)return t("Som da explosão")+" · "+this.item.name;return `${t("Sons da arma ·")} ${this.item.name}`;}
 static DEFAULT_OPTIONS={classes:['boothill','bh-weapon-audio'],tag:'form',position:{width:460},actions:{browse:WeaponAudioConfig.browse,preview:WeaponAudioConfig.preview,save:WeaponAudioConfig.save,clear:WeaponAudioConfig.clear}};
 static PARTS={main:{template:'systems/boothill/templates/weapon-audio.hbs'}};
 async _prepareContext() {
  if(this.explosion)return {explosion:true,src:this.item.system.sound,volume:Math.round((this.item.system.soundVolume??.7)*100),editable:this.item.isOwner};
  return {src:this.item.system.shotSound,volume:Math.round(this.item.system.shotVolume*100),reloadSrc:this.item.system.reloadSound,reloadVolume:Math.round(this.item.system.reloadVolume*100),editable:this.item.isOwner};}
 values(kind='shot') {return {src:this.element.querySelector(kind==='reload'?'[name=reloadAudio]':'[name=audio]').value.trim(),volume:Number(this.element.querySelector(kind==='reload'?'[name=reloadVolume]':'[name=volume]').value)/100};}
 static browse(event,button) {
  if(!this.item.isOwner) return;
  const field=this.element.querySelector(button.dataset.kind==='reload'?'[name=reloadAudio]':'[name=audio]');
  new foundry.applications.apps.FilePicker.implementation({type:'audio',current:field.value,callback:path=>{field.value=path;}}).render({force:true});
 }
 static async preview(event,button) {await playWeaponSound(this.values(button.dataset.kind),false);}
 static clear(event,button) {if(this.item.isOwner) this.element.querySelector(button.dataset.kind==='reload'?'[name=reloadAudio]':'[name=audio]').value='';}
 static async save() {
  if(!this.item.isOwner) return;
  const audio=this.values(),reload=this.explosion?null:this.values('reload');
  if([audio,reload].filter(Boolean).some(sound=>!Number.isFinite(sound.volume)||sound.volume<0||sound.volume>1)) return ui.notifications.warn(t("Volume inválido."));
  await this.item.update(this.explosion?{'system.sound':audio.src,'system.soundVolume':audio.volume}:{'system.shotSound':audio.src,'system.shotVolume':audio.volume,'system.reloadSound':reload.src,'system.reloadVolume':reload.volume});
  await this.close();
 }
}
