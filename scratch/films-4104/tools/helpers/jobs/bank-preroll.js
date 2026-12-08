try { window.__film.release(); } catch {}
const ok = api.jaunts.replay();
api.setFly(true); api.walker.teleport({local_e:1560,local_n:-3262,yaw_deg:280,pitch_deg:0,altitude_m:3});
for (let i = 0; i < 900 && api.jauntStage.clock < CLK; i++) { try { api.step(); } catch {} await new Promise(r => setTimeout(r, 30)); }
const c = api.jauntStage.snapshot().cast.filter(a => !a.hidden);
const pick = id => { const a = c.find(x => (x.person ?? x.id) === id || String(x.id).includes(id)); return a ? [Math.round(a.e), Math.round(a.n)] : null; };
return [ok, api.jauntStage.clock, c.length, pick('heald_nathan'), pick('needs_john'), pick('burns_mrs'), pick('corbin_mrs'), pick('gathering_1812_middle_047'), pick('wells_william')];
