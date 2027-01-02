# the side line of the horse without numpy-cv2 (for Blender): written by `python3 horse_line.py` in the system python
import json, os
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), "horse_line.json")
def line(): return json.load(open(F))["line"]
def inset(r): return json.load(open(F))["inset"]
if __name__ == "__main__":
    import horse; from shapely.geometry import Polygon
    L = Polygon(horse.smooth_line(horse.SIDE, 6)).buffer(0); q = L.buffer(-1.0); json.dump({"line": [[round(a, 2), round(b, 2)] for a, b in L.exterior.coords[:-1]], "inset": [[round(a, 2), round(b, 2)] for a, b in q.exterior.coords[:-1]]}, open(F, "w"))
