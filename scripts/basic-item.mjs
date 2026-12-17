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
  get title(){return game.i18n.localize('TYPES.Item.basic')+' · '+this.document.name;}
  async _prepareContext(options) {
    const context=await super._prepareContext(options);
    const item=this.document;
    const description=await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system.description,{
      relativeTo:item,secrets:item.isOwner,rollData:item.getRollData()
    });
    return {...context,item,system:item.system,editable:this.isEditable,description,descriptionField:item.system.schema.fields.description};
  }
}
