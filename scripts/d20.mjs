export function d20(value){
  if(!Number.isInteger(value)||value<1||value>20)return Number.isFinite(value)?String(value):'—';
  return `<span class="bh-d20" data-bh-d20="${value}" data-tooltip="1d20 = ${value}">${value}</span>`;
}

// Only enhance visible results, using evaluated rolls already stored on this message.
export function attachDice(content,message){
  if(!message.isContentVisible)return;
  const rolls=(message.rolls??[]).filter(r=>r.dice?.length===1&&r.dice[0].faces===20&&r.dice[0].number===1);
  for(const slot of content.querySelectorAll?.('[data-bh-d20]')??[]){
    const value=Number(slot.dataset.bhD20);
    const index=rolls.findIndex(r=>r.total===value&&r.dice[0].results?.some(result=>result.result===value));
    if(index<0)continue;
    const [roll]=rolls.splice(index,1);
    if(!roll.toAnchor)continue;
    const tooltip=roll.formula+' = '+value;
    const link=roll.toAnchor({label:String(value),icon:'fa-solid fa-dice-d20'});
    link.dataset.tooltip=tooltip;
    link.setAttribute('aria-label',tooltip);
    link.tabIndex=0;
    slot.removeAttribute('data-tooltip');
    slot.replaceChildren(link);
  }
}
