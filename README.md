# Boot Hill para FoundryVTT

Sistema de jogo independente de Boot Hill 3ª edição, em português brasileiro e inglês, para **FoundryVTT 14**.

Inclui fichas de personagem, NPC, cavalo e animal selvagem; armas e munição; inventário, ferimentos e rolagens de combate no chat.

Para Foundry 13, use a versão preservada na tag [v0.15.6-foundry13](https://github.com/Lucas-MFS/boothill-foundryvtt-module/tree/v0.15.6-foundry13).

## Instalação

Copie os arquivos para `Data/systems/boothill/`, reinicie o Foundry e escolha Boot Hill ao criar um mundo. As alterações ficam na pasta do sistema, sem modificar o núcleo do Foundry.

## Uso

Selecione **Português (Brasil)** ou **English** na configuração de idioma do Foundry. Nomes e anotações escritos pelos jogadores são preservados.

Crie os atores e arraste armas e munições da aba Itens para suas fichas. No armamento, clique na linha da arma para abrir as opções e selecionar a reserva de munição.

**Shift+clique** abre ajustes nas rolagens e no botão Aplicar dano. Para aplicação manual, selecione um token; ataques com alvo marcado podem aplicar dano automaticamente com um Juiz conectado.

Nos encontros, **Lados e modo** configura combate ou tiroteio e agrupa os participantes pela disposição dos tokens. O juiz usa **Próxima fase** para conduzir declarações, resolução e lances. Após um teste bem-sucedido de Táticas, registre o bônus de +1 nessa configuração; ele dura toda a luta. O controle de fases e os lances orientam a mesa, sem agendar automaticamente cada disparo.

## Desenvolvimento

Execute `npm test` com Node.js 24 ou superior. Consulte o [histórico resumido](CHANGELOG.md).

O livro de regras não é distribuído neste repositório.

## Item Piles

Integração opcional com Item Piles 3.3.4. Ative o módulo e suas dependências no mundo e entre como mestre para carregar a configuração inicial. O sistema usa NPCs para pilhas e comerciantes. O saldo da ficha é em dólares, com centavos. Na interface do módulo, 2.50 USD representa US$ 2,50.

Arraste o nome de uma arma, munição ou item básico do inventário para a cena. Para negociar uma anotação rápida, crie um Item básico com ficha própria. O sistema não converte anotações automaticamente.

- Armas e itens básicos são individuais. Armas transferidas ficam desequipadas e sem vínculo com a reserva anterior. A carga da arma é preservada.
- A munição usa preço e peso por unidade. Pilhas combinam apenas registros com mesmo nome, tipo, calibre, preço, peso e notas.
- A configuração inicial usa `system.money`, `system.price` e `system.quantity`. Quem já personalizou a integração deve conferir as configurações de sistema do Item Piles após a primeira ativação.
