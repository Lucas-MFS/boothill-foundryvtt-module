export function applyTheme(value){
  document.documentElement.classList.toggle('bh-dark',value==='dark');
}
export function registerTheme(){
  game.settings.register('boothill','sheetTheme',{
    name:'BOOTHILL.Options.sheetTheme',hint:'BOOTHILL.Options.sheetThemeHint',
    scope:'client',config:true,type:String,default:'default',
    choices:{default:'BOOTHILL.Options.default',dark:'BOOTHILL.Options.dark'},onChange:applyTheme
  });
  Hooks.on('ready',()=>applyTheme(game.settings.get('boothill','sheetTheme')));
}
