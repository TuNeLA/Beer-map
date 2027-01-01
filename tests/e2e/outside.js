// The outside world in the browser tests (T16, 1 Jan 2027).
// Why: the helpers answer only Supabase. Each page start asked the REAL weather service (Ludvika today: snow look on ÖL!, snow on the
// map, heavy frames), the real aurora index and real map tiles. 2 of 208 test files answered the weather. So a test could be
// green on a dry day and red on a snow day, and a slow tile server made a picture late. A test must give the same result each day.
// What: one route on every new browser context (fixed-clock.js calls guard()). Other hosts go on as before.
// A test that wants other weather: its own page.route / ctx.route wins (registered later), or ?wx=snow / PNSeason._force.
//   PN_OUTSIDE=real     the real services (to look at pictures by hand)
//   PN_OUTSIDE_LOG=1    print each other outside host one time: "OUTSIDE <host>"
// Remove when: never.
"use strict";
// 12 Nov 2026 20:00 in Ludvika, the same evening as fixed-clock.js: 6 degrees, cloudy, dry, dark, no snow on the ground
const H4 = ["2026-11-12T20:00", "2026-11-12T21:00", "2026-11-12T22:00", "2026-11-12T23:00"];
const WEATHER = { current: { time: H4[0], temperature_2m: 6, precipitation: 0, rain: 0, showers: 0, weather_code: 3, cloud_cover: 100, is_day: 0, snow_depth: 0 }, hourly: { time: H4, precipitation_probability: [0, 0, 0, 0] } };
const KP = [["time_tag", "Kp"], ["2026-11-12 18:00:00", "1.00"]];   // a quiet sky: no northern lights
const TILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mOQVrQCAADRAHc93tcWAAAAAElFTkSuQmCC", "base64");   // one dark pixel
const HOSTS = /^https:\/\/(?:api\.open-meteo\.com|services\.swpc\.noaa\.gov|server\.arcgisonline\.com|[a-z]\.basemaps\.cartocdn\.com|basemaps\.cartocdn\.com|overpass-api\.de|overpass\.kumi\.systems)\//;
const json = (o) => ({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
function answer(url) {
  if (!HOSTS.test(url)) return null;
  if (/open-meteo/.test(url)) return json(WEATHER);
  if (/noaa/.test(url)) return json(KP);
  if (/overpass/.test(url)) return json({ elements: [] });
  return { status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*", "cache-control": "max-age=3600" }, body: TILE };
}
const seen = new Set();
async function guard(ctx) {
  if (process.env.PN_OUTSIDE === "real" || !ctx || ctx.__pnOutside) return;
  ctx.__pnOutside = true;
  await ctx.route(HOSTS, (r) => r.fulfill(answer(r.request().url())));
  if (process.env.PN_OUTSIDE_LOG) ctx.on("request", (q) => {
    const m = /^https?:\/\/([^/:]+)/.exec(q.url()); if (!m || /^(127\.0\.0\.1|localhost|tunela\.github\.io)$/.test(m[1]) || HOSTS.test(q.url()) || seen.has(m[1])) return;
    seen.add(m[1]); console.log("OUTSIDE " + m[1]);
  });
}
module.exports = { guard, answer, HOSTS, WEATHER };
