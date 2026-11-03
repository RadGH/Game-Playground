// Chibi 2.6 opt-in entry point. M0 deliberately delegates to 2.5 while the replacement is built.
import { createChibi2Character } from './chibi2.js';

export async function createChibi26Character(look, options = {}) {
  return createChibi2Character(look, { ...options, v25: true, v26: true });
}
