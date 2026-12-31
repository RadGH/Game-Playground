// What the page may do while the line to the server is down. net.send() drops messages then, so a button that only
// sends would silently do nothing. css/tumblefair.css greys out the same list; keep the two together.
export const SEND_ONLY = ['skip', 'vote', 'again', 'start', 'quick', 'opt', 'holidaymode', 'pickgame', 'roll', 'card', 'choose', 'item', 'kick', 'votekick'];
export const blockedOffline = (status, act) => status === 'reconnecting' && SEND_ONLY.includes(act);
