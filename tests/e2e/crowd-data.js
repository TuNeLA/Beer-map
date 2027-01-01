// pictures only (never merged): made-up friends and faces for lane crowd
const iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
const A = {
  Me: { v: 2, sk: 11, fs: 2, ey: 0, br: 6, mt: 0, hr: 4, hc: 11, fh: 2, hw: 0, gl: 3, up: 1, uc: 0, bg: 6, ns: 4, ms: 1 },
  Oskar: { v: 2, sk: 10, fs: 2, ey: 2, br: 4, mt: 1, hr: 3, hc: 3, fh: 5, hw: 0, gl: 0, up: 2, uc: 4, bg: 8, ms: 1 },
  Lisa: { v: 2, sk: 10, fs: 1, ey: 9, br: 5, mt: 8, hr: 5, hc: 9, fh: 0, hw: 0, gl: 0, up: 18, uc: 13, bg: 5, ck: 2, er: 2, ms: 1 },
  Ida: { v: 2, sk: 4, fs: 1, ey: 7, br: 5, mt: 9, hr: 14, hc: 0, fh: 0, hw: 0, gl: 0, up: 17, uc: 7, bg: 7, er: 1, ms: 1 },
  Robban: { v: 2, sk: 15, fs: 2, ey: 5, br: 2, mt: 1, hr: 0, hc: 0, fh: 4, hw: 0, gl: 0, up: 13, uc: 3, bg: 3, ms: 1 },
  Maja: { v: 2, sk: 9, fs: 1, ey: 10, br: 12, mt: 8, hr: 8, hc: 5, fh: 0, hw: 0, gl: 2, up: 19, uc: 9, bg: 1, er: 3, ms: 1 },
  Elin: { v: 2, sk: 13, fs: 0, ey: 2, br: 1, mt: 1, hr: 12, hc: 2, fh: 0, hw: 0, gl: 0, up: 16, uc: 5, bg: 4, ms: 1 },
  Nisse: { v: 2, sk: 9, fs: 0, ey: 1, br: 1, mt: 0, hr: 1, hc: 1, fh: 1, hw: 0, gl: 1, up: 0, uc: 2, bg: 2, ms: 1 }
};
const K = { Me: "aaaaaaaaaaaa", Oskar: "bbbbbbbbbbbb", Lisa: "cccccccccccc", Nisse: "dddddddddddd", Ida: "eeeeeeeeeeee", Robban: "ffffffffffff", Maja: "a0a0a0a0a0a0", Elin: "b0b0b0b0b0b0" };
const SEED = { Me: "5e3a91c2", Oskar: "0b77aa10", Lisa: "c4d2e9f1", Nisse: "77aa0012", Ida: "a1b2c3d4", Robban: "99ee1100", Maja: "12ab34cd", Elin: "55aa66bb" };
const face = (n) => ({ k: n === "Me" ? "me" : K[n], name: n, is_me: n === "Me", seed: SEED[n], a: A[n], r: 4, md: [] });
exports.base = () => ({
  my_avatar: () => ({ v: 1, spec: A.Me, seed: SEED.Me, facts: { mer: 12, r: 8, n: 43 } }),
  avatars_for: () => ({ v: 1, people: Object.keys(A).map(face) }),
  events_near2: () => ({ v: 1, server_time: iso(0), dedupe: 1, events: [] }), events_near3: () => ({ v: 1, server_time: iso(0), dedupe: 1, events: [] }), events_near: () => [],
});
const B = { parma: [60.15124, 15.18797], pitch: [60.14997, 15.18679], lobby: [60.15098, 15.18663], grek: [60.15205, 15.18059] };
const PIT = "n3472634175", PAR = "x-la-parma-ludvika", LOB = "x-lobbybaren-ludvika", NM = { [PIT]: "Pitchers", [PAR]: "La Parma Pub & Restaurang", [LOB]: "Lobbybaren (Grand Hotel Elektra)" }, BL = { [PIT]: B.pitch, [PAR]: B.parma, [LOB]: B.lobby };
let nid = 9000;
const P = (ll, o = {}) => ({ id: o.id || nid++, lat: ll[0], lng: ll[1], beer_count: o.n || 1, precise: o.precise !== false, created_at: iso(o.m == null ? 30 : o.m), is_mine: !!o.mine, friend_name: o.f || null, skal_count: o.sk || 0, i_skaled: false, shot_count: 0 });
const CI = (id, f, m, o = {}) => ({ bar_id: id, bar_name: NM[id], lat: BL[id][0], lng: BL[id][1], name: f, is_mine: !!o.mine, is_friend: !o.mine, created_at: iso(m) });
const many = (ll, n, k) => Array.from({ length: n }, (_, i) => P(ll, { n: 1 + i % 3, id: k + i }));
const fr = (ll, names, k, sk) => names.map((f, i) => P(ll, { f, n: 1 + (i * 2) % 5, m: 12 + i * 9, id: k + i, sk: i ? 0 : sk }));
const rest = () => [P([60.1462, 15.1801], { id: 7101 }), P([60.1478, 15.2040], { n: 2, id: 7102 }), P([60.1555, 15.1830], { n: 2, id: 7103 })];
const robban = () => P([60.15330, 15.19330], { f: "Robban", n: 3, id: 6200, m: 50 });
exports.SC = {
  // the Friday: I and three friends at La Parma, one friend at Pitchers, one friend out in the town, cheers at La Parma
  fri: { beers: () => [...fr(B.parma, ["Oskar", "Lisa", "Ida"], 6000, 3), P(B.parma, { mine: true, n: 2, id: 6050, m: 40 }), ...many(B.parma, 12, 5000), ...fr(B.pitch, ["Maja"], 6100, 0), ...many(B.pitch, 8, 5100), ...many(B.lobby, 4, 5200), ...many(B.grek, 2, 5300), robban(), ...rest()],
    cis: () => [CI(PAR, "Me", 30, { mine: true }), CI(PAR, "Oskar", 24), CI(PAR, "Lisa", 41), CI(PIT, "Maja", 22)] },
  // two at each bar: the picture of the reader (Lisa and Oskar stood at the roundabout)
  two: { beers: () => [...fr(B.parma, ["Lisa", "Oskar"], 6000, 3), ...many(B.parma, 5, 5000), ...fr(B.pitch, ["Ida"], 6100, 3), P(B.pitch, { mine: true, n: 3, id: 6050, m: 40 }), ...many(B.pitch, 3, 5100), ...many(B.lobby, 2, 5200), ...many(B.grek, 1, 5300), robban(), ...rest()],
    cis: () => [CI(PIT, "Me", 30, { mine: true }), CI(PAR, "Oskar", 120), CI(PAR, "Lisa", 41), CI(PIT, "Ida", 22)] },
  // full: six friends at La Parma, two and I at Pitchers, one at Lobbybaren
  full: { beers: () => [...fr(B.parma, ["Oskar", "Lisa", "Ida", "Elin", "Nisse", "Robban"], 6000, 3), ...many(B.parma, 18, 5000), ...fr(B.pitch, ["Maja", "Erik"], 6100, 3), P(B.pitch, { mine: true, n: 3, id: 6050, m: 40 }), ...many(B.pitch, 9, 5100), ...fr(B.lobby, ["Sara"], 6300, 0), ...many(B.lobby, 3, 5200), ...many(B.grek, 2, 5300), ...rest()],
    cis: () => [CI(PIT, "Me", 30, { mine: true }), CI(PAR, "Oskar", 24), CI(PIT, "Maja", 22)] }
};
exports.iso = iso;
