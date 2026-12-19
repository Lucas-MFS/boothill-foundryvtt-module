export function recoverArrows(){return globalThis.game?.settings?.get?.('boothill','recoverArrows')===true;}
const key='unofficialCharm';
export function charmEnabled(){
  return globalThis.game?.settings?.get?.('boothill',key)===true;
}

class UnofficialConfig extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2){
  static DEFAULT_OPTIONS={
    id:'boothill-unofficial',tag:'form',position:{width:540,height:'auto'},
    window:{title:'BOOTHILL.Unofficial.Title',icon:'fa-solid fa-sliders',contentClasses:['standard-form']},
    form:{closeOnSubmit:true,handler:UnofficialConfig.save},
    actions:{reset:UnofficialConfig.restoreDefaults}
  };
  static PARTS={
    form:{template:'systems/boothill/templates/unofficial.hbs',scrollable:['']},
    footer:{template:'templates/generic/form-footer.hbs'}
  };
  async _prepareContext(){
    return {arrows:recoverArrows(),charm:charmEnabled(),buttons:[
      {type:'button',action:'reset',label:'BOOTHILL.Unofficial.Reset',icon:'fa-solid fa-rotate-left'},
      {type:'submit',label:'BOOTHILL.Unofficial.Save',icon:'fa-solid fa-floppy-disk'}
    ]};
  }
  static restoreDefaults(){
    const arrows=this.element.querySelector('input[name="arrows"]');
    if(arrows)arrows.checked=false;
    this.element.querySelector('input[name="charm"]').checked=false;
  }
  static async save(event,form){
    if(!game.user.isGM)return;
    const arrows=form.querySelector('input[name="arrows"]');
    if(arrows&&arrows.checked!==recoverArrows())await game.settings.set('boothill','recoverArrows',arrows.checked);
    const enabled=form.querySelector('input[name="charm"]').checked;
    if(enabled!==charmEnabled())await game.settings.set('boothill',key,enabled);
  }
}

export function registerUnofficial(){
  game.settings.register('boothill','recoverArrows',{scope:'world',config:false,restricted:true,type:Boolean,default:false,name:'BOOTHILL.Text.731f1fee'});
  game.settings.register('boothill',key,{
    scope:'world',config:false,restricted:true,type:Boolean,default:false,
    name:'BOOTHILL.Unofficial.Charm',
    onChange:()=>{
      for(const app of foundry.applications.instances.values()){
        if(app.rendered&&['character','npc'].includes(app.actor?.type)&&app.element?.classList.contains('boothill'))app.render();
      }
    }
  });
  game.settings.registerMenu('boothill','unofficial',{
    name:'BOOTHILL.Unofficial.Name',label:'BOOTHILL.Unofficial.Title',hint:'BOOTHILL.Unofficial.Hint',
    icon:'fa-solid fa-sliders',type:UnofficialConfig,restricted:true
  });
}
