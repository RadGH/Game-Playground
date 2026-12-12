// Farhaul — what a refused command says to the player (lessons rules 2 and 4: never a code name; one printer per
// sentence). The sim sends `{ type: 'refused', reason }`; the page shows reasonText(reason). Every reason the sim can
// send must be listed here (sim.js throws on an unlisted one, so a test catches it).

export const REASON_TEXT = {
  unknownCommand: 'That can’t be done.',
  noPlayer: 'That player is not in this world.',
  dead: 'You can’t do that while knocked out.',
  badPosition: 'That spot is not in the world.',
  tooFar: 'Too far away. Move closer.',
  tooSoon: 'Still swinging.',
  noTool: 'You need the right tool on your belt.',
  gone: 'There is nothing left here.',
  badTree: 'That is not a tree you can chop.',
  badPile: 'That is not a pile you can mine.',
  bagFull: 'Your bag is full.',
  containerFull: 'No empty slot.',
  emptySlot: 'That slot is empty.',
  badSlot: 'That slot doesn’t exist.',
  badAmount: 'That amount doesn’t work.',
  cannotSplit: 'A single item can’t be split.',
  stackFull: 'That stack is full.',
  slotTaken: 'Move the whole stack to swap it.',
  notATool: 'Only tools go on the belt.',
  noContainer: 'That storage is not here.',
  noSack: 'That sack is not here.',
  notYours: 'That sack belongs to someone else.',
  cooldown: 'Return home is cooling down.',
  busy: 'Already on the way home.',
  notReturning: 'You are not on the way home.',
  sortNoRoom: 'Not enough room to sort with stacks this size.',
  notAllowed: 'Not allowed in this world.',
  badItem: 'Unknown item.',
};

export const reasonText = reason => REASON_TEXT[reason] || REASON_TEXT.unknownCommand;
