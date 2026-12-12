import {ATTRIBUTES,SKILLS} from './rules.mjs';
export async function reportImprovement(actor,entry) {
  if(!actor||!entry) return;
  const label=entry.group==='attribute'?ATTRIBUTES[entry.id]:SKILLS.find(skill=>skill.id===entry.id)?.label;
  if(!label) return;
  const key=entry.group==='learn'?'BOOTHILL.XP.ChatLearn':entry.group==='attribute'?'BOOTHILL.XP.ChatAttribute':'BOOTHILL.XP.ChatSkill';
  const text=game.i18n.format(key,{name:foundry.utils.escapeHTML(actor.name),label:foundry.utils.escapeHTML(label)});
  return ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`<p>${text}</p>`});
}
