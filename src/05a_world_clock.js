// Civil time from the device clock and IANA zones. The sun uses the city's position, including seasonal daylight.
const WorldClock = (() => {
  const cities = {
    beijing: { name: '北京', zone: 'Asia/Shanghai', lat: 39.90, lon: 116.41 },
    newyork: { name: '纽约', zone: 'America/New_York', lat: 40.71, lon: -74.01 },
    paris: { name: '巴黎', zone: 'Europe/Paris', lat: 48.86, lon: 2.35 },
    london: { name: '伦敦', zone: 'Europe/London', lat: 51.51, lon: -0.13 },
    tokyo: { name: '东京', zone: 'Asia/Tokyo', lat: 35.68, lon: 139.69 },
  };
  const key = 'cs.clock.city', dates = new Map(), rad = PI / 180;
  let city = 'beijing', active = false, lastSecond = -1;
  try { const saved = localStorage.getItem(key); if (Object.prototype.hasOwnProperty.call(cities, saved)) city = saved; } catch (_) {}

  function civilMinutes(id, date) {
    const zone = cities[id].zone;
    if (!dates.has(zone)) {
      let formatter = null;
      try {
        if (typeof Intl !== 'undefined') formatter = new Intl.DateTimeFormat('en-GB', {
          timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
        });
      } catch (_) {}
      dates.set(zone, formatter);
    }
    const formatter = dates.get(zone);
    if (formatter) {
      const [h, m, s] = formatter.format(date).split(':').map(Number);
      if (Number.isFinite(h + m + s)) return (h % 24) * 60 + m + s / 60;
    }

    // Current civil-time rules for the five selectable cities.
    const year = date.getUTCFullYear();
    const lastSunday = month => {
      const last = new Date(Date.UTC(year, month + 1, 0));
      return Date.UTC(year, month, last.getUTCDate() - last.getUTCDay(), 1);
    };
    const sunday = (month, week, utcHour) => {
      const day = new Date(Date.UTC(year, month, 1)).getUTCDay();
      return Date.UTC(year, month, 1 + (7 - day) % 7 + 7 * (week - 1), utcHour);
    };
    let offset = 8;
    if (id === 'tokyo') offset = 9;
    else if (id === 'newyork') offset = date >= sunday(2, 2, 7) && date < sunday(10, 1, 6) ? -4 : -5;
    else if (id === 'paris' || id === 'london') {
      offset = (id === 'paris' ? 1 : 0) + (date >= lastSunday(2) && date < lastSunday(9) ? 1 : 0);
    }
    const local = new Date(date.getTime() + offset * 3600000);
    return local.getUTCHours() * 60 + local.getUTCMinutes() + local.getUTCSeconds() / 60;
  }

  function sample(id, now) {
    const { lat, lon } = cities[id], date = new Date(now);
    const minutes = civilMinutes(id, date);
    // Approximate solar declination and the equation of time from the day of the year.
    const days = (now - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400000;
    const phase = TAU * (days - 0.5) / 365.2422;
    const c = Math.cos(phase), s1 = Math.sin(phase), c2 = Math.cos(2 * phase), s2 = Math.sin(2 * phase);
    const decl = 0.006918 - 0.399912 * c + 0.070257 * s1 - 0.006758 * c2 + 0.000907 * s2
      - 0.002697 * Math.cos(3 * phase) + 0.001480 * Math.sin(3 * phase);
    const correction = 229.18 * (0.000075 + 0.001868 * c - 0.032077 * s1 - 0.014615 * c2 - 0.040849 * s2);
    const angle = (date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60 + lon * 4 + correction - 720) * rad / 4;
    const altitude = Math.asin(Math.sin(lat * rad) * Math.sin(decl) + Math.cos(lat * rad) * Math.cos(decl) * Math.cos(angle));
    // Compress midday elevation to keep the low-angle snow lighting used throughout the game.
    const elevation = clamp(altitude - 0.55 * Math.max(0, altitude - 0.12), -0.22, 0.8);
    return { minutes, elevation };
  }
  function sync(now = Date.now()) {
    if (!active) return;
    const second = Math.floor(now / 1000);
    if (second === lastSecond) return;
    lastSecond = second;
    const { minutes, elevation } = sample(city, now);
    Sky.setClock(minutes, elevation);
  }
  function start() { active = true; lastSecond = -1; sync(); }
  function select(id) {
    if (!Object.prototype.hasOwnProperty.call(cities, id)) return false;
    city = id;
    try { localStorage.setItem(key, id); } catch (_) {}
    start();
    return true;
  }
  return { cities, sample, start, select, sync, stop() { active = false; }, get active() { return active; }, get city() { return city; } };
})();
