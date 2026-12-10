// Realm Kit — marks for the lag recorder (shared/lagmeter.js). Any module can say what it is doing this frame with
// note('what'); the page sets the recorder once (setLagMeter). Cheap when nothing listens.
let meter = null;
export function setLagMeter(m) { meter = m; }
export function note(what) { if (meter) meter.note(what); }
