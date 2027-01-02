#!/bin/bash
# PintsNow canonical regression suite. Runs every test ONE AT A TIME by default (shared machine); PAR=<n> runs n tests at
# once (CI: 2 per shard, tests/e2e/shards.txt `par=`). Server calls are mocked; anything
# not mocked goes to the STAGING project (PN_TARGET=staging, default), never to live.
# usage: bash run-all.sh <port-A, e.g. 8793> <port-B, e.g. 8871> [name-filter-regex]
#   PAR=2            tests at once (default 1). The tests are mocked and share nothing; timing checks want PAR=1 on a small machine.
#   PLAIN_PORT=8872  a server with the plain docs/ : needed by `bundle-smoke` (ports A/B then serve the BUILT site, scripts/build-site.mjs)
# Every tests/e2e/*-pw.js file must be in this list (and in one CI shard) or in tests/e2e/not-in-ci.txt: scripts/ci/shard-guard.mjs.
#   port A: map tests (map3-lib: page served as tunela.github.io/Beer-map/, real Mapbox tiles, mocked Supabase)
#   port B: UI tests (d2-helpers / ds-helpers: mocked Supabase)
# Both ports must serve <repo>/docs with tests/e2e/serve.py (PN_TARGET=staging python3 tests/e2e/serve.py <port> docs).
# PN_TARGET=staging (default) | live: which Supabase project the served config.js points at. run-all.sh checks it.
# A test that fails is run once more; the 2nd run decides. "flaky" = failed once, passed on the rerun.
# Logs: tests/e2e/out/logs/<name>.<try>.log (or $TEST_OUT/logs)   Summary: .../logs/summary.txt   Exit code: 0 = all pass, 1 = any fail.
# Map tests need a Mapbox token in env MAPBOX_TEST_TOKEN. Without it they are SKIPPED (status "skip", not a fail).
# Setup once: npm ci && npx playwright install chromium   (from the repo root)
# STATUS: ok | flaky (failed once, passed on rerun) | FAIL (counts) | spec (target test for unmerged work, does not count) | skip (no Mapbox token).
# Live-server tests are NOT in this list on purpose (they create real users): beta-pw.js, games3, move-pw, zones-live.
D=$(cd "$(dirname "$0")" && pwd)
# relgreen 13 Dec: every test runs on a fixed clock (12 Nov 2026 20:00 Stockholm, runs on), never on today's date: fixed-clock.js
export NODE_OPTIONS="${NODE_OPTIONS:+$NODE_OPTIONS }--require $D/fixed-clock.js"
A=${1:-8793}; B=${2:-8871}; FILTER=${3:-.}; REPO=${REPO:-$(cd "$D/../.." && pwd)}; TO=${TO:-900}
OUT=${TEST_OUT:-$D/out}; LOG=$OUT/logs; mkdir -p $LOG
for p in $A $B; do
  curl -s -o /dev/null -m 10 http://127.0.0.1:$p/index.html || { echo "server on port $p is down"; exit 2; }
done
# Supabase target (one switch): PN_TARGET=staging (default) | live. tests/e2e/serve.py serves config.js for that target.
# The served config.js must point at the same project, else stop (a plain http.server serves the live config).
TARGET=${PN_TARGET:-staging}
case $TARGET in staging) REF=vdtmzsxajpvzwwbhnfmr;; live) REF=wcdskpcevbhouvbytkhv;; *) echo "PN_TARGET must be staging or live"; exit 2;; esac
for p in $A $B; do
  curl -s -m 10 http://127.0.0.1:$p/config.js | grep -q "SUPABASE_URL: *\"https://$REF\.supabase\.co\"" || {
    echo "port $p does not serve config.js for PN_TARGET=$TARGET ($REF). Serve docs with: PN_TARGET=$TARGET python3 tests/e2e/serve.py $p docs"; exit 2; }
done
HEAD=$(git -C $REPO log -1 --format='%h %ci' 2>/dev/null)
RES=(); TOTALFAIL=0; START=$(date +%s)
# w1-tests flake ledger: tests/e2e/flakes.json (name: date, count, cause, status). A test that passes only on the rerun prints a FLAKY line and
# goes in $LOG/flaky-now.txt. FLAKE_GATE=1 (CI): flaky in this run AND in the last run (FLAKE_PREV file, restored by CI) = FAIL.
FLAKE_PREV=${FLAKE_PREV:-$OUT/flaky-prev/flaky-now.txt}; : > $LOG/flaky-now.txt
flake_known() {   # ledger text for suite $1, or nothing
  [ -f $D/flakes.json ] && node -e 'const f=require(process.argv[1]),n=process.argv[2],k=Object.keys(f).filter(x=>x.split(":")[0]===n);if(k.length)console.log(" | ledger: "+k.map(x=>x+" ["+f[x].status+", "+f[x].count+"x]").join("; "))' $D/flakes.json $1 2>/dev/null
}
# ci1: PAR tests at once. Each test writes its result to $LOG/res/<seq> (line 1 = status, line 2 = the table row); the rows are
# read back in list order after the last test (collect), so the table and the exit code are the same as with PAR=1.
# T16 (1 Jan 2027): HEAVY = regex of the tests that need 2-4 CPUs (map drawing in software, WebKit). Two of them at once took two times as long and
# took the frames of each other. So: 1 place for them, PAR-1 places for the others. Empty = PAR places for all. Each kind runs in list order.
PAR=${PAR:-1}; HEAVY=${HEAVY:-}; SEQ=0; mkdir -p $LOG/res; rm -f $LOG/res/[0-9]* $LOG/res/done.*; : > $LOG/durations.txt; declare -A TURN=()
run() {   # name port file [args…]
  [[ "$1" =~ $FILTER ]] || return 0
  SEQ=$((SEQ+1)); local seq; seq=$(printf '%03d' $SEQ)
  if [ "$PAR" -le 1 ]; then run1 $seq "$@"; return 0; fi
  local kind=light places=$PAR turn
  if [ -n "$HEAVY" ]; then places=$((PAR-1)); [[ "$1" =~ $HEAVY ]] && { kind=heavy; places=1; }; fi
  turn=${TURN[$kind]:-0}; TURN[$kind]=$((turn+1))
  # every test starts as its own waiting process at once (so it keeps its ENV=… prefix) and begins when enough tests of its kind are done
  ( while [ "$(stat -c %s $LOG/res/done.$kind 2>/dev/null || echo 0)" -le $((turn-places)) ]; do sleep 0.3; done
    run1 $seq "$@"; printf x >> $LOG/res/done.$kind ) &
}
skip() {   # name reason  (a test that cannot run here: shown in the table, not a fail)
  [[ "$1" =~ $FILTER ]] || return 0
  SEQ=$((SEQ+1)); printf 'skip\n%s\n' "$(printf '%-16s %5s %5s  %-6s %s' $1 - - skip "$2")" > $LOG/res/$(printf '%03d' $SEQ)
}
collect() {   # wait for the running tests, then read the result files in list order
  wait
  local f st
  for f in $LOG/res/[0-9]*; do
    [ -f "$f" ] || continue
    st=$(sed -n 1p "$f"); RES+=("$(sed -n 2p "$f")"); [ "$st" = FAIL ] && TOTALFAIL=$((TOTALFAIL+1))
  done
  rm -f $LOG/res/[0-9]*
}
run1() {   # seq name port file [args…]
  local seq=$1 n=$2 port=$3 f=$4; shift 4
  if [ "${NEEDS_MAPBOX:-0}" = 1 ] && [ -z "$MAPBOX_TEST_TOKEN" ]; then
    echo "$(date +%T) $n SKIP (no MAPBOX_TEST_TOKEN)" | tee -a $LOG/summary.txt
    printf 'skip\n%s\n' "$(printf '%-16s %5s %5s  %-6s %s' $n - - skip 'no MAPBOX_TEST_TOKEN')" > $LOG/res/$seq; return 0
  fi
  local st="" p=0 fl=0 rc=0 t0 note=""
  for try in 1 2; do
    t0=$(date +%s); note=""
    (cd $D && timeout $TO node $f $port "$@" > $LOG/$n.$try.log 2>&1); rc=$?
    p=$(grep -c '^PASS' $LOG/$n.$try.log); fl=$(grep -cE '^FAIL( |$)' $LOG/$n.$try.log)
    [ $rc = 124 ] && note="TIMEOUT" && fl=$((fl+1))
    [ $rc != 0 ] && [ $fl = 0 ] && fl=1 && note="${note:-exit $rc}"
    [ $p = 0 ] && [ $fl = 0 ] && fl=1 && note="no PASS lines"
    echo "$(date +%T) $n try$try pass=$p fail=$fl rc=$rc $note ($(( $(date +%s)-t0 ))s)" | tee -a $LOG/summary.txt
    if [ $fl = 0 ]; then [ $try = 2 ] && st="flaky" || st="ok"; echo "$n $(( $(date +%s)-t0 ))" >> $LOG/durations.txt; break; fi
    # show why (CI logs are easier to read than the artifact): FAIL lines + last lines of the log
    { grep -E '^FAIL' $LOG/$n.$try.log | cut -c1-400 | head -20; [ $rc != 0 ] && tail -n 15 $LOG/$n.$try.log; } | sed "s/^/    [$n] /"
    st="FAIL"
  done
  if [ "$st" = FAIL ] && [ "${SPEC:-0}" = 1 ]; then st="spec"; note="${note:-target spec, not gating}"; fi
  if [ "$st" = flaky ]; then   # w1-tests: passed only on the rerun
    echo "FLAKY $n: failed try 1, passed try 2. First failure: $(grep -E '^FAIL' $LOG/$n.1.log | head -1 | cut -c1-200)$(flake_known $n)" | tee -a $LOG/summary.txt
    echo "$n" >> $LOG/flaky-now.txt
    if [ "${FLAKE_GATE:-0}" = 1 ] && [ -f "$FLAKE_PREV" ] && grep -qxF "$n" "$FLAKE_PREV"; then
      st="FAIL"; note="flaky 2 runs in a row"; echo "FLAKE-GATE $n was flaky in the last run too: FAIL" | tee -a $LOG/summary.txt
    fi
  fi
  printf '%s\n%s\n' "$st" "$(printf '%-16s %5s %5s  %-6s %s' $n $p $fl $st "$note")" > $LOG/res/$seq
}
echo "=== suite start $(date '+%F %T')  HEAD $HEAD  ports $A/$B  supabase $TARGET" | tee -a $LOG/summary.txt
# --- map (Mapbox GL, mocked Supabase). OPTIONAL: need MAPBOX_TEST_TOKEN, else skipped ---
run c1menus     $A c1menus-pw.js
NEEDS_MAPBOX=1 run glmap      $A glmap-pw.js mbx
NEEDS_MAPBOX=1 run tiers2     $A tiers2-pw.js mbx
NEEDS_MAPBOX=1 run tiers3     $A tiers3-pw.js mbx
NEEDS_MAPBOX=1 run map4       $A map4-pw.js mbx
NEEDS_MAPBOX=1 run barzoom    $A barzoom-pw.js   # ds44: no glow circle over a lit house, no dashed house outlines, no heat at z18
NEEDS_MAPBOX=1 run glfix-avpins $A glfix-avpins-pw.js mbx
NEEDS_MAPBOX=1 run zones      $A zones-pw.js mbx
NEEDS_MAPBOX=1 run mbx        $A mbx-pw.js mbx
run map        $A map-pw.js t '^(b9-1|b9-2)$'            # map lane: B9 one icon size at 160 screen places, z18 (stub Mapbox without a token). T16: one line for each part, no test over 4 min
run map-b9c    $A map-pw.js t '^(b9-3)$'                 # B9 at z16
run map-m2     $A map-pw.js t '^(m2)$'                   # M2: no size jump in a zoom sweep, symbols fade   (`sh` = pictures with no check: by hand)
run map-c      $A map-pw.js t '^(br1|r1)$'               # map lane part 3: BR1 bar types, R1
run map-b      $A map-pw.js t '^(tz)$'                   # town zoom
run map-b8     $A map-pw.js t '^(b8|b8c)$'               # B8 a tap goes to the nearest bar, B8c a tap under the caption card (relfix)
run map-m1     $A map-pw.js t '^(m1|m4)$'                # M1 no all-kommun lines, M4 no demo crowd
run map-m3     $A map-pw.js t '^(m3|m3sw)$'              # M3 pills / markers out of the UI-safe areas. c4fix: split, one run was ~830-1000 s on CI (TO 900)
NEEDS_MAPBOX=1 run ownerfix-map $A ownerfix-map-pw.js   # lane ownerfix 3: food icons +20 % on the real map, no overlap, tap box, shots z15-17
run c2speed    $A c2speed-pw.js    # lane c2speed: I-45 locate-me < 1 s, I-56 food list at once, I-50 food icons from z14, I-51 bars at city zoom
run alive      $A alive-pw.js      # lane alive: Levande karta (clink, event pulse, sparks, night glow; cap 12, pause on move, reduced motion, raster fallback)
run mapzoom    $A mapzoom-pw.js    # lane a1map: I-08 icons stay while there is room, I-27 no blink on zoom, I-28 my dot under the bars, I-09 cluster >= pin, I-20 popup ✕ clear, I-10 arena disc, I-06 Hemzon navy, I-11 country chip (stub Mapbox without a token)
run maplabels  $A maplabels-pw.js   # lane maplabels (I-150): no one-frame layer cut on zoom (0.5-level fade), 300 ms collision fade, pill hysteresis, people pins kept on redraw (stub Mapbox without a token)
run maplabels-wk $A maplabels-pw.js t . webkit   # the same in WebKit (iPhone engine)
run nightmap  $A nightmap-pw.js   # lane nightmap (owner 13 Nov): I-78 friend dots at every zoom (Dublin at z4, 'Enberg +1', tap = zoom), I-83 town chip tap fits its friends, I-81 round arena disc, I-85 avatar in 'vänner ute nu' (stub Mapbox without a token)
run systemet  $A systemet-pw.js   # lane b3system I-18: Systembolaget pins (GL + Leaflet fallback), z12 floor, bars first, filter, card text, holiday hook (stub Mapbox without a token)
run c5extras  $A c5extras-pw.js   # lane c5extras: photo viewer X pinned (I-49), camera torch (I-54), ticker height (I-32), delight caption waits (I-31), dialekt pack ?v= (I-29)
run hotfix1   $A hotfix1-pw.js    # lane hotfix1 (owner 13 Nov, after the release): I-63 my-dot ring only when a bar / food icon covers the dot (stub Mapbox without a token), I-64 avatar labels Ansiktsform + Tröja & jacka, tab row at 360 px
run f13       $B f13-pw.js        # lane f13 (owner 13 Nov): Fredag 13 badge = SVG cat + crystal ball (no emoji), tap = hop/flick + fredag13 toast (5 s), ÖL! not covered, idle blink only when visible + map still, reduced motion static, 14 Nov none, other holidays unchanged
run alive2    $B alive2-pw.js     # lane alive2 (I-77): friend ÖL! ripple, holiday ÖL! pulse + bob, Skåltimmen glow, my ÖL! foam, weekend dusk; pause on move/hidden, reduced motion still, budget 12, store = no drink FX
run mycount   $B mycount-pw.js    # I-102 (owner 14 Nov): B = 🍺 count rail button under ⋯ (tap = Min kväll), D = count burst on my ÖL! (calm 8+, reduced = fade, store = off)
run texts     $B texts-pw.js      # lane texts (24 Nov): B3 new-user privacy start, E2 no count praise in ticker / Min kväll / rank line, I-19b reinstall note
run i18n      $B i18n-pw.js       # E8 (lane i18n 24 Nov): English behind a test flag: 20 screens in English with no Swedish left, the switch in Karta & dialekt, sv pictures
run takeover  $B takeover-pw.js   # lane takeover, I-105: the 5/10/15 card fits at 360/390/430 (every pool string), one text (no toast under it, Ångra after it), 400 ms tap guard (motion19b), staggered entrance, store = no celebration
run motion19b $B motion19b-pw.js   # lane motion19b: takeover 100 ms dim (--m-2, D1) + 400 ms tap guard + 200 ms exit, Hemma end-of-night card, tab marker spring, switch knob + ambient by transform, 44 px hot-pill hit box, bottom dock hit boxes do not overlap
run storeprep $B storeprep-pw.js  # lane storeprep: F5 (I-100) store builds show no beer-count medal (mine, uniform, member, ribbon row, toast, avatar chest), web keeps them; F4 radera.html shows only the delete text that is live (direct today, del-7d after 0402)
run dhome     $B dhome-pw.js      # lane d-home, I-114 proposal 03: "Ta dig hem" = one amber call button (tel:), rows of one style, safety group; every entry point, no emoji, 44 px, 360x640, a town without a taxi, fresh fix at walk start
run hockeybuild $B hockeybuild-pw.js   # lane hockeybuild (I-116, A28, A30): hockey shirts in town colours (22 towns, no club names, no crest), old avatars same, old server = saved without tm; new Dalarna taxi numbers
run d-beer    $B dbeer-pw.js      # lane d-beer, I-114 (proposals 02 + 04): no pop-up after ÖL! (the count burst is the answer), the ÖL! button is 'Ångra' for 10 s (1 s tap guard, Annat never covered) then m:ss in the glass, store = one fact toast, 'Var dricker du?' list with the pinned rounded 'Hemma eller annan plats', Ångra in Min kväll
run dprofile  $B dprofile-pw.js   # lane d-profile (I-114, 05 + 06): settings pages without the tab strip, one-line title, hints in full, one sheet height; soft scroll edges (fade at the bottom while content goes on, fixed footer never masked); Profil: "Vem ser mig" = the real settings, progress in MERITS, one SVG icon per rank, same rank on Profil / Min uniform; Konto: Swish row, Radera kontot: Avbryt
run speed1    $B speed1-pw.js     # lane speed1 (owner 14 Nov: every tap reacts at once): getPosition from the kept exact fix, Annat + check-in at the tap with rollback, chat line at once, ticker without layout thrash
run timers    $B timers-pw.js     # lane timers: B10 PN.idle (loops + repeating animations sleep under a full sheet / in a hidden page, back at once; map visible = no change), A9 sheet close slides the real sheet (no clone)
run dsocial   $B dsocial-pw.js    # lane d-social (I-114 designs 07/09/10/11): ONE "who is out" card + chat 80 px higher + Ikväll bar as before, chat lines at the tap (group + event) with retry, 44 px chat avatars, the ONE empty state (Event / Inkorg / Topplistor, tab Krogar), Vänner 64 px rows out-first, Bjud in quick time choices = the old payload
run bugsnet   $B bugsnet-pw.js    # lane bugsnet: I-129 build stamp as the error log ver, A3b lost chat answer = no 2nd copy (gpage + evsheet), A11 camera starts where the user was, A2b Systembolaget card closes on its own pin (stub Mapbox without a token)
run hitta2    $B hitta2-pw.js    # lane hitta2: I-92 calm compass (no spin 359/1 and 179/181, 300 km, outliers, Nära < 20 m, arrow stays), I-93 Senast sedd + fresh fix on wake
run menufix   $B menufix-pw.js    # lane menufix (owner phone test 13 Nov): I-60 one inset divider rule + no nested boxes in ds list cards (Settings, Om appen, Mer på kartan, Vänner), I-61 Välj gäng = ds list, I-62 chat list ≥ 55 % height, gear in the header, photo ≤ 40 %
run tickerfix $A tickerfix-pw.js  # lane tickerfix (finalcheck 13 Nov): names hint = others out + no gang + once per loop, 'Du' lines 2nd person, no blank items / '/// ///', no empty-map line (any hour) while the header says N ute
run uifix     $A uifix-pw.js      # lane uifix (final check 13 Nov): 1st ÖL! calm 60 s (toast + strip only; Ny grad + Befordrad = 1 card; medals + Hjälp till? wait), settings row icons, Om appen text card + PNI lock, ÅNGRA chip PNI undo + solid
run polishB   $B polishB-pw.js    # lane polishB (blind test 13 Nov): P2-5 the group chat shows the cached / preview lines at once and merges the server answer (no dups, no jump), P3-1 plain Swedish age / rules / safety copy + year list ends at (year - 18)
run polishA   $B polishA-pw.js    # lane polishA (13 Nov release polish): rail words tappable (P2-2), personal actions only in the Ikväll chip menu (move 4), push help wraps + PNI lock (P2-4), Inställningar → Konto → Radera mitt konto
run d2group   $B d2group-pw.js    # lane d2group: calm group page (no Spel / kamera / Chatt dup, Kod only on the top card), kamera first in Ikväll, Gänget in Spel, I-42 chat preview 5 msgs + photo thumbs
run fixD      $B fixD-pw.js       # lane fixD (polish sweep D): P-08 Ikväll in the page flow, P-09 one Spel card, P-16 own row icons + sentence case, P-21 next event / month at once, P-22 chat field room, P-29 invite words
run uxfix     $A uxfix-pw.js      # lane uxfix (blind test 13 Nov): P1-1 age sheet once, P1-2 solid age card, P1-5 one count source, P1-6 join → map, P1-4 Systembolaget row + chip, P2-4 push sub-switches, P1-3 first-beer calm + strip closes
run calm2     $B calm2-pw.js      # lane calm2 (owner 13 Nov): I-79/I-84 calm toasts (13 medals + merit + mission = 1 line, 1 toast per Skål, none over a sheet / typing), I-82 Ingen data once per night, I-80 chat input above the keyboard, I-87 no lines under the input, icon send, mic + camera fold while typing
run d3smooth  $B d3smooth-pw.js   # lane d3smooth: sheet slides first then fills (skeleton, not an empty box), pull down from content + snap points + spring, ticker on the compositor, no infinite box-shadow animation, press feedback, bold fonts, reduced motion
run motion19a $B motion19a-pw.js  # lane motion19a (I-135, audit motion19 1-4 + 11): sheet frame first then body, open/close Web Animations that turn around (reopen, drag), list stagger, tap-x origin, ambient loops pause under a sheet, reduced motion
run motionfix $B motionfix-pw.js  # lane motionfix (24 Nov): a sheet over an open sheet gets its back state in the same task as its title (no late 24 px axis slide: popfix-gl E2)
run motiontok $B motiontok-pw.js  # lane motiontok (D1): one motion token set on :root (--m-1..8, --e-*), live CSSOM has no raw duration < 1 s or raw easing, reduced motion = still on the main screens
run d4map     $A d4map-pw.js      # lane d4map: SMOOTH fix 2 bar tap ring < 100 ms then sheet, fix 3 moveend slices + html.map-moving / pn:mapmove + endless map animations paused while moving, fix 9 pin press (stub Mapbox without a token)
run mapfix    $A mapfix-pw.js     # lane mapfix (owner 14 Nov): I-108 tap then one-finger drag = pan (GL tap-drag-zoom off, pinch + double tap kept), I-110 a tap outside the bar pop-up only closes it (not its lit house / a map click listener / the "near" rule), I-109 a redraw with the sheet open shows no second open (stub Mapbox without a token + raster path)
run mapfix5   $A mapfix5-pw.js    # lane mapfix5 (19 Nov): B11 rough fix = no exact dot, logout/deletion forget olnu.cam + olnu.lastFix; B9 GL 44 px hit areas (faces / count pill), one click router; D4 empty state
run maplight  $A maplight-pw.js   # lane maplight (owner 15 Nov, I-115): crowd steps -> lantern + halo + street light, < 3 people = nothing, same poll sends nothing, check-in ring, my marker always on top, friends faces, no foam, amber heat, town lantern, kill switch (stub Mapbox without a token)
run mapcrowd  $A mapcrowd-pw.js   # lane mapcrowd (24 Nov): I-137 busy bar = people first + one extra mark (Pitchers case, GL stub + raster), A4b saved view dims GL pills, A12 group label rule
run fixA     $B fixA-pw.js       # lane fixA (24 Nov polish sweep A): P-03 one pill per bar + crowd word last, P-04 KAOS amber + no greet card next to the care chip, P-23 'ute' stays, P-05 eye + Alla/Vänner/Spöke, P-27 check toast, P-28 one header active look
run fixE     $B fixE-pw.js       # lane fixE (24 Nov polish sweep E): P-13 no Dalarna words with no region + Dalarna ticker one form, P-15 Sök round ✕ + scanner title, P-18 Levande karta row on Karta, Kontakt on Om, Konto sub, usage opt-in for new installs, P-24 light = dark, P-30 hemskärmen, P-31 intro makes the app inert
run townfix   $A townfix-pw.js   # lane townfix (owner A19, 16 Nov): a people cluster never covers a town lantern or my marker (moved aside); a re-added cluster under a friends chip is hidden before its first paint (stub Mapbox without a token)
run seasons   $A seasons-pw.js    # lane seasons (owner 15 Nov, I-117): season calendar, ÖL! dress + colours + GLÖGG (one drink), Ångra / timer / Annat while dressed, tap effects (families, behind the number, no repeat, calm, reduced, store), map decorations never on a pin, snow holes, 3D tree tilt only, Levande karta off, every motion ends (stub Mapbox without a token)
run strings   $A strings-pw.js       # owner 2 Jan 2027, I-198: the strings of light between the houses (js/strings3d.js): bulbs flat and tilted, hidden behind a house, 2 draw calls, red lanterns only when tilted
run strings-wk $A strings-pw.js wk   # the same chip programs in WebKit (the iPhone engine)
run party     $A party-pw.js      # lane party (1 Jan 2027): the same fireworks on two phones, the flash rule on the pixels, pins stay free, one confetti and drawn effects for people (never the ÖL! tap), the ceremony opens one medal at a time, everybody is home
run party-wk  $A party-pw.js gl wk   # the chip programs of the fireworks in WebKit (iPhone engine)
run btndress  $B btndress-pw.js   # lane btndress (owner 19 Nov, I-134): every season hat sits CENTRED on the ÖL! button like on a head (brim on the rim, tip away from Annat), snow look of the day (olbtn I-144: frost rim, knit beanie, flakes), never on the label / mug / timer / Ångra / Annat, inside a 360 px screen, taps unchanged, reduced = still (pixel mask)
run seasoncard $B seasoncard-pw.js  # owner 1 Jan 2027: the feasts of January and February: the hat and the colour of the day, the signs on the water, ONE card a day, the sheet with greetings, Knut (throw out the tree), lanterns + the red envelope, other time zones, reduced motion, Levande karta off (stub Mapbox)
run olbtn     $B olbtn-pw.js      # lane olbtn (24 Nov): I-144 snow look of the day (B4: one look per Stockholm day, hat days keep the hat + flakes, no white hair, frost off the Ångra / wait ring), A2 GLÖGG only 1-26 Dec + no mug on LÄSK!, A3 season colour never over LÄSK! + label contrast >= 4.5:1 on the real pixels, A18 joined rank cap 16-48 px, store + reduced = still
run locate    $A locate-pw.js '^(walk|wobble|fail|deny|rough|iphone|zoom)$'     # lane locate (1 Jan 2027, T9-maps): locate button 5 states with a fake GPS + compass (walk, wobble, refused, never, rough, iPhone), old place = grey with its age, no hole in the numbers at zoom 5.2 and 10.1-11, Swedish names, heat = people, buttons step back, 'Fågelvägen', search where the map is
run locate-b  $A locate-pw.js '^(left|here|pics|misc|heat|english)$'   # the second half of locate: left the bar, Hämta mig, a finger on the map, lights count people, English
run tilt      $A tilt-pw.js '^(btn|tilt|maths|taps|shots|reduced|raster|season)$'   # lane tilt (owner 15 Nov, I-115/I-117 M4): '3D' button above Locate, pitch 50 + two-finger tilt, stored choice, flat when zoomed far out, bounds/fitBounds/clusters when tilted, GL bar tap + one click router, pins on top, reduced = jump, raster = no tilt, aurora night = 62 + 3D tree (stub Mapbox without a token)
run tilt-perf $A tilt-pw.js '^perf$'   # the speed part of tilt: frame time flat vs tilted, alone on a machine (timing group)
run consent   $A consent-pw.js    # lane consent: real app (live site / store) sends no diagnostics before "Ja"; beta + test builds keep them; errors without device fields
NEEDS_MAPBOX=1 run ui1-map    $A ui1-map-pw.js   # ui1 B5 Ölpasset map style + B10 real zone pill at 360 px
NEEDS_MAPBOX=1 run arena     $A arena-pw.js      # owner 2 Jan 2027, I-200: Tegera Arena and Hitachi Arena are drawn with lit ice at zoom 14, 16 and in 3D, sign with puck and name, a tap opens the card with the bars inside
NEEDS_MAPBOX=1 run houses-map  $A houses-map-pw.js   # owner 31 Dec 2026: Mapbox's own houses at opacity 0 where Lantmateriet houses are loaded, no draw errors
run roofs     $A roofs-pw.js      # owner 1 Jan 2027: every Lantmäteriet house is drawn, with a roof, windows and a shadow; no roof generator = plain blocks (stub map, real generator)
NEEDS_MAPBOX=1 run looks-map $A looks-map-pw.js   # pictures
NEEDS_MAPBOX=1 run mapobj-map $A mapobj-map-pw.js   # js/mapobj.js + js/seasoncal.js: the golden 2027 on the lake (1-3 January, tap = salute), then the signs of each feast day on water or in a park, never on a bar
run trees     $A trees-pw.js      # owner 1 Jan 2027: every real tree (js/trees3d.js): drawn, lit, white after snow, green in July, never at a bar, back after a lost GL context; the real map when there is a token
run motion    $A motion-pw.js    # lane motion (1 Jan 2027, T6 + T1): flights by distance, no flight with "reduce motion", no jump after ÖL!, card + map as one, pins do not shiver, iOS 27 tap guard, one press for ÖL!, three presses, no DOM foam (stub map, real library)
NEEDS_MAPBOX=1 run barcard-map $A barcard-map-pw.js   # lane barcard I-133: the 9 bar card themes over the light (Skymning) and dark (Natt) GL map + a tap on the open bar's own pin only closes
# --- UI (mocked Supabase). GATING in CI ---
run ux3        $B ux3-pw.js
run social2    $B social2-pw.js
run invite     $B invite-pw.js     # lane invite E1: invite a friend in 3 taps from the map (Grupper → group pill → the app), same links as the JOIN sheet
run placecard  $B placecard-pw.js   # lane placesdata: place card (cuisine, hours, $ level, chips, links, OSM source; data + RPC mocked)
run fxg        $B fxg-pw.js        # ds50–ds60: bar sheet, group page, members, chat, ‹ ✕, warm, icons, join fixes
run strip      $B strip-test.js
run av2-wizard $B feat-av2-pw.js   # replaces av2-pw.js (old 9-chip editor; the wizard came in c317a9b)
run feat       $B feat-pw.js
run nf         $B nf-pw.js
run notif      $B notif-pw.js
run ntf        $B ntf-pw.js
run cam        $B cam-pw.js
run evx        $B evx-pw.js
run safe       $B safe-pw.js
run groupslib  $B groupslib-pw.js   # lane groupslib: 18+ with four digits and one button, group views, call-out, Synlighet, a friend's link, beer library
run groupslib-wk $B groupslib-pw.js age,invite wk   # the same first start and link page in the iPhone engine
run ds         $B ds-pw.js
run ds-layout  $B ds-layout-pw.js
run ds-sheet   $B ds-sheet-pw.js   # sheet rules (DESIGN.md), newest copy from the design agent; gating since 2026-11-08
run rpc-cover  $B rpc-cover-pw.js  # every RPC the main screens call must be answered by the mock (fixtures/rpc.js)
# auto check-in (js/autoci.js): runs only when that module is in docs/ (branch 01-autoci merged)
if [ -f "$REPO/docs/js/autoci.js" ]; then run autoci $B ac-pw.js; else skip autoci 'docs/js/autoci.js not merged yet'; fi
# --- ported agent tests (2026-11-09; were only in agent scratchpads). Mocked Supabase, Leaflet fallback (no Mapbox) ---
run fxm        $B fxm-pw.js        # map fixes ds31–ds42: ANNAT, ⓘ, Ikväll chip, auto check-in list, Auto hemma, Synlighet, calm start
run juice      $B juice-pw.js      # lane juice: ÖL! sound engine + Ljud switch, haptics Android-only, foam burst cap / reduced motion, no long task, CC0 voice clips
run pf         $B pf-pw.js         # pin follow (pinfolj.js) + people count / "Folk här" night totals
run folkhar    $B folkhar-pw.js    # I-120/I-122 "Folk här" face wall: shared-group label, count badge, tap menu (Skåla), strangers no name/number
run lg         $B lg-pw.js         # PNLOG usage + position log, consent, owner panel (stats.html), lx part (lgx-part.js)
run cln        $B cln-pw.js        # clean-up: vitals only with the log on, Nytt dates, rpc_bundle2, not_member, medals throttle
run dm         $B dm-pw.js         # dm B1: DM from Vänner → Meddelanden loads, sends, no not_member toast; not_member cache levels
run messages    $B messages-pw.js             # lane messages (1 Jan 2027): a message never lies on a button (sheet, chat, game, card of a bar, question), one event = one place, a face, the clock stands while the app is hidden
run messages-wk $B messages-pw.js webkit      # the same in the iPhone engine
run s1speed    $B s1speed-pw.js    # s1speed: CHATLIVE nudge reads the chat at once, optimistic bubble, dm_seen 4 s -> 30 s, flag off = old
run dialekt    $B dialekt-pw.js    # dialect-core D2: DIALEKT lookup order, B→A, off, vars, variant per night, 290 kommuner, settings row
run games2     $B games2-pw.js     # games lane: GM1 host handover, GM2 host-only switch, GM3 close confirm, GM5 list, GM6 hidden games
run gmparty    $B gmparty-pw.js    # gmparty (I-161/I-162): party rooms standard flow: one-tap lobby + invite, join request / host let in, host plays (GR-15), late joiner end, early end, quiet host, max players, 18+
run gmparty-wk $B gmparty-pw.js wk # the same in WebKit (iPhone engine, iPhone UA)
run bimp       $B bimp-pw.js       # bimp (I-164 Wave B): Imposter rework: neutral hold card, vote gate + clock + timeup, re-vote, typed clues, reveal on every phone, Krogspionen, end awards
run bimp-wk    $B bimp-pw.js wk    # the same in WebKit (iPhone engine, iPhone UA)
run gmspel     $B gmspel-pw.js     # lane gmspel (I-161/I-162): Spel rooms standard flow: request/host pop-up/watcher, host-only steps, seat kept on back, early end, quiz first drink, PN.spel.openRoom
run gmspel-wk  $B gmspel-pw.js webkit   # the same UI parts in WebKit (iPhone UA)
run b0shell    $B b0shell-pw.js    # lane b0shell (games Wave B step 0): the shared game shell (top bar, rail, seats, timer, staged reveal, results, sound) + one file per game + the hub line-up
run b0shell-wk $B b0shell-pw.js wk # the same in WebKit (iPhone engine, iPhone UA)
run bflock     $B bflock-pw.js     # lane bflock (I-164 Wave B): Flocken reveal on every phone, timer, merge tool, Välj ett, new questions; Bluffen loop (truth refused, vote, staged reveal, shared best / no crown)
run bflock-wk  $B bflock-pw.js wk  # the same in WebKit (iPhone engine, iPhone UA)
run bradar     $B bradar-pw.js     # lane bradar (I-164 Wave B, T10): Radarn team dial (one shared dial, 0563), fair dial (no thumb or lock before a touch), reveal on every phone, recap + awards, 162 pairs
run bradar-wk  $B bradar-pw.js wk  # the same in WebKit (iPhone engine, iPhone UA)
run blek       $B blek-pw.js       # lane blek (games Wave B): Kvällens spår (lek_feed), bingo claims + Stämmer?, Hemlig agent back (auto, faces, Uppdrag klart), no drink missions, Ikväll row
run blek-wk    $B blek-pw.js wk    # the same in WebKit (iPhone engine, iPhone UA)
run r-ci        $B r-ci-pw.js        # lane r-ci (I-167 R-64): one owner of Back: close + open 50 times with 80 ms, panels over a sheet, never out of the app
run bforfest    $B bforfest-pw.js    # lane bforfest (games Wave B): Förfest = one pass-the-phone game (Mix / Armé / Kungen), levels, honest counts, no repeats, pass, end summary, Kungen rules strip
run bforfest-wk $B bforfest-pw.js wk # the same in WebKit (iPhone engine, iPhone UA)
run bkort      $B bkort-pw.js      # lane bkort (I-164 Wave B): Skämskort judge reveal one by one + reactions, Vem skrev vad?, Skriv egna kort (moderation, report), Swedish in the filled sentence, Kvällens bästa svar
run bkort-wk   $B bkort-pw.js wk   # the same in WebKit (iPhone engine, iPhone UA)
run a1priv     $B a1priv-pw.js     # lane a1priv (I-164 Wave A): quiz from quiz_facts (no blocked / Spöke / drink-count facts), dealt deck without drink / hot cards, Passa, no "mest skyldiga", no store confetti, Kungaleken seed
run bquiz      $B bquiz-pw.js      # lane bquiz (I-164 Wave B): Gängkollen = a real quiz: server deadline timer + quiz_tick, locked answer, own look (no other product's shapes/colours), staged reveal of who picked what, points board, host auto next + Pausa, quiz_more facts, end awards
run bquiz-wk   $B bquiz-pw.js wk   # the same in WebKit (iPhone engine, iPhone UA)
run bgissa     $B bgissa-pw.js     # lane bgissa (I-164 Wave B): Gissa gänget: answer + guess the gang (guess before answer), host-step reveal on every phone, points only for good guesses, no penalty words, new cards + opt-in Vem list, end titles
run bgissa-wk  $B bgissa-pw.js wk  # the same in WebKit (iPhone engine, iPhone UA)
run txtfit     $B txtfit-pw.js     # every rank / KAOS / LIVE text fits at 390 px
run ds-motion  $B ds-motion-pw.js  # ds10 motion rules
run gw         $B gw-pw.js         # competitor-research build (gw.js): Ute ikväll?, previews, honest crowd, Följ mig hem timer
run inst       $B inst-pw.js       # screens show at once (no layout shift / late inserts) with slow RPCs (inst-mocks.js)
run social-b   $B social-b-pw.js   # social-b: S3 Betaversion, S4 e-mail login in beta, Dialekt row, S1 avatar focus, R1-06/07/08/15/21/25/28/41/47
run ui1        $B ui1-pw.js       # ui1 Wave 1: B3 day headers, B4 chip fades, B6 close jumps, B7 bar card, B10 pill, B11 tabs, B12 bubble
run social-a   $B social-a-pw.js  # social-a Wave 3: G1 Vänner actions, G2 Profil one list style, G3 titles/icons, G4 group tiles + colour, G5 pen badge, Gängkamp, R1-04/09/22/23/24, DM header
run after2     $B after2-pw.js     # lane after: A2 Kvällsrapporten (cards, awards, share card), R1-11 MEDEVAC chip only, R1-39 Mina kvällar chip
run moments    $B moments-pw.js    # lane after: GM7 moments (vad, Halvtid, bordet, Hemlig agent) + GM4 room card + moments in the report
run a4rel      $B a4rel-pw.js      # lane a4rel: I-25 idle-only reload, I-24 moments push-link race
run misc       $B misc-pw.js       # misc: X4 delete with 7 days to undo, F4 Grundare badge + owner cutoff, X5 film block + reportMenu, F3 film reports in the owner queue
run ride       $B ride-pw.js       # lane ride F1 (0420): request, offer card, first-accept race, live driver card, 5/10 min, cancel/Tack, drink rule, flag off / old server, R1-30
run ride3      $B ride3-pw.js      # lane ride3 (0495): destination, fast polls (fake clock: each step on the other phone <= 3 s), steps in order, role chats + read-aloud, Ring consent, LÄSK soda, ANNAT hidden while driving, flag re-ask
run places     $B places-pw.js     # lane places (19 Nov): E7 own town list (no Nominatim), E4 'Stämmer öppettiderna?' yes/no/fix + crowd fix + closed-place question + PGRST202, E3 'Sista bussen hem' (consent, rounded points, no key = no card)
run ridechip   $B ridechip-pw.js   # lane ridechip (I-124): ride status chip next to Ikväll (wait / accepted / på väg · N min / framme / du kör), tap = sheet, sheet opens once on accept, reload, one HUD row
run bars       $B bars-pw.js       # lane bars (1 Jan 2027, R10): the card knows where I am (in / out / far / closed / no position), the search understands a need, a town and a typing error, the calendar file of an event (390 + 360)
run bars-wk    $B bars-pw.js . wk  # the same in WebKit (iPhone), 390
run barsearch  $B barsearch-pw.js  # lane barsearch (I-126): bar search on the map: rail button (no overlap 390/360), own bars first (accent free, prefix, town word, whole country), N här nu, places on tap (mocked), pick = bar card, Senaste + reload, offline, scrim tap eats the click, Esc/back, reduced = jump, store
run beerui     $B beerui-pw.js     # lane beerui (I-132): Sök tabs Krogar | Öl (chips, styles, beers, typing finds both), style page, beer page (photo credit, guess, no Untappd / Systembolaget), rating, report, favourites -> profile, Tipsa en vän, DM beer card + picker, old server (PGRST202) local, På kran only with a list
run coordfix   $B coordfix-pw.js   # lane coordfix (G12 På kran row survives a late / stale card, G14 placesearch own town list first, glmap pickup-sync timer sleeps when covered)
run beerscan   $B beerscan-pw.js   # lane beerscan (I-140): camera button in the Öl search (44 px, lazy), fake camera, barcode -> beer page, unknown code, back/Esc, label text -> Menade du / open / search filled, camera denied + gallery picture, en, reduced motion, REAL Tesseract OCR from docs/vendor/tesseract under the page CSP
run bmadd      $B bmadd-pw.js   # lane bmadd (I-160 BM-add): add a missing beer (PN.beeradd: pre-fill, validation, beer_add -> my beer now, dup server/library, slow_down, offline queue -> sent + id swap, en) + the ZXing barcode reader (3 EAN-13 pictures; scanner picture: unknown EAN -> add form, known -> beer page)
run bmadd-wk   $B bmadd-pw.js wk   # the same in WebKit (iPhone engine: no BarcodeDetector, the ZXing WASM worker under the page CSP)
run beer2      $B beer2-pw.js      # lane beer2 (I-132 follow-ups): friends' favourite beers on the person card, beer tips in group + event chats and the group page preview, Tipsa en vän to a group, "Om data" licence page, data pass (no % / pack sizes in names, browse list = photo + real name, "Stil (gissning)")
run beerux     $B beerux-pw.js     # lane beerux (owner 21 Nov): I-139 ‹ back from a beer / style page opened in Sök › Öl, the person card, a style page, a chat tip; I-145 no dead ‹ (Inställningar + sweep); I-142 whole beer photo (contain, blurred copy); I-143 my 3 favourite beers first in the "Vilken sort?" strip after ÖL!
run mybeer     $B mybeer-pw.js     # lane mybeer (owner 22 Nov, I-146 P1 + I-147 Q1): ÖL! button = my beer (colour + foam, BLANC / GUINNESS, contrast, fit, wait colour, Vanlig ÖL!, 06:00, store, reduced, xmas hat, LÄSK wins, beer page), mini bottle on my / a group mate's pin (beer_lib_pins; never strangers / clusters; spoke; old server)
run dbhealth   $B dbhealth-pw.js   # lane dbhealth (24 Nov, I-138 + B6): dead-tap watch sees buttons (ux.dead b:1), a missing RPC asked once per page life, keep-history not asked for event chats + one retry, not_authenticated = reauth text, Min kväll follows the live count
run telem3     $B telem3-pw.js A,B,G,H,I,J,K   # lane telem3 (13 Dec, logs2 items 2 3 6 9 10 12 + gaps 4-8): no haptic-helper taps, P0001 reason class, net.fail per fn, err.js file/line/col/host, stable sheet key, ver sha, ob.* held until Ja, pub.open, map.hit, game/Spel/duel polls, dating/Founder/moments calls off, privacy (no ids/positions)
run telem3-wk  $B telem3-pw.js W   # the same telemetry in WebKit as an iPhone 13 Pro Max: ÖL! once, haptic tick silent, map.hit
run growth1    $B growth1-pw.js A,B   # lane growth1 (15 Dec): ?src=<tag> counted once per tag per phone per day (srcount.js, 0550), QR scan stays account-free; group page Bjud in = one-tap navigator.share with ?src=invite, copy + invite sheet fallback
run growth1-wk $B growth1-pw.js W     # the same in WebKit as an iPhone 13 Pro Max: the share call inside the tap, ?src counted once
NEEDS_MAPBOX=1 run telem3-gl $A telem3-pw.js GL   # map.hit on a real GL bar (gl-bar + olnu layer + ms) and a ring of taps around it (prints the misses)
run fixB       $B fixB-pw.js       # lane fixB (polish sweep 24 Nov): P-01 no driver mode after a drink (sheet + undo; LÄSK! no praise), P-02 Ångra closes Vilken sort?, P-12 strip grid/radius/close, P-17 Vatten + Läsk (post_soft, never a drink; Min kväll line), P-19 Kompisvakt 10+ and outline taxi
run beerlist   $B beerlist-pw.js   # lane beerlist (I-141): Öl tab = favourites (3 slots, "+ Lägg till" pick mode) + one sideways row per beer family (A1 cards: glow, family line, tags with words, one height); chips, search, camera, I-139 back + sideways place; "A ship full of IPA" says Alkoholfri 0,0 %; empty + error states
run barcard    $B barcard-pw.js    # lane barcard (owner 24 Nov, I-133 option A, A34 defaults): unique bar card band (9 themes, crest, seeded picture, Ölhall, chain/photo only with brand data), 56 px name bar, old parts kept, map tap closes, store, reduced, desktop
run sweepc     $B sweepC-pw.js     # lane fixC (polish sweep 24 Nov): bar card hours row + Mer scroll + Checka ut outline + one Rapportera fel + care line + phone + friends once (P-06/07/25), Sök nearest bars (P-20), beer dedupe + guess chip (P-11), favourite pick from Profil (P-14), beer page (P-26), Topplista friend tag (P-28)
# relgreen: sweep13c is a December test (LUCIA page clock + Node mock data from the same night): its test clock = 13 Dec 20:00
PN_TEST_NOW=2026-12-13T19:00:00Z run sweep13c    $B sweep13c-pw.js     # lane sweepC (review 13 Dec): T-12 one ÖL! decoration at a time + LIVE red, T-19 label/haptic/hat, T-15 undo 2 min, T-14 one answer per tap
PN_TEST_NOW=2026-12-13T19:00:00Z run sweep13c-wk $B sweep13c-pw.js wk  # the same in WebKit (iPhone 13 Pro Max)
run sweepf     $B sweepF-pw.js     # lane sweepF (review13 13 Dec): T-06 Kalla in location off + no rough spot + neutral placeholder, T-15 Min kväll undo row, T-41 LÄSK! count, T-38 event detail back + one Jag går, T-40 x8 words, T-02 Skåltimmen/Förfest, T-22/T-65 beer list
run sweepA     $B sweepA-pw.js     # lane sweepA (review13 13 Dec, sheets): AN-03 reduced no fade-out, DR-01/AN-07 one open path (off screen, no overshoot, final title), AN-02 cache hit = body in frame 1, AN-01 Profil|Inställningar panes, AN-04 no regroup/repaint, AN-05 no returning toast, UX-07 HUD under backdrop, PR-12 Grupper retry, AN-11, DR-13, DR-16
run sweepb     $B sweepB-pw.js chromium   # lane sweepB (review 13 Dec): one pop-up manager PN.popq (none in the first 10 s, one at a time, 1 tip/session, idle gate), no question over a sheet, KAOS only with text, age wall before 18+, short legal line, ticker type icons, no drink counts in headlines
run sweepb-wk  $B sweepB-pw.js webkit     # the same in WebKit (iPhone 13 Pro Max UA)
run sweepB2    $B sweepB2-pw.js chromium   # lane sweepB2 (review13 rest of lane B): plain toasts through PN.popq (first 10 s, budget; taps/errors at once), T-05 log note (equal buttons, no auto-hide, via popq), T-04 intro first + install guide after the first ÖL!, AN-11 Grupper|Vänner marker
run sweepB2-wk $B sweepB2-pw.js webkit     # the same in WebKit (iPhone 13 Pro Max UA)
run placesearch $B placesearch-pw.js   # lane a3search I-07: shared address search (Hemzon; mocked geocoder): near town first, list, Enter, no jump, mapbox flag
run hemzon   $B hemzon-pw.js     # lane hemzon I-127 (owner 16 Nov): Hemzon = Mapbox GL mini map (mocked GL), live address suggestions (mocked geocoders), one screen, 25 m radius, focus ring never cut, Auto hemma not at a bar
run walktime  $B walktime-pw.js   # lane walktime (PLAN E6, 24 Nov): "ca N min promenad" on the bar card (on-phone estimate, no call), none with a rough fix / no position, follows a new fix, Sök rows + "Inom 10 min promenad", route option (mocked Directions): cell centre not the GPS point, cache, error = estimate, hidden = no call
run sweepd    $B sweepD-pw.js     # lane sweepD (review13, 13 Dec): SOS only (T-03), one emoji map (T-50), checked in = pin-check (IC-08), bar crest glyph for one letter (IC-12), glass follows the word + solid ✕ + Info column (T-55), drawn medal badges (T-51), small rank icon (T-56)
run nights2   $B nights2-pw.js    # lane nights2 (logs2 1 + 4, 13 Dec): "Vem är du ute med?" card after the 1st drink without a group (one answer per tap, 7 days quiet, max 2), Inkorg "Missade notiser" (held pushes)
run main       $B main-pw.js       # lane main: S5 install guide first, R1-03 beta note caption, S2 Synlighet quick rows + R1-12, rail labels (first nights)
run eggs       $B eggs-pw.js       # lane s3eggs: 7 hidden Easter eggs (once a day, off in ride / Folj mig hem, reduced motion)
run d1settings  $B d1settings-pw.js  # lane d1settings: Inställningar = 8 rows -> pages with back, one Hem row, Konto page
run icons      $B icons-pw.js      # lane icons: 25 new PNI icons (unique, live area, labels), emoji → icon map (chrome pass, toasts), one meaning per icon
run a2ui       $B a2ui-pw.js       # lane a2ui: toast system, one row + divider, bottom bar CLS, Ikväll choice at first paint, drink icons
run c3chat     $B c3chat-pw.js     # lane c3chat: DM list fills the sheet, voice bubble edge, DM header avatar, avatar tap = profile card, Truppen plain time field + fixed sheet height
run friends2   $B friends2-pw.js   # lane friends2: I-90 Vänner rows full width + real avatars, I-89 card friend button centred, I-91 DM header = profile card
run figure     $B figure-pw.js     # lane figure (owner 1 Jan 2027, customisable character and clothes): the whole person on my profile, a friend's page, the group page and the editor; the wave; Gruppbild (privacy); store; speed
run figure-wk $B figure-pw.js profile,still,none,friend,group,editor wk   # the same in WebKit (iPhone 13 Pro Max)
run rewards    $B rewards-pw.js    # lane rewards (1 Jan 2027): "Ditt 2026" on the profile all January, no way into an empty 2027, the message of the year; no points message and no buzz for a beer
run rewards-wk $B rewards-pw.js door,late wk   # the same in WebKit (iPhone 13 Pro Max)
run profile    $B profile-pw.js    # lane profile (owner 13 Dec): ONE person page from Vänner, Medlemmar, chat, Folk här, map pin, Inkorg, my top-list row; privacy levels friend / group mate / stranger / blocked / me / gone / old server
run b1people   $B b1people-pw.js   # lane b1people: Blockerade row, one fold style, unblock opens the DM, mute bell state, profile card, group top card + chat card
run sec        $B sec-pw.js        # lane sec: Spöke also ends the check-in and the pin (H2)
run x8         $B x8-pw.js         # lane x8: weak signal: ÖL! outbox (offline / slow 3G / lost answer, no double log), 'Senast uppdaterad' + poll back-off, LÄSK!/spökläge
run offline    $B offline-pw.js    # lane offline (1 Jan 2027): nothing gets lost: 4 drinks in a cellar all arrive with their time, a 20 s server = one beer, 'Hemma' + 'Blockera' wait on the phone, a failed list is never 'empty', 'Servern är nere', the voice, big text
run offline-wk $B offline-pw.js wk # the voice and the big text in WebKit (iPhone engine)
run start1     $B start1-pw.js     # lane start1 (I-107 "the app opened twice"): saved map first on every start (dimmed + 'Senast uppdaterad'), new version waits (no reload under the user; real service-worker update cycle on temp copies of docs/), version-mix fix, tiles kept, no double download, wipe at logout / deletion
run swfix      $B swfix-pw.js      # lane swfix (A4b part 2 + B9): a new version takes over within 6 s at a restart and after 31 min in the background (no-DevTools Chromium, two stamped builds, slow old worker), Supabase/Mapbox calls bypass the worker; canvas effects never draw a negative radius after a slow tap (all tap effects x seeds, ÖL! burst, sky scenes, small and 0-size screens)
run iosperf    $B iosperf-pw.js    # lane iosperf (logs2 item 5, iPhone start): the Supabase client + session restore start early (js/authearly.js, before DOMContentLoaded), one client, the account-move flows keep the old order, a refused session still wipes
run iosperf-wk $B iosperf-pw.js wk   # the same in WebKit (iPhone engine)
run perfchat   $B perf-pw.js --part chat   # lane fixP: chat tick = 1 request (7 → 15 → 30 s), hidden 0, flag cache
run perfchat-b $B perf-pw.js --part sign   # sign-in burst ≤ 12 / 15 s, the chat on an old server (no 0466)
run perf       $B perf-pw.js --part open   # lane perf (load X10): ≤ 3 requests/min open, cold start ≤ 12, reopen
run perf-b     $B perf-pw.js --part rest   # game 2.5 s + 0 while hidden, busy back-off, old server (no 0465), no account
run srvsync    $B srvsync-pw.js    # lane srvsync: A7 pn_sync (versions, fallback to rpc_bundle2, hidden = 0), A8 draw only on change, B3 real errors (not "no network"), C6 medals not from the poll
run selftest   $B selftest-pw.js   # lane ciwork E10 (I-111): the test build's ▶ Självtest (testenv/testbar.js): one tap = staging check, ÖL!, 5 main sheets, page errors, failed calls; stops when not staging; not in docs/
run left       $B left-pw.js       # lane left (11 Nov): T-05b Regler before every post RPC (photo, voice, invite, event, wish …), Z1 zone_counts in the poll bundle
run fixm       $B fixm-pw.js       # lane fixM (test teams 11 Nov): T-10 fallback map tap rule + clusters, T-14 ticker one snapshot, T-15 top bar pill + Ute nu, T-24 crowd word
run heat       $B heat-pw.js       # lane heat (0485/0486): client draws the server heat; no double glow on my / my mate's pin; no glow near a village home
run fixmo      $B fixmo-pw.js      # lane fixMo (test teams round 2): N-05 host reveal + Förfest members, N-06 test-kit clock vs login, N-07 all moments, N-08/N-10 distinct crowd, N-09 checked-in mates, N-11 crowd line, N-12 takeover news nearby, N-13 GL-failed cluster tap, N-14 report to the group chat, N-19 copy
run followups  $B followups-pw.js  # lane followups: ride award (0453), Dagens order icon, Helgstreak empty, safety/legend icons, R1-26/29/38/40/42/45/48/49, R1-43 token swaps
run unlocks    $B unlocks-pw.js    # lane unlocks: achievements unlock avatar clothes (0508/0509): unlock sheet, Använd nu, Garderob, no drink counting, reduced motion
run fixs       $B fixs-pw.js       # lane fixS (test teams): T-01 full block DM + friend row, T-05 send after Regler, T-09/T-18 Synlighet, T-12 chat menu, T-13 Gängkamp in Inkorg, T-16 counts, T-17 Dialekt, T-23
run home       $B home-pw.js       # lane home (1 Jan 2027, safety): one "Jag är hemma", SOS that always goes out + the friend's card, the alarm box over every screen, no wrong "hemma" and no exact pin from a bad GPS, "Går hen att väcka?" first
run home-wk    $B home-pw.js wk    # the same in WebKit (iPhone engine, iPhone UA)
run fixc       $B fixc-pw.js       # lane fixC (test teams round 2): N-03 chat menu in a short chat, N-04/N-18 Mina vänner live, N-15 join count, N-16 invite GPS, N-17 group row, N-20 Anta, N-19/T-22 copy
run fixj       $B fixj-pw.js       # lane fixJ (test-team fixes): T-03 year once, T-04 first tap, T-06 no old morning card, T-07 beer moves check-in, T-20 lead, T-21 Barkungen week, T-22 copy
run fixj2      $B fixj2-pw.js      # lane fixJ 17 Dec: I-157 Min kväll names the beer of each drink; I-158 'Var dricker du?' pick / 'Är du på X?' yes = checked in (card at once, one line when not possible)
run fixj2-wk   $B fixj2-pw.js wk   # the same in WebKit (iPhone 13 Pro Max UA, 428x926)
run fixk       $B fixk-pw.js       # lane fixK 17 Dec: I-159 the beer menu (Sök > Öl) scrolls only up/down; each beer rail keeps its sideways swipe; a vertical swipe on a rail scrolls the list; other sideways rows keep their swipe
run fixk-wk    $B fixk-pw.js wk    # the same in WebKit (iPhone 13 Pro Max UA, 428x926)
run bmui       $B bmui-pw.js       # lane bmui 18 Dec (I-160 BM-ui): "Vilken öl?" panel after ÖL! (search, typo, EAN, recent, here tonight A-Ö, kinds, add, no timer, no toast/medal on a pick, beer page pick mode) + Öl tab home (Mina öl, 4 tiles, Länder, Bryggerier, beer_search fallback)
run bmui-wk    $B bmui-pw.js wk    # the same in WebKit (iPhone UA, 428x926)
run gminvite   $B gminvite-pw.js   # lane gminvite 17 Dec: I-161 a friend opens a game → pop-up on the other phones (map poll bundle), push {event:"game"} at once, blocked = nothing, Gå med / push link = into the room, Spel room card
run gminvite-wk $B gminvite-pw.js wk   # the same in WebKit (iPhone 13 Pro Max UA, 428x926)
run chat       $B chat-pw.js       # lane chat 1 Jan 2027 (R5): new lines in the group chat (number, "3 nya", "Nytt", button down), answer to one line, links, live group lines, a chat from the phone's old copy, the small repairs, tonight's plan on the group page
run chat-wk    $B chat-pw.js wk new,line   # the same in WebKit (the iPhone engine): new lines, answer to one line, the field over the keyboard
run drinks     $B drinks-pw.js     # lane drinks (1 Jan 2027, R6 6A-6D): cider, wine, 0,0 and water get the answer of ÖL! (number, Ångra 5 s, no joke), my own big button, the pause answers with water
run drinks-wk  $B drinks-pw.js wk  # the same in WebKit (iPhone UA): press, pause, hold, water
run games      $B games-pw.js      # lane games 1 Jan 2027: "Spela nu" (2 taps to the first card) + the five games on ONE phone, each played from start to end by 4 pretend players
run games-wk   $B games-pw.js wk   # the same in WebKit (iPhone engine, iPhone UA)
run pages      $B pages-pw.js      # lane pages 1 Jan 2027: the morning report tells only what 3 or more did together; my own morning; "Ditt 2026"; trail, bingo, agent, medals, passport, towns, promotion
run pages-wk   $B pages-pw.js report,mine,year wk   # the same in WebKit (iPhone engine)
run lateadd    $B lateadd-pw.js    # owner 26 Dec: hold ÖL! = 'Glömt en dryck?' (ready, wait, Ångra), one RPC, no new wait, Ångra, care card, night limit, Min kväll door
run lateadd-wk $B lateadd-pw.js wk # the same in WebKit (iPhone UA)
run hands      $B hands-pw.js      # lane hands 1 Jan 2027: touch area of the round map buttons, left hand, the real iPhone screen, start buttons that answer, the ÖL! clock answers, voice (slide away / lock), Checka in with Ångra, links open at once
run hands-wk   $B hands-pw.js rail,start,small,link wk   # the same in WebKit (iPhone engine)
run a2deliv    $B a2deliv-pw.js    # lane a2deliv 18 Dec (I-164 wave A): invite pop-up prio live (over a game room, not behind social), OS notice closed, live banner, mute per group, host join requests, Spelet är slut, live card first, Spel in Min kväll, wake lock + host toast
run a2deliv-wk $B a2deliv-pw.js wk   # the same in WebKit (iPhone UA)
run ownerfix   $B ownerfix-pw.js   # lane ownerfix (owner live test 11 Nov): Event sheet after Visa, Göm min pin = hide only, food icons, ticker gaps / one speed controller / reduced motion, price confirm + 1 rapport, Kontakt form
run kpi        $B kpi-pw.js        # lane kpi: X9 Nyckeltal owner panel (owner_kpi 0460, "<3" masks, wrong key) + no emoji in safety.js UI chrome (ds12)
run popfix     $B popfix-pw.js fb  # (ciwork G6: split by path, one run was 540 s) lane popfix: the bar popup on a PC: one card width (320-380 px) at every map position, no word broken mid-word, one-line buttons, the close button inside the card, no overflow (fallback + GL path, 360-2560 px)
run popfix-gl  $B popfix-pw.js gl '^(390|1280|1920)x'  # lane popfix: the same checks on the GL path (real Mapbox in CI)
run popfix-gl2 $B popfix-pw.js gl '^(2543|2560)x'  # the two big screens (one run was 360-510 s: the machine draws 4 million points)
run hooks-order $B hooks-order-pw.js   # lane w1-hooks: PN.hookList() order = the old app.js mods() list (85 names), every hooked module reached
run polish3    $B polish3-pw.js    # lane polish3: I-65 film photo tap = big view / hold = react (no emoji row), I-66 toast exit without the amber border, I-68 Grupper button = Grupper tab, I-69 Mina förslag + owner badge
run bump       $B bump-pw.js       # lane bump: Skåla med telefonen (flag pn_bump): shake fills, knock on 2 phones = ÖL! for both, tap fallback, pause text, iPhone permission
run dating2    $B dating2-pw.js    # dating2 (P-088): Öppen ikväll for two users on a fake 0530 server; stable + store load no dating code; every safety rule
# --- ci1 (code audit A1): tests that were in no CI shard. The two that fail today are in tests/e2e/not-in-ci.txt ---
run bold-krog   $B bold-krog-pw.js    # bd: Krogrundan card (bold lane, 9 Nov)
run bold-replay $B bold-replay-pw.js  # bd: night replay film
run bold-skal   $B bold-skal-pw.js    # bd: Skål moments
run bold-bump   $B bold-bump-pw.js    # bd: Skål! bump (cifix1: back in CI, chip text after dialekt p2)
run bold-hem    $B bold-hem-pw.js     # bd: Hem-läge (cifix1: back in CI, history push after close+open)
run camfilm     $B camfilm-pw.js      # film rolls + Spara alla: 6 films, picker, in-app shot, album save / share / ZIP
# --- WebKit (iPhone engine). Needs: npx playwright install webkit. CI: the shard with `webkit` in tests/e2e/shards.txt ---
run ds-motion-wk $B ds-motion-pw.js wk
run ds-layout-wk $B ds-layout-pw.js wk
run sweepd-wk $B sweepD-pw.js wk   # the same in WebKit (iPhone engine)
run nights2-wk $B nights2-pw.js wk   # the same in WebKit (iPhone engine)
run avwiz-ios    $B avwiz-ios-pw.js      # lane uifix3: I-123 character creator on an iPhone (sticky top, 2 tile rows, bar at the bottom, tab fade) + I-125 Annat look
run avwiz-ios-wk $B avwiz-ios-pw.js wk   # the same in WebKit (iPhone engine)
run sweepf-wk  $B sweepF-pw.js wk  # lane sweepF: the same in WebKit (iPhone engine)
run sweepA-wk  $B sweepA-pw.js wk  # lane sweepA: the same sheet checks in WebKit (iPhone 13 Pro Max)
run sweepE     $B sweepE-pw.js     # lane sweepE (review13 14 Dec, structure): T-07 one privacy sheet + O-8 grey dock, T-35 Min kväll chip/sheet, T-30 hubs (no 🏆, rail eye·calendar·Sök·Lager, Lager = layers, Ta dig hem), T-31 Du/Profil = me, T-37 Krogar ikväll + Meriter (person page), T-36 group flags, T-39/T-32 Sök
run sweepE-wk  $B sweepE-pw.js wk  # lane sweepE: the same in WebKit (iPhone 13 Pro Max, 428x926)
run sweepG     $A sweepG-pw.js     # lane sweepG (review13 lane G, map): T-18 map faces -> profile / Här nu, Ute nu row -> profile, T-57 disc ring + map padding + my marker off the bar parts, T-62 card at once, T-20 header nyss, T-60 header at 360, G18 pill corner tap, label re-place (GL stub without a token)
run sweepG-wk  $A sweepG-pw.js faces,ute,card,head wk   # the same main checks in WebKit (iPhone 13 Pro Max)
run people     $A people-pw.js     # lane people (1 Jan, R1 6.1/6.3/6.4, T6 S3): friends' faces first (sizes, rows, never a number), a tap on the 2nd face = the 2nd friend, since when, a friend lands / the third friend's lamp / glides / goes, reduced motion + store build still (GL stub without a token)
run card       $A card-pw.js       # lane card (1 Jan 2027): the friend card from every door, a face on the map = that friend, skål at once + back, "Ute nu" with Skål in the row, a push opens the card
run polish     $A polish-pw.js     # lane polish (1 Jan 2027, "Broken now" of the gallery): faces in "16 dricker här" and Meddelanden, glasses not on the number, a bar beside my friends keeps its number, the line label not on the friend, zoom 8 numbers, price row, "Vilken öl?" under the header, our icons in the games
run card-wk    $A card-pw.js card,skal,list wk   # the same card in WebKit (iPhone 13 Pro Max, picture map)
run start      $A start-pw.js      # lane start (1 Jan 2027, R11 6.1-6.5): install steps of the real Safari version, one tap out of Messenger, "Skåla med Lisa" after the join, the home screen question after the first skål
run start-wk   $A start-pw.js steps,out,first,ask wk   # the same in WebKit (the iPhone engine)
run sweepH     $B sweepH-pw.js     # lane sweepH (15 Dec): G19 Inkorg day label, G24 log note lets map taps through, G21 LÄSK! count by the driver, friend ⋯ action sheet, muted 'Har du en kod?', ride note in Min kväll
run sweepH-wk  $B sweepH-pw.js wk inbox,note,friend   # lane sweepH: the same main checks in WebKit (iPhone 13 Pro Max)
run sweepI     $B sweepI-pw.js     # lane sweepI (15 Dec): G30 Min kväll neutral texts (no uppdrag / avklarade / per timme), G28 LIVE red once the chaos alert is closed, B7 chat "+" at 360 px + map "i" without a ring
run sweepI-wk  $B sweepI-pw.js wk plus,night   # lane sweepI: the same in WebKit (iPhone 13 Pro Max)
run c4drinks    $B c4drinks-pw.js   # lane c4drinks: PNI.kind drink icons, beer-style picker >= 44 px, undo chip over Annat, Swish link per platform
run tickerfix2 $A tickerfix2-pw.js # lane tickerfix2 (owner 13 Nov): I-70 no '///' between ticker items, I-71 max one quiet/empty-map line per 30 min + fun lines + Systembolaget countdown, I-72 event lines only near the real position
run evsearch   $B evsearch-pw.js   # lane evsearch: I-73 event search (town / name, Går from a result), I-74/I-76 På plats + Köp biljett in the TV match window, I-75a one row per game
run night3     $B night3-pw.js   # lane night3: I-98/I-99 beer at the check-in place, I-97 search focus ring, I-96 stable search + grouped titles, I-95 departure chip tap
run nyfix      $B nyfix-pw.js   # owner 31 Dec 2026: one marker for me near my own drink pin ("Senaste" when I moved on), Grupper box, New Year countdown + fireworks at 00:00
run uifix4     $B uifix4-pw.js   # lane uifix4: A18 rank cap, D2 shorter count burst + ikväll chip, B9 44 px pin hit areas, I-95 "På väg till" chip, B5 pitch before the install guide, H2 small design fixes
# --- the BUILT site (ci1: CI shards with `site=bundled` in tests/e2e/shards.txt; ports A/B serve scripts/build-site.mjs output) ---
if [ -n "${PLAIN_PORT:-}" ]; then run bundle-smoke $B bundle-smoke-pw.js $PLAIN_PORT   # bundled site = plain site: modules, styles, lazy files, part errors, unbundle fallback, service worker offline
else skip bundle-smoke 'needs PLAIN_PORT (a plain docs/ server) and the built site on port B'; fi
run ci1        $B ci1-pw.js        # lane ci1: the live build (scripts/build-site.mjs): <= 20 start requests, one changed file = one bundle group downloaded again, PN_BUILD, plain mode = the old stamp, dotfiles in the artifact
run pack       $B pack-pw.js       # lane pack (A5): packed site vs today's single files: start js/css, bytes, 2nd + 3rd visit from the worker cache, data-demand files stay lazy, same modules (numbers in the log)
collect
# --- unit (no browser) ---
[[ notif-sw =~ $FILTER ]] && { (cd $D && timeout 120 node notif-sw-test.js $REPO > $LOG/notif-sw.1.log 2>&1); rc=$?
  p=$(grep -c '^PASS' $LOG/notif-sw.1.log); fl=$(grep -cE '^FAIL( |$)' $LOG/notif-sw.1.log); [ $rc != 0 ] && [ $fl = 0 ] && fl=1
  [ $fl != 0 ] && TOTALFAIL=$((TOTALFAIL+1)); RES+=("$(printf '%-16s %5s %5s  %-6s' notif-sw $p $fl $([ $fl = 0 ] && echo ok || echo FAIL))"); }
[[ local-lines =~ $FILTER ]] && { (cd $D && timeout 300 node local-lines-test.js "$REPO/docs/js" > $LOG/local-lines.1.log 2>&1); rc=$?
  p=$(grep -c '^PASS' $LOG/local-lines.1.log); fl=$(grep -cE '^FAIL( |$)' $LOG/local-lines.1.log); [ $rc != 0 ] && [ $fl = 0 ] && fl=1
  [ $fl != 0 ] && TOTALFAIL=$((TOTALFAIL+1)); RES+=("$(printf '%-16s %5s %5s  %-6s' local-lines $p $fl $([ $fl = 0 ] && echo ok || echo FAIL))"); }
[[ dialekt-packs =~ $FILTER ]] && { (cd $D && timeout 120 node dialekt-packs-test.js $REPO > $LOG/dialekt-packs.1.log 2>&1); rc=$?
  p=$(grep -c '^PASS' $LOG/dialekt-packs.1.log); fl=$(grep -cE '^FAIL( |$)' $LOG/dialekt-packs.1.log); [ $rc != 0 ] && [ $fl = 0 ] && fl=1
  [ $fl != 0 ] && TOTALFAIL=$((TOTALFAIL+1)); RES+=("$(printf '%-16s %5s %5s  %-6s' dialekt-packs $p $fl $([ $fl = 0 ] && echo ok || echo FAIL))"); }   # dialect lane: region packs (keys, vars, length, banned words)
echo
echo "SUMMARY  HEAD $HEAD  $(( ($(date +%s)-START)/60 )) min"
printf '%-16s %5s %5s  %-6s %s\n' TEST PASS FAIL STATUS NOTE
printf '%s\n' "${RES[@]}"
echo "tests failing: $TOTALFAIL"
{ echo "SUMMARY HEAD $HEAD"; printf '%s\n' "${RES[@]}"; echo "tests failing: $TOTALFAIL"; } >> $LOG/summary.txt
if [ -n "$GITHUB_STEP_SUMMARY" ]; then
  { echo '```'; printf '%-16s %5s %5s  %-6s %s\n' TEST PASS FAIL STATUS NOTE; printf '%s\n' "${RES[@]}"; echo "tests failing: $TOTALFAIL"; echo '```'; } >> "$GITHUB_STEP_SUMMARY"
fi
[ $TOTALFAIL = 0 ]
