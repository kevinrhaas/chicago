const s = api.hud.settings;
try { api.season.set('winter'); } catch (e) {}
s.weather = 'manual'; s.weatherPrecip = 'snow'; s.weatherIntensity = 0.55; s.weatherWind = 2; s.weatherWindFrom = 315; s.weatherCloud = 'broken';
await api.timeOfDay.set('16:50', {date: '1904-01-16'});
for (let i = 0; i < 6; i++) { try { api.step(); } catch {} }
api.weather.refresh();
for (let i = 0; i < 20; i++) { try { api.step(); } catch {} await new Promise(r => setTimeout(r, 30)); }
return [api.timeOfDay.current.hhmm, api.timeOfDay.current.date, api.season?.current ?? api.season?.name, JSON.stringify(api.weather.state ?? null)?.slice(0, 160)];
