import {test} from 'node:test';
import assert from 'node:assert/strict';
import {d20,attachDice} from '../scripts/d20.mjs';
import {rollCard} from '../scripts/chat.mjs';

test('apenas o dado natural e a Sorte recebem o marcador, nunca a meta',()=>{
  const card=rollCard({title:'Teste',target:20,die:1,luck:10,luckDie:20});
  assert.match(card,/<strong>20<\/strong><span>\/<\/span><strong><span class="bh-d20" data-bh-d20="1"/);
  assert.equal(card.match(/data-bh-d20="20"/g).length,1);
  assert.match(d20(13),/1d20 = 13/);
  assert.equal(d20(0),'0');
});
test('usa o d20 armazenado e preserva rolagens ocultas e dados de dano',()=>{
  const slot={dataset:{bhD20:'1'},removeAttribute(){},replaceChildren(link){this.link=link;}};
  const content={querySelectorAll:()=>[slot]};
  const roll=faces=>({formula:'1d'+faces,total:1,dice:[{faces,number:1,results:[{result:1}]}],
    toAnchor:({label})=>({textContent:label?label+': 1':'1',dataset:{},setAttribute(){}})});
  const message={isContentVisible:false,rolls:[roll(6),roll(20)]};
  attachDice(content,message);
  assert.equal(slot.link,undefined);
  message.isContentVisible=true;
  attachDice(content,message);
  assert.equal(slot.link.dataset.tooltip,'1d20 = 1');
  assert.equal(slot.link.textContent,'1');
  assert.equal(message.rolls.length,2);
});
