const D = require("./ppl-data.js");
const B = { parma: [60.15124, 15.18797], pitch: [60.14997, 15.18679], lobby: [60.15098, 15.18663], grek: [60.15205, 15.18059] };
const PIT = "n3472634175", PAR = "x-la-parma-ludvika", LOB = "x-lobbybaren-ludvika", NM = { [PIT]: "Pitchers", [PAR]: "La Parma Pub & Restaurang", [LOB]: "Lobbybaren (Grand Hotel Elektra)" };
const BL = { [PIT]: B.pitch, [PAR]: B.parma, [LOB]: B.lobby };
const LUD = [60.1508, 15.1868];
let nid = 9000; const iso = D.iso;
const P = (ll, o = {}) => ({ id: o.id || nid++, lat: ll[0], lng: ll[1], beer_count: o.n || 1, precise: o.precise !== false, created_at: iso(o.m == null ? 30 : o.m), is_mine: !!o.mine, friend_name: o.f || null, skal_count: 0, i_skaled: false, shot_count: 0 });
const CI = (id, f, m, o = {}) => ({ bar_id: id, bar_name: NM[id], lat: BL[id][0], lng: BL[id][1], name: f, is_mine: !!o.mine, is_friend: !o.mine, created_at: iso(m) });
const many = (ll, n, k) => Array.from({ length: n }, (_, i) => P(ll, { n: 1 + i % 3, id: (k || 5000) + i }));
const NAMES = ["Oskar", "Lisa", "Ida", "Maja", "Robban", "Elin", "Erik", "Sara", "Johan", "Kalle", "Emma", "Nils", "Anna", "Per", "Jonas", "Karin", "Axel", "Hanna", "Gustav", "Tove"];
const fr = (ll, names, k) => names.map((f, i) => P(ll, { f, n: 1 + (i * 2) % 5, m: 12 + i * 9, id: (k || 6000) + i }));
const rest = () => [P([60.1462, 15.1801], { id: 7101 }), P([60.1478, 15.2040], { n: 2, id: 7102 }), P([60.1555, 15.1830], { n: 2, id: 7103 }), P([60.15240, 15.19050], { id: 7104 })];
const SC = {
  // the Friday: 3 friends at La Parma, 1 at Pitchers, 1 free, strangers
  fri: { beers: () => [...fr(B.parma, ["Oskar", "Lisa", "Ida"], 6000), ...many(B.parma, 12, 5000), ...fr(B.pitch, ["Maja"], 6100), ...many(B.pitch, 7, 5100), ...many(B.lobby, 4, 5200), ...many(B.grek, 2, 5300), P([60.15330, 15.19330], { f: "Robban", n: 3, id: 6200, m: 50 }), ...rest()],
    cis: () => [CI(PAR, "Oskar", 24), CI(PAR, "Lisa", 41), CI(PIT, "Maja", 22)] },
  n1: { beers: () => [...fr(B.pitch, NAMES.slice(0, 1)), ...many(B.pitch, 3)], cis: () => [CI(PIT, "Oskar", 22)] },
  n2: { beers: () => [...fr(B.pitch, NAMES.slice(0, 2)), ...many(B.pitch, 5)], cis: () => [CI(PIT, "Oskar", 22), CI(PIT, "Lisa", 8)] },
  n3: { beers: () => [...fr(B.pitch, NAMES.slice(0, 3)), ...many(B.pitch, 5)], cis: () => [CI(PIT, "Oskar", 22)] },
  n5: { beers: () => [...fr(B.pitch, NAMES.slice(0, 5)), ...many(B.pitch, 6)], cis: () => [] },
  n20: { beers: () => [...fr(B.pitch, NAMES), ...many(B.pitch, 9)], cis: () => [] },
  // two free friends 300 m apart
  pair: { beers: () => [P([60.1478, 15.1840], { f: "Oskar", n: 2, id: 6000 }), P([60.1492, 15.1888], { f: "Lisa", n: 1, id: 6001 }), ...rest()], cis: () => [] },
  // a home party: 3 friends together, 2 more friends a little away, me with my own pin at Pitchers' side street
  home: { beers: () => [P([60.1545, 15.1960], { f: "Robban", n: 3, id: 6000 }), P([60.15452, 15.19607], { f: "Elin", n: 2, id: 6001 }), P([60.15446, 15.1959], { f: "Erik", n: 1, id: 6002 }), P([60.1478, 15.1840], { f: "Oskar", n: 2, id: 6003 }), P([60.1479, 15.1842], { f: "Lisa", n: 1, id: 6004 }), P([60.1522, 15.1822], { f: "Ida", n: 1, id: 6005, precise: false }), ...rest()], cis: () => [] },
  // since when: 1 friend by check-in, 1 with only the night, 1 silent for 4 h, 1 free, 1 rough
  since: { beers: () => [P(B.parma, { f: "Ida", n: 2, m: 130, id: 6000 }), ...many(B.parma, 4, 5000), P(B.pitch, { f: "Oskar", n: 3, m: 160, id: 6100 }), P(B.pitch, { f: "Lisa", n: 2, m: 200, id: 6101 }), ...many(B.pitch, 3, 5100), P([60.14905, 15.18390], { f: "Maja", n: 2, m: 95, id: 6200 }), P([60.14850, 15.18930], { f: "Elin", n: 1, m: 250, id: 6201 }), P([60.1519, 15.1905], { f: "Robban", n: 1, m: 50, id: 6202, precise: false })],
    cis: () => [CI(PIT, "Oskar", 24), CI(PIT, "Lisa", 6)] },
  // two full bars beside each other
  two: { beers: () => [...fr(B.parma, ["Oskar", "Lisa"], 6000), ...many(B.parma, 6, 5000), ...fr(B.pitch, ["Maja", "Ida", "Robban"], 6100), ...many(B.pitch, 7, 5100), ...many(B.lobby, 3, 5200)], cis: () => [CI(PAR, "Oskar", 24), CI(PIT, "Maja", 22)] },
};

module.exports = Object.assign(SC, { _P: P, _CI: CI, _B: B, _NAMES: NAMES, _many: many, _fr: fr, _rest: rest, _ids: { PIT, PAR, LOB } });
