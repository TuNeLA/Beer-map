// The rows that the functions need and that the migrations fill once (towns, word filter, flags) + the bars of the test map.
"use strict";
const fs = require("fs"), path = require("path"), R = path.join(__dirname, "../../..");
const M = path.join(R, "supabase/migrations"), file = (n) => fs.readFileSync(path.join(M, fs.readdirSync(M).find((f) => f.startsWith(n + "_") && f.endsWith(".sql"))), "utf8").replace(/\r/g, "");
const take = (n, t) => { const m = file(n).match(new RegExp("^insert into public\\." + t + "\\b[\\s\\S]*?;[ \\t]*$", "gim")); if (!m) throw new Error("no rows: " + n + " " + t); return m.join("\n"); };
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const bars = ["tests/e2e/fixtures/bars.json", "docs/bars-extra.json"].flatMap((f) => JSON.parse(fs.readFileSync(path.join(R, f), "utf8"))).filter((b) => Math.abs(b.lat - 60.15) < 0.3 && Math.abs(b.lng - 15.18) < 0.5);
if (bars.length < 3) throw new Error("fixtures/bars.json: too few bars near Ludvika");
console.log([take("0018", "olnu_towns"), take("0207", "ugc_badwords"), take("0130", "app_account_flags"), take("0159", "app_public_flags"), take("0205", "app_store_flags"), take("0015", "olnu_secrets"),
  "insert into public.bars_lite (id,name,lat,lng,type) values\n" + bars.map((b) => `(${q(b.id)},${q(b.name)},${+b.lat},${+b.lng},${q(b.type || "bar")})`).join(",\n") + "\non conflict (id) do nothing;"].join("\n"));
