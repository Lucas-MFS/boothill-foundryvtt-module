// Optional Item Piles 3 integration. VERSION tracks changes to these defaults,
// independently of Boot Hill releases, so ordinary updates keep world settings.
export function itemPilesConfig(){
  return {
    VERSION:'1.0.0',
    ACTOR_CLASS_TYPE:'npc',
    ITEM_CLASS_LOOT_TYPE:'basic',
    ITEM_CLASS_EQUIPMENT_TYPE:'basic',
    ITEM_CLASS_WEAPON_TYPE:'weapon',
    ITEM_QUANTITY_ATTRIBUTE:'system.quantity',
    ITEM_PRICE_ATTRIBUTE:'system.price',
    UNSTACKABLE_ITEM_TYPES:['weapon','basic','martial'],
    ITEM_SIMILARITIES:['name','type','system.ammoKind','system.kind','system.bright','system.dim','system.animation','system.color','system.intensity','system.sound','system.soundVolume','system.caliber','system.price','system.weight','system.notes'],
    ITEM_FILTERS:[],
    CURRENCY_DECIMAL_DIGITS:0.01,
    // The module parses currency codes as regex. A literal $ would match end-of-input.
    CURRENCIES:[{
      type:'attribute',primary:true,name:'USD',abbreviation:'{#} USD',
      data:{path:'system.money'},exchangeRate:1,img:'icons/svg/coins.svg'
    }],
    ITEM_TRANSFORMER(item){
      if(item.type!=='weapon'||!item.system)return item;
      const data=item.toObject?.()??item;
      return {...data,system:{...data.system,equipped:false,ammunitionId:''}};
    }
  };
}

export function registerItemPiles(){
  const api=globalThis.game?.itempiles?.API;
  if(typeof api?.addSystemIntegration!=='function')return;
  api.addSystemIntegration(itemPilesConfig());
}

export function enablePileDrag(element,actor){
  if(!globalThis.game?.itempiles?.API||!actor.isOwner)return;
  for(const button of element.querySelectorAll('[data-action="openWeapon"][data-id]')){
    button.draggable=true;
    for(const img of button.querySelectorAll('img'))img.draggable=false;
    button.ondragstart=event=>{
      const item=actor.items.get(button.dataset.id);
      if(!item||!event.dataTransfer)return;
      event.dataTransfer.setData('text/plain',JSON.stringify(item.toDragData()));
    };
  }
}
