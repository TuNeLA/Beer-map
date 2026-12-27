#!/usr/bin/env node
// R-69: how many GitHub minutes the jobs use. Free for a public repo; a private repo on the free plan has a monthly limit.
// Each job counts as whole minutes, rounded up. Usage: node scripts/ci/minutes.mjs [days=7]      (needs gh, logged in; read only)
// It reads the runs of the last <days> days and prints the minutes per workflow, and the same for 30 days.
import { execFileSync } from "node:child_process";
const days = Math.max(1, +(process.argv[2] || 7)), repo = process.env.GITHUB_REPOSITORY || "TuNeLA/Beer-map";
const api = (p) => JSON.parse(execFileSync("gh", ["api", p], { encoding: "utf8", maxBuffer: 64 << 20 }));
const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 19) + "Z", runs = [], by = {};
for (let page = 1; page <= 10; page++) {
  const r = api(`repos/${repo}/actions/runs?per_page=100&page=${page}&created=${encodeURIComponent(">=" + from)}`).workflow_runs;
  runs.push(...r); if (r.length < 100) break;
}
const MAX = +(process.env.MAX_RUNS || 400);
for (const r of runs.slice(0, MAX)) {
  const b = by[r.name] = by[r.name] || { runs: 0, min: 0 }; b.runs++;
  if (r.conclusion === "skipped") continue;
  for (let page = 1; page <= 3; page++) {
    const js = api(`repos/${repo}/actions/runs/${r.id}/jobs?per_page=100&page=${page}`).jobs;
    for (const j of js) if (j.started_at && j.completed_at && j.conclusion !== "skipped") b.min += Math.ceil(Math.max(1, new Date(j.completed_at) - new Date(j.started_at)) / 60e3);
    if (js.length < 100) break;
  }
}
const rows = Object.entries(by).sort((a, b) => b[1].min - a[1].min), all = rows.reduce((s, r) => s + r[1].min, 0), f = 30 / days * (runs.length / Math.min(runs.length, MAX));
console.log(`${runs.length} runs in ${days} days (counted: ${Math.min(runs.length, MAX)})`);
for (const [n, b] of rows) console.log(String(Math.round(b.min)).padStart(7) + " min  " + String(b.runs).padStart(4) + " runs  " + String(Math.round(b.min * f)).padStart(7) + " min in 30 days  " + n);
console.log(String(all).padStart(7) + " min  all, about " + Math.round(all * f) + " min in 30 days");
