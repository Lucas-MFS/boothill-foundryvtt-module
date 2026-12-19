import {distanceName} from './localization.mjs';
export class BasicItemData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const {HTMLField,NumberField}=foundry.data.fields;
    return {
      // Item Piles writes quantity on sealed vault data even for non-stackable items.
      quantity:new NumberField({required:true,nullable:false,integer:true,initial:1,min:1,max:1}),
      description:new HTMLField({required:true,nullable:false,blank:true,initial:''}),
      price:new NumberField({required:true,nullable:false,min:0,initial:0}),
      weight:new NumberField({required:true,nullable:false,min:0,initial:0})
    };
  }
}

export class BasicItemSheet extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.sheets.ItemSheetV2) {
  static DEFAULT_OPTIONS={
    classes:['boothill','bh-basic-sheet'],tag:'form',position:{width:500,height:450},
    window:{resizable:true},form:{submitOnChange:true,closeOnSubmit:false}
  };
  static PARTS={main:{template:'systems/boothill/templates/basic-item.hbs'}};
  get title(){return game.i18n.localize(this.document.type==='martial'?'TYPES.Item.martial':'TYPES.Item.basic')+' · '+this.document.name;}
  async _prepareContext(options) {
    const context=await super._prepareContext(options);
    const item=this.document;
    const description=await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system.description,{
      relativeTo:item,secrets:item.isOwner,rollData:item.getRollData()
    });
    return {...context,item,unitName:item.type==='martial'?distanceName():null,martial:item.type==="martial",system:item.system,editable:this.isEditable,description,descriptionField:item.system.schema.fields.description};
  }
}

export class MartialData extends BasicItemData {
  static defineSchema(){
    const number=(min)=>new foundry.data.fields.NumberField({required:true,nullable:false,integer:true,initial:0,min});
    return {...super.defineSchema(),speed:number(-10),wound:number(-10),throwWound:new foundry.data.fields.NumberField({required:true,nullable:false,integer:true,initial:-1,min:-10}),short:number(0),medium:number(0),long:number(0)};
  }
}
function plainNotes(html){
  const template=document.createElement('template');
  template.innerHTML=html;
  const root=template.content;
  for(const br of root.querySelectorAll('br'))br.replaceWith('\n');
  for(const block of root.querySelectorAll('p,li,div,h1,h2,h3,h4,h5,h6'))block.append('\n');
  return root.textContent.replace(/\r\n?/g,'\n').replace(/\n+$/,'');
}

export class MartialSheet extends BasicItemSheet {
  static DEFAULT_OPTIONS={...BasicItemSheet.DEFAULT_OPTIONS,position:{width:410,height:356}};
  static PARTS=BasicItemSheet.PARTS;
  async _prepareContext(options){
    const context=await super._prepareContext(options);
    context.notes=plainNotes(this.isEditable?this.document.system.description:context.description);
    return context;
  }
  _processFormData(event,form,formData){
    const data=super._processFormData(event,form,formData);
    const notes=data.system?.description;
    if(typeof notes==='string'){
      const text=notes.replace(/\r\n?/g,'\n');
      // Preserve rich text on legacy weapons when only numeric fields change.
      if(text===form.querySelector('textarea[name="system.description"]')?.defaultValue)delete data.system.description;
      else data.system.description=foundry.utils.escapeHTML(text).replaceAll('\n','<br>');
    }
    return data;
  }
}
export function throwBands(system){
  const bands=['short','medium','long'].filter(key=>system[key]>0);
  const names={short:'short',medium:'long',long:'extreme'};
  return bands.every((key,i)=>!i||system[key]>system[bands[i-1]])?bands.map(k=>names[k]):[];
}
