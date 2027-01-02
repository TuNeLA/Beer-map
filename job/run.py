
import json, os, subprocess, sys, time, threading
J = json.load(open("job/job.json")); mine = J["chunks"][int(sys.argv[1])]; out = os.path.abspath("out"); os.makedirs(out, exist_ok=True)
lock = threading.Lock(); rc = {}; todo = list(mine); times = {}
def one(p):
    a = [x.replace("{part}", p).replace("{out}", out) for x in J["args"]]
    env = dict(os.environ, PN_OUT=out, PN_THREADS=str(max(1, (os.cpu_count() or 2) // max(1, min(J["par"], len(mine))))), PYTHONPATH=os.path.abspath("job/src"), PYTHONUNBUFFERED="1")
    t = time.time()
    with open(os.path.join(out, p + ".log"), "w") as f: rc[p] = subprocess.run([sys.executable, "job/src/" + J["script"], *a], stdout=f, stderr=subprocess.STDOUT, env=env).returncode
    times[p] = round(time.time() - t, 1)
    with lock: print("PART %s rc=%d %.1f s" % (p, rc[p], times[p]), flush=True)
def work():
    while True:
        with lock:
            if not todo: return
            p = todo.pop(0)
        one(p)
T = [threading.Thread(target=work) for _ in range(min(J["par"], len(mine)))]; [t.start() for t in T]; [t.join() for t in T]
json.dump(dict(times=times, rc=rc, cpus=os.cpu_count()), open(os.path.join(out, "times-%s.json" % sys.argv[1]), "w"))
for p in mine:
    if rc[p]: print("--- red: " + p); print("".join(open(os.path.join(out, p + ".log"), errors="replace").readlines()[-25:]))
sys.exit(1 if any(rc.values()) else 0)
