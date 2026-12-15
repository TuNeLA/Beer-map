// Print the NEWEST definition of a public function (G32).
// Why: supabase/schema/functions/*.sql is a fixed snapshot. Later migrations change functions on top of it.
// Use: node scripts/sql/newest-def.mjs <function name> [args]   (args = filter, e.g. "uuid" or "uuid,text")
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// Order of migration files: release/order.txt order for listed files; the rest by file name.
export function migrationOrder(root = ROOT) {
  const dir = path.join(root, "supabase/migrations");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const listed = [];
  const op = path.join(root, "supabase/release/order.txt");
  if (fs.existsSync(op)) {
    for (const line of fs.readFileSync(op, "utf8").split(/\r?\n/)) {
      const m = line.replace(/#.*/, "").trim().match(/^\w+\s+(\S+)/);
      if (!m) continue;
      const f = files.find((x) => x === m[1] || x === m[1] + ".sql" || x.startsWith(m[1] + "_"));
      if (f && !listed.includes(f)) listed.push(f);
    }
  }
  // An unlisted file goes right after the last listed file with a smaller name.
  const seq = listed.slice();
  for (const f of files.filter((x) => !listed.includes(x))) {
    let at = -1;
    seq.forEach((g, i) => { if (listed.includes(g) && g < f) at = i; });
    seq.splice(at + 1, 0, f);
  }
  return seq.map((f) => path.join(dir, f));
}

// Find all "create or replace function public.<name>(" and cut each to the closing ";" after the body.
export function findDefs(text, name) {
  const re = new RegExp("create\\s+or\\s+replace\\s+function\\s+public\\." + name.replace(/[^\w]/g, "") + "\\s*\\(", "gi");
  const out = [];
  let m;
  while ((m = re.exec(text))) {
    const start = m.index;
    const tagRe = /\$([A-Za-z_]\w*)?\$/g;
    tagRe.lastIndex = re.lastIndex;
    const open = tagRe.exec(text);
    if (!open) continue;
    const close = text.indexOf(open[0], open.index + open[0].length);
    if (close < 0) continue;
    const semi = text.indexOf(";", close + open[0].length);
    const end = semi < 0 ? text.length : semi + 1;
    const def = text.slice(start, end);
    const sig = def.slice(def.indexOf("(") + 1, def.search(/\)\s*(returns|as|language)\b/i) >= 0 ? def.search(/\)\s*(returns|as|language)\b/i) : 80).replace(/\s+/g, " ").trim();
    out.push({ start, def, sig });
    re.lastIndex = end;
  }
  return out;
}

const argKey = (sig) => sig.split(",").map((a) => a.replace(/\s+(default\b|=).*$/i, "").trim().split(/\s+/).filter((w) => !/^(in|out|inout|variadic)$/i.test(w)).slice(1).join(" ") || "").join(",").toLowerCase().replace(/\bint4?\b/g, "integer");

export function newestDefs(name, argFilter, root = ROOT) {
  const by = new Map(); // arg types -> { file, def, files[] }
  for (const file of migrationOrder(root)) {
    for (const d of findDefs(fs.readFileSync(file, "utf8"), name)) {
      const k = argKey(d.sig);
      const e = by.get(k) || { files: [] };
      if (!e.files.includes(file)) e.files.push(file);
      by.set(k, Object.assign(e, { file, def: d.def, sig: d.sig }));
    }
  }
  let res = [...by.values()].map((e) => ({ file: path.relative(root, e.file), files: e.files.map((f) => path.relative(root, f)), def: e.def, sig: e.sig, snapshot: false }));
  const sdir = path.join(root, "supabase/schema/functions");
  if (!res.length && fs.existsSync(sdir)) {
    const lc = name.toLowerCase();
    for (const f of fs.readdirSync(sdir).sort()) {
      if (!f.toLowerCase().startsWith(lc + "(")) continue;
      res.push({ file: "supabase/schema/functions/" + f, files: [], def: fs.readFileSync(path.join(sdir, f), "utf8"), sig: f.slice(lc.length + 1, f.lastIndexOf(")")), snapshot: true });
    }
  }
  if (argFilter) {
    const want = argFilter.replace(/\s+/g, "").toLowerCase().replace(/\bint4?\b/g, "integer");
    res = res.filter((r) => argKey(r.sig) === want || r.sig.replace(/\s+/g, "").toLowerCase() === want);
  }
  return res;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [name, args] = process.argv.slice(2);
  if (!name) { console.error("Use: node scripts/sql/newest-def.mjs <function name> [arg types]"); process.exit(2); }
  const res = newestDefs(name, args);
  if (!res.length) { console.error("No definition found for " + name); process.exit(1); }
  // Files that NAME the function but do not define it can still change it (0403 patches bodies with olnu_ub_patch).
  const root = process.cwd(), re = new RegExp("\\b" + name + "\\b", "i"), mig = path.join(root, "supabase/migrations");
  const named = fs.existsSync(mig) ? fs.readdirSync(mig).filter((f) => f.endsWith(".sql")).sort().map((f) => "supabase/migrations/" + f) : [];
  for (const r of res) {
    const other = named.filter((f) => !r.files.includes(f) && f > (r.snapshot ? "" : r.files[0] || "") && re.test(fs.readFileSync(path.join(root, f), "utf8")));
    console.log("-- " + (r.snapshot ? "from snapshot" : "newest") + ": " + r.file + "  (" + name + "(" + r.sig + "))");
    if (other.length) console.log("-- WARNING: these files also name it and may PATCH it (check them, or ask the coordinator for the live pg_get_functiondef): " + other.join(", "));
    console.log("-- defined in: " + (r.files.length ? r.files.join(", ") : "(snapshot only)"));
    console.log(r.def.replace(/\s+$/, ""));
    console.log("");
  }
}
