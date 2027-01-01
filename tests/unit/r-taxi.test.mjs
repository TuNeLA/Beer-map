// r-taxi.test.mjs — I-170: the words on the "Du är här" card (docs/js/pickup-here.js parse + tell). Never a wrong certain address.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const hav = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2); return 12742000 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y)); };
const window = { U: { haversine: hav }, addEventListener() {} };
vm.runInNewContext(fs.readFileSync(new URL("../../docs/js/pickup-here.js", import.meta.url), "utf8"), { window, document: { addEventListener() {} }, navigator: {}, localStorage: {} });
const { parse, tell } = window.PN.pickup, AT = { lat: 60.15, lng: 15.187 };
const addr = (accuracy, dLat = 0.0001) => ({ features: [
  { properties: { feature_type: "address", name: "Fredsgatan 12", coordinates: { accuracy }, context: { address: { address_number: "12", street_name: "Fredsgatan" }, place: { name: "Ludvika" } } }, geometry: { coordinates: [AT.lng, AT.lat + dLat] } },
  { properties: { feature_type: "street", name: "Fredsgatan", context: { place: { name: "Ludvika" } } }, geometry: { coordinates: [AT.lng, AT.lat] } }] });
const T = (o) => { const v = tell({ net: "ok", town: "Ludvika", ...o }); return [v.level, v.name, v.line, v.near, v.warn].join("|"); };

test("parse: a known house near me is sure; a guess (interpolated) or a house 45 m away is not", () => {
  assert.deepEqual({ ...parse(addr("rooftop"), AT) }, { full: "Fredsgatan 12", street: "Fredsgatan", nr: true, sure: true, town: "Ludvika" });
  assert.equal(parse(addr("interpolated"), AT).sure, false);
  assert.equal(parse(addr("approximate"), AT).sure, false);
  assert.equal(parse(addr("rooftop", 0.0004), AT).sure, false);
});
test("parse: the nearest house is 110 m away = only the street, no number", () => {
  const r = parse(addr("rooftop", 0.001), AT);
  assert.equal(r.nr, false); assert.equal(r.full, ""); assert.equal(r.street, "Fredsgatan");
});
test("parse: an empty or odd answer never throws", () => {
  for (const j of [null, {}, { features: [] }, { features: [{}] }]) assert.equal(parse(j, AT).nr, false);
});
test("tell: GPS 12 m = plain; 60 m = Ungefär; 101 m and unknown = no house number", () => {
  const res = parse(addr("rooftop"), AT), spot = { name: "Pitchers", d: 22 };
  assert.equal(T({ acc: 12, res, spot }), "exact||Fredsgatan 12, Ludvika|vid Pitchers|");
  assert.equal(T({ acc: 25, res }), "exact||Fredsgatan 12, Ludvika||");
  assert.equal(T({ acc: 26, res }), "about||Fredsgatan 12, Ludvika||about");
  assert.equal(T({ acc: 100, res }), "about||Fredsgatan 12, Ludvika||about");
  assert.equal(T({ acc: 101, res, spot }), "rough||Nära Fredsgatan, Ludvika||rough");
  assert.equal(T({ acc: 800, res, spot }), "rough||Ludvika||rough");
  assert.equal(T({ res, spot }), "rough||Ludvika||rough");
});
test("tell: a guessed number is never shown as certain, no number says so", () => {
  assert.equal(T({ acc: 8, res: parse(addr("interpolated"), AT) }), "about||Fredsgatan 12, Ludvika||about");
  assert.equal(T({ acc: 8, res: parse(addr("rooftop", 0.001), AT) }), "about||Fredsgatan, Ludvika||nonum");
});
test("tell: a check-in puts the bar first; only the check-in (no good fix) says so", () => {
  const res = parse(addr("rooftop"), AT);
  assert.equal(T({ acc: 15, res, ci: { name: "Pitchers", only: false }, spot: { name: "Pitchers", d: 3 } }), "exact|Pitchers|Fredsgatan 12, Ludvika||");
  assert.equal(T({ res, ci: { name: "Pitchers", only: true } }), "exact|Pitchers|Fredsgatan 12, Ludvika||ci");
});
test("tell: offline = the nearest bar + town + coordinates; a rough fix never names a bar", () => {
  assert.equal(T({ acc: 15, net: "off", spot: { name: "Pitchers", d: 20 } }), "about||Vid Pitchers, Ludvika||off");
  assert.equal(T({ acc: 15, net: "off", spot: { name: "Pitchers", d: 120 } }), "about||Nära Pitchers, Ludvika||off");
  assert.equal(tell({ acc: 15, net: "off" }).coords, true);
  assert.equal(T({ acc: 400, net: "off", spot: { name: "Pitchers", d: 20 } }), "rough||Ludvika||off");
  assert.equal(tell({ acc: 400, net: "off" }).coords, false);
});
test("tell: a pin that I moved is as good as my word; a wrong number is still marked", () => {
  assert.equal(T({ moved: true, res: parse(addr("point"), AT) }), "exact||Fredsgatan 12, Ludvika||");
  assert.equal(T({ moved: true, res: parse(addr("interpolated"), AT) }), "about||Fredsgatan 12, Ludvika||about");
});
test("tell: an old place says so", () => { assert.equal(T({ acc: 10, old: true, res: parse(addr("rooftop"), AT) }), "exact||Fredsgatan 12, Ludvika||old"); });
