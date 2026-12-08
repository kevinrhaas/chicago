const s = api.hud.settings;
s.weather = 'manual'; s.weatherPrecip = 'rain'; s.weatherIntensity = 0.7; s.weatherWind = 4; s.weatherWindFrom = 225; s.weatherCloud = 'overcast';
api.timeOfDay.set('11:00', {date:'1904-05-14'});
for (let i = 0; i < 6; i++) { try { api.step(); } catch {} }
api.weather.refresh();
for (let i = 0; i < 20; i++) { try { api.step(); } catch {} await new Promise(r => setTimeout(r, 30)); }
return [s.weather, s.weatherPrecip, JSON.stringify(api.weather.state ?? api.weather.current ?? null)?.slice(0, 300)];
