/* PintsNow — PN.figure.pin: the person as a picture for the map (lane figure, 1 Jan 2027, T10 items 2 and 3).
   The pins belong to js/mapart.js and js/avpins.js. NOT connected yet: this file only makes the picture. How to connect it:

     var pose = PN.figure.poseFor({ approx: accuracy > 100, ghost: spoke, driver: ..., toast: ..., arrivedMin: 4, seed: 123 });
     PN.figure.pin(spec, pose, 64, { ring: "#3ddc84", r: rank }).then(function (x) {
       if (!x) return;                                                  // rough position, Spöke or a picture error: keep the face of today
       if (!map.hasImage(x.id)) map.addImage(x.id, x.data, { pixelRatio: x.ratio });   // icon-anchor: "bottom", no rotation with the map
     });

   - pose null = no figure. A figure stands on a point, so a rough position (> 100 m) must never have one.
   - size = the height in CSS px: 64 for a friend, 72 for me. Under 52 px the drawing is flat and the face lines are thicker.
   - a white edge of 2 px: the person can be read on the dark and on the light map. A ring on the ground = the place.
   - one picture at a time (a phone stays smooth), each person + pose + size once (the last 60 are kept).
   Nothing is saved and nothing is sent. Store build: nothing that looks like alcohol in the hand. */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {}, F = PN.figure; if (!F) return;
  var KEEP = 60, kept = {}, order = [], chain = Promise.resolve();

  // the measures of one picture, in CSS px. k = px for one unit of the drawing (200 x 214), x0 = the cut left and right (empty in every pose)
  function plan(size) {
    size = Math.max(32, Math.min(160, size || 64)); var k = size / 214, edge = size < 52 ? 1.5 : 2, x0 = 24, foot = edge + 205 * k;
    return { size: size, k: k, edge: edge, x0: x0, w: Math.ceil((200 - 2 * x0) * k + 2 * edge + 2), h: Math.ceil(foot + 14 * k + 1.2), foot: foot, rx: 50 * k, ry: 14 * k, small: size < 52, ratio: Math.max(2, Math.min(3, Math.ceil(W.devicePixelRatio || 2))) };
  }
  function hash(s) { var h = 2166136261, i; for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function id(spec, pose, size, o) { var p = typeof pose === "string" ? { pose: pose } : pose || {}; return "fig-" + hash(JSON.stringify([spec, p.pose, p.mood, p.prop, p.hi, size, o && o.ring, o && o.r, W.OLNU_STORE ? 1 : 0])); }

  function load(svg, w, h) {
    return new Promise(function (ok, no) {
      var im = new W.Image(); im.onload = function () { ok(im); }; im.onerror = no;
      im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace("<svg ", '<svg width="' + w + '" height="' + h + '" '));
    });
  }
  function canvas(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function paint(im, P, ring) {
    var r = P.ratio, c = canvas(P.w * r, P.h * r), x = c.getContext("2d"), e = canvas(c.width, c.height), y = e.getContext("2d"), i, a, ox = P.edge + 1 - P.x0 * P.k, W0 = 200 * P.k * r, H0 = P.size * r;
    for (i = 0; i < 12; i++) { a = i * Math.PI / 6; y.drawImage(im, (ox + P.edge * Math.cos(a)) * r, (P.edge + P.edge * Math.sin(a)) * r, W0, H0); }
    y.globalCompositeOperation = "source-in"; y.fillStyle = "#fff"; y.fillRect(0, 0, e.width, e.height);
    x.fillStyle = x.strokeStyle = ring; x.lineWidth = 1.5 * r; x.beginPath(); x.ellipse(P.w / 2 * r, P.foot * r, P.rx * r, P.ry * r, 0, 0, 7); x.globalAlpha = 0.4; x.fill(); x.globalAlpha = 1; x.stroke();
    x.drawImage(e, 0, 0); x.drawImage(im, ox * r, P.edge * r, W0, H0);
    return c;
  }
  function pin(spec, pose, size, o) {
    o = o || {}; if (!spec || !pose) return Promise.resolve(null);
    var P = plan(size), p = typeof pose === "string" ? { pose: pose } : pose, key = id(spec, p, P.size, o);
    if (kept[key]) return kept[key];
    var job = chain.then(function () {
      return load(F.svg(spec, { pose: p.pose, mood: p.mood, prop: p.prop, hi: p.hi, r: o.r, small: P.small, dry: W.OLNU_STORE ? 1 : 0, shadow: false }), Math.round(200 * P.k * P.ratio), Math.round(P.size * P.ratio));
    }).then(function (im) {
      var c = paint(im, P, o.ring || "#3ddc84"); return { id: key, data: c.getContext("2d").getImageData(0, 0, c.width, c.height), canvas: c, ratio: P.ratio, w: P.w, h: P.h, foot: P.foot };
    }).catch(function () { delete kept[key]; return null; });
    chain = job.then(function () { return new Promise(function (ok) { (W.requestIdleCallback || function (f) { W.setTimeout(f, 16); })(ok, { timeout: 200 }); }); });
    kept[key] = job; order.push(key); if (order.length > KEEP) delete kept[order.shift()];
    return job;
  }
  F.pin = pin; F.pinId = id; F.pinPlan = plan;
})();
