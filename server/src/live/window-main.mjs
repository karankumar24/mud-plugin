// The program behind the MUD window. Started by remote.mjs, never by hand.
import { serve } from './keeper.mjs';
import { Window } from './window.mjs';

const win = new Window(); let asked = 0; try { await serve(win); } catch { process.exit(1); }
for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => { if (!win.open || asked++ > 2) process.exit(0); win.close(); }); // closes like a person would: with unsaved work, the browser asks first
