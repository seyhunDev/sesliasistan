// Örnek hava (Open-Meteo biçimi): simülatörde gerçek hava servisine gidilmez, her çalıştırmada aynı güzel gün görünür.
const ymd = (d) => d.toISOString().slice(0, 10);
export function havaOrnek(now = new Date()) {
  const days = [];
  for (let k = -5; k < 9; k++) days.push(ymd(new Date(now.getTime() + k * 864e5)));
  const H = { time: [], temperature_2m: [], weather_code: [], is_day: [], wind_speed_10m: [], wind_direction_10m: [], wind_gusts_10m: [], precipitation_probability: [], precipitation: [], apparent_temperature: [] };
  const D = { time: days, weather_code: [], temperature_2m_max: [], temperature_2m_min: [], wind_speed_10m_max: [], wind_gusts_10m_max: [], wind_direction_10m_dominant: [], precipitation_sum: [], sunrise: [], sunset: [] };
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
  days.forEach((d, di) => {
    const b = [9, 13, 16, 11, 8, 12, 15, 18, 10, 7, 12, 14, 11, 9][di];
    const code = [1, 2, 1, 3, 2, 1, 2, 1, 61, 3, 1, 2, 1, 2][di];
    const dir0 = (345 + ((rnd() * 30) | 0)) % 360;
    let mx = 0, gx = 0, tx = -99, tn = 99;
    for (let h = 0; h < 24; h++) {
      const f = Math.max(0, Math.sin((Math.PI * (h - 8)) / 12));
      const w = +(b * (0.55 + 0.6 * f) + rnd() * 1.5).toFixed(1);
      const g = +(w * 1.35 + rnd() * 2).toFixed(1);
      const t = +(10 + 5 * Math.max(0, Math.sin((Math.PI * (h - 7)) / 14)) + rnd()).toFixed(1);
      H.time.push(`${d}T${String(h).padStart(2, "0")}:00`);
      H.temperature_2m.push(t); H.weather_code.push(code); H.is_day.push(h >= 7 && h < 17 ? 1 : 0);
      H.wind_speed_10m.push(w); H.wind_direction_10m.push((dir0 + ((rnd() * 20 - 10) | 0) + 360) % 360); H.wind_gusts_10m.push(g);
      H.precipitation_probability.push(code === 61 ? 70 : 5); H.precipitation.push(code === 61 ? 1 : 0); H.apparent_temperature.push(+(t - 2).toFixed(1));
      mx = Math.max(mx, w); gx = Math.max(gx, g); tx = Math.max(tx, t); tn = Math.min(tn, t);
    }
    D.weather_code.push(code); D.temperature_2m_max.push(tx); D.temperature_2m_min.push(tn); D.wind_speed_10m_max.push(mx); D.wind_gusts_10m_max.push(gx);
    D.wind_direction_10m_dominant.push(dir0); D.precipitation_sum.push(code === 61 ? 6 : 0); D.sunrise.push(`${d}T07:50`); D.sunset.push(`${d}T17:35`);
  });
  const hh = `${ymd(now)}T${String(now.getHours()).padStart(2, "0")}:00`;
  const i = Math.max(0, H.time.indexOf(hh));
  return { latitude: 37.37, longitude: 27.27, elevation: 5, utc_offset_seconds: 10800, timezone: "Europe/Istanbul", current: { time: H.time[i], temperature_2m: H.temperature_2m[i], weather_code: 1, is_day: 1, wind_speed_10m: H.wind_speed_10m[i], wind_direction_10m: H.wind_direction_10m[i], wind_gusts_10m: H.wind_gusts_10m[i], apparent_temperature: H.apparent_temperature[i] }, hourly: H, daily: D };
}
