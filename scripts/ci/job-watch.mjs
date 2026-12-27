#!/usr/bin/env node
// R-68: one GitHub issue per failing data job. GitHub mails the owner by itself: "issue opened" + "run failed". No new secret.
//   node scripts/ci/job-watch.mjs run     after a watched workflow ended (workflow_run event): red = open / update the issue,
//                                         green = a last line and the issue is closed
//   node scripts/ci/job-watch.mjs age     once a day: a job with no green run for too long (GitHub can skip a schedule in silence)
//                                         = the same issue, and exit 1 (this run is then red)
//   node scripts/ci/job-watch.mjs fresh <file.yml> <days>   prints "fresh" when that workflow has a green schedule / manual run in the
//                                         last <days> days, else "old" (the extra days of bars.yml / hours.yml stop at "fresh")
// Env: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_EVENT_PATH. The repo is public: the text has only the job name, the time and a link.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
// file: [name in simple Swedish, what stops without it, max days without a green run]
export const JOBS = {
  "bars.yml": ["Barerna", "Nya och stängda barer kommer inte in i appen.", 9],
  "hours.yml": ["Öppettiderna", "Öppettiderna i appen blir gamla.", 9],
  "events.yml": ["Evenemangen", "Nya evenemang och matcher kommer inte in i appen.", 3],
  "buildings.yml": ["Husen på kartan", "Husen på kartan blir gamla. Det är inte bråttom.", 0],
  "backup.yml": ["Säkerhetskopian", "Det finns ingen ny kopia av databasen.", 9],
  "reminders.yml": ["Påminnelserna", "Påminnelser före ett evenemang kan komma sent.", 2]
};
export const LABEL = "job-fail";
export const titleOf = (file) => `Jobbet "${(JOBS[file] || [file])[0]}" fungerar inte`;
// what to do: {open: {title, body}} | {comment: {n, body}} | {close: {n, body}} | null.   issues = the open issues with the label
export function plan(file, ok, issues, why, url, when) {
  const j = JOBS[file]; if (!j) return null;
  const mine = issues.find((i) => i.title === titleOf(file)), t = String(when).slice(0, 16).replace("T", " ") + " UTC";
  if (ok) return mine ? { close: { n: mine.number, body: `Det fungerar igen (${t}).\n\n${url}` } } : null;
  const body = `${why} (${t})\n\nVad det betyder: ${j[1]}\n\nLänk: ${url}\n\nDu behöver inte göra något själv. Säg till Claude: "Laga jobbet ${j[0]}". Ärendet stängs av sig självt när jobbet fungerar igen.`;
  return mine ? { comment: { n: mine.number, body: `${why} igen (${t}).\n\n${url}` } } : { open: { title: titleOf(file), body } };
}
// runs: newest first, [{conclusion, created_at}]. A cancelled run says nothing. ageDays = days since the last green run
export const lastGreen = (runs) => runs.find((r) => r.conclusion === "success");
export const tooOld = (file, runs, now) => { const max = (JOBS[file] || [])[2], g = lastGreen(runs); return !!max && !!runs.length && (!g || now - Date.parse(g.created_at) > max * 864e5); };

const repo = process.env.GITHUB_REPOSITORY || "TuNeLA/Beer-map";
async function api(p, o) {
  const r = await fetch("https://api.github.com/repos/" + repo + p, { method: o ? o.method || "POST" : "GET", body: o ? JSON.stringify(o.body) : undefined,
    headers: { accept: "application/vnd.github+json", authorization: "Bearer " + process.env.GITHUB_TOKEN, "content-type": "application/json" } });
  if (!r.ok) throw new Error(p.split("?")[0] + " " + r.status + " " + (await r.text()).slice(0, 200));
  return r.status === 204 ? null : r.json();
}
async function act(p) {
  if (!p) { console.log("nothing to do"); return; }
  if (p.open) { const i = await api("/issues", { body: { title: p.open.title, body: p.open.body, labels: [LABEL] } }); console.log("opened #" + i.number); }
  if (p.comment) { await api(`/issues/${p.comment.n}/comments`, { body: { body: p.comment.body } }); console.log("comment on #" + p.comment.n); }
  if (p.close) { await api(`/issues/${p.close.n}/comments`, { body: { body: p.close.body } }); await api(`/issues/${p.close.n}`, { method: "PATCH", body: { state: "closed" } }); console.log("closed #" + p.close.n); }
}
const openIssues = () => api(`/issues?state=open&labels=${LABEL}&per_page=50`);
// green runs of a push do not count for "fresh": they can be a test of the script on old data
const runsOf = async (file) => (await api(`/actions/workflows/${file}/runs?branch=main&status=completed&per_page=60`)).workflow_runs.filter((r) => r.conclusion !== "cancelled" && r.conclusion !== "skipped");
async function main() {
  const [mode, file, days] = process.argv.slice(2);
  if (mode === "fresh") { const g = lastGreen((await runsOf(file)).filter((r) => r.event !== "push")); console.log(g && Date.now() - Date.parse(g.created_at) < +days * 864e5 ? "fresh" : "old"); return; }
  if (mode === "run") {
    const r = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")).workflow_run, f = path.basename(String(r.path).split("@")[0]);
    if (r.head_branch !== "main" || ["cancelled", "skipped", "neutral"].includes(r.conclusion)) { console.log("not our business:", r.head_branch, r.conclusion); return; }
    await act(plan(f, r.conclusion === "success", await openIssues(), "Jobbet stannade med ett fel", r.html_url, r.updated_at)); return;
  }
  if (mode === "age") {
    let bad = 0; const is = await openIssues();
    for (const f of Object.keys(JOBS)) {
      if (!JOBS[f][2]) continue;
      const rs = await runsOf(f).catch((e) => { console.log(f, String(e.message)); return []; }), old = tooOld(f, rs, Date.now()), g = lastGreen(rs);
      console.log(f, "last green run:", g ? g.created_at : "none", old ? "TOO OLD" : "ok");
      if (old && process.env.MINUTE_JOB === "on" && f === "reminders.yml") continue;   // R-69: the database does it now
      if (!old) { const x = g && rs[0] === g && plan(f, true, is, "", g.html_url, g.created_at); if (x) await act(x); continue; }
      bad++;
      if (!is.some((i) => i.title === titleOf(f))) await act(plan(f, false, is, `Jobbet har inte lyckats på mer än ${JOBS[f][2]} dagar`, `https://github.com/${repo}/actions/workflows/${f}`, new Date().toISOString()));
    }
    if (bad) { console.error(bad + " job(s) with no green run for too long"); process.exit(1); }
    return;
  }
  console.error("usage: job-watch.mjs run | age | fresh <file.yml> <days>"); process.exit(2);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
