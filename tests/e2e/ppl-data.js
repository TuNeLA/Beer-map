// pictures only: faces for the made-up friends
const iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
const A = {
  Me: { v: 2, sk: 11, fs: 2, ey: 0, br: 6, mt: 0, hr: 4, hc: 11, fh: 2, hw: 0, gl: 3, up: 1, uc: 0, bg: 6, ns: 4, ms: 1 },
  Oskar: { v: 2, sk: 10, fs: 2, ey: 2, br: 4, mt: 1, hr: 3, hc: 3, fh: 5, hw: 0, gl: 0, up: 2, uc: 4, bg: 8, ms: 1 },
  Lisa: { v: 2, sk: 10, fs: 1, ey: 9, br: 5, mt: 8, hr: 5, hc: 9, fh: 0, hw: 0, gl: 0, up: 18, uc: 13, bg: 5, ck: 2, er: 2, ms: 1 },
  Nisse: { v: 2, sk: 9, fs: 0, ey: 1, br: 1, mt: 0, hr: 1, hc: 1, fh: 1, hw: 0, gl: 1, up: 0, uc: 2, bg: 2, ms: 1 },
  Ida: { v: 2, sk: 4, fs: 1, ey: 7, br: 5, mt: 9, hr: 14, hc: 0, fh: 0, hw: 0, gl: 0, up: 17, uc: 7, bg: 7, er: 1, ms: 1 },
  Robban: { v: 2, sk: 15, fs: 2, ey: 5, br: 2, mt: 1, hr: 0, hc: 0, fh: 4, hw: 0, gl: 0, up: 13, uc: 3, bg: 3, ms: 1 },
  Maja: { v: 2, sk: 9, fs: 1, ey: 10, br: 12, mt: 8, hr: 8, hc: 5, fh: 0, hw: 0, gl: 2, up: 19, uc: 9, bg: 1, er: 3, ms: 1 },
  Elin: { v: 2, sk: 13, fs: 0, ey: 2, br: 1, mt: 1, hr: 12, hc: 2, fh: 0, hw: 0, gl: 0, up: 16, uc: 5, bg: 4, ms: 1 }
};
const K = { Me: "aaaaaaaaaaaa", Oskar: "bbbbbbbbbbbb", Lisa: "cccccccccccc", Nisse: "dddddddddddd", Ida: "eeeeeeeeeeee", Robban: "ffffffffffff", Maja: "a0a0a0a0a0a0", Elin: "b0b0b0b0b0b0" };
const SEED = { Me: "5e3a91c2", Oskar: "0b77aa10", Lisa: "c4d2e9f1", Nisse: "77aa0012", Ida: "a1b2c3d4", Robban: "99ee1100", Maja: "12ab34cd", Elin: "55aa66bb" };
const face = (n, k) => ({ k: k || (n === "Me" ? "me" : K[n]), name: n, is_me: n === "Me", seed: SEED[n], a: A[n], r: n === "Oskar" ? 13 : n === "Me" ? 8 : 4, md: ["m1", "krogrunda"] });

exports.iso = iso;
exports.base = () => ({
  my_avatar: () => ({ v: 1, spec: A.Me, seed: SEED.Me, facts: { mer: 12, r: 8, n: 43 } }),
  avatars_for: () => ({ v: 1, people: ["Me", "Oskar", "Lisa", "Ida", "Robban", "Maja", "Elin"].map((n) => face(n)) }),
  events_near2: () => ({ v: 1, server_time: iso(0), dedupe: 1, events: [] }), events_near3: () => ({ v: 1, server_time: iso(0), dedupe: 1, events: [] }), events_near: () => [],
});
