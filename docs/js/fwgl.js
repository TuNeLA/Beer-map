/* PintsNow — FWGL (lane party, 1 Jan 2027). PN.fwgl draws a firework plan (js/fwplan.js) on ONE own canvas over the map.
   The graphics chip calculates the place of each star from its age (the same formula as PN.fw.at), so the phone's own work is small:
   per frame it sends only the time. Two calls for all stars (tails, heads) + some soft discs (flash, smoke, light on the ground).
   Order: tails → heads → flashes → each pin is cut free (a soft edge) → smoke → light on the ground.
   The canvas lies in the pane "season" (z 370): under every face, pin and button. It takes no tap.
   THE DARK is not here: dark() puts it in the map's own drawing (see there). js/seasonsky.js draws this canvas in the same frame as the map.
   No WebGL or a lost context: flat() draws the same stars with plain lines on the season canvas. */
(function () {
  "use strict";
  var W = window, D = W.document, PN = W.PN = W.PN || {}, F = 16;
  var cv = null, g = null, ext = null, pr = {}, buf = {}, cur = null, w = 0, h = 0, R = 1, dead = false, freeT = 0;
  var stats = { frames: 0, ms: 0, max: 0, stars: 0, calls: 0, lod: 0, gl: 0 };

  /* ---------- the small programs of the chip ---------- */
  var HEAD = "precision highp float;attribute vec4 A,B,C,D;uniform float T,R,Q;uniform vec4 V;uniform vec2 S;uniform vec3 P[15];varying vec3 c;" +
    "vec3 at(float u){float e=(1.-exp(-A.z*u))/A.z;return B.xyz+C.xyz*e-vec3(0.,A.w/A.z*(u-e),0.);}" +
    "float per(float z){return V.w/(V.w-z);}" +
    "vec2 px(vec3 p){float f=per(p.z);return vec2(V.x+p.x*V.z*f,V.y-p.y*V.z*f);}" +
    "vec4 clip(vec2 p){return vec4(p.x/S.x*2.-1.,1.-p.y/S.y*2.,0.,1.);}" +
    // D.w over 1.5 = a comet that splits: it burns to its last moment. A slow shell (little drag) lights up more slowly, else its heart is one white disc
    "float li(float a){return 1.-smoothstep(A.y*(D.w>1.5?.94:.6),A.y,a);}float up(float k,float a){return smoothstep(.02,min(.36*k,.54*k/A.z),a);}" +
    // white and hot at first, then the first colour, then the second one
    "vec3 col(float a){float m=fract(D.y);vec3 k=mix(P[int(D.x+.5)],P[int(floor(D.y))],smoothstep(m-.08,m+.08,a/A.y));return D.z<-1.5?k:mix(k,vec3(1.),.8*(1.-up(.95,a)));}";
  var TAIL = HEAD + "attribute vec2 q;varying float s;void main(){float u=T-A.x,tl=max(B.w,.02),L=A.y;c=vec3(0.);s=q.y;" +
    "if(u<0.||u>L+tl){gl_Position=vec4(2.,2.,2.,1.);return;}" +
    "float a=clamp(u-q.x*tl,0.,L),o=clamp((u-a)/tl,0.,1.),e=exp(-A.z*a);vec3 v=C.xyz*e-vec3(0.,A.w/A.z*(1.-e),0.),p3=at(a);" +
    "vec2 p=px(p3),d=vec2(v.x,-v.y);float sp=length(d);d=sp>1.?d/sp:vec2(0.,1.);" +
    "float b=pow(1.-o,1.5)*li(a);if(D.z>=-1.5)b*=.12+.88*up(1.1,u);" +
    "if(D.z<-1.5){b*=smoothstep(0.,D.w+.001,u);p.x+=sin(a*30.)*1.1*V.z;}" +
    "else if(D.z<0.){float n=fract(sin(dot(vec2(floor(a*34.+D.w*57.),floor(T*15.)+D.w*91.),vec2(12.98,78.23)))*43758.5);b*=mix(1.,.2+2.1*n*n,-D.z*smoothstep(.1,.5,a));}" +
    "float hw=max(C.w*V.z*per(p3.z)*mix(.5,.22,o),.6/R)+.5/R;p+=vec2(-d.y,d.x)*q.y*hw;" +
    "c=col(a)*mix(vec3(1.),vec3(1.,.55,.26),o*.85)*b*Q;gl_Position=clip(p);}";
  var TAILF = "precision mediump float;varying vec3 c;varying float s;void main(){float e=1.-s*s;vec3 k=c*e*e*1.15;gl_FragColor=vec4(k,max(k.r,max(k.g,k.b))*.72);}";
  var DOT = HEAD + "void main(){float u=T-A.x;c=vec3(0.);gl_PointSize=1.;if(u<0.||u>A.y){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 p=at(u);" +
    "float b=li(u);if(D.z>0.){float s=fract(u*D.z+D.w);b*=s<.45?1.5:.06;}else if(D.z<-1.5)b*=.8*smoothstep(0.,D.w+.001,u);else b*=.84+.16*sin(u*31.+D.w*44.);" +
    "float y=D.z<-1.5?1.:up(1.,u);b*=.1+.9*y;gl_PointSize=clamp((8.+C.w*3.6)*(.4+.6*y)*V.z*per(p.z)*R,3.,96.);c=col(u)*b*Q;vec2 o=px(p);if(D.z<-1.5)o.x+=sin(u*30.)*1.1*V.z;gl_Position=clip(o);}";
  var DOTF = "precision mediump float;varying vec3 c;void main(){vec2 o=gl_PointCoord*2.-1.;float r=dot(o,o);if(r>1.)discard;float n=1.-r,a=n*n*n*n*.62,k=1.-smoothstep(0.,.085,r),m=max(c.r,max(c.g,c.b));" +
    "gl_FragColor=vec4(c*a+mix(c,vec3(m),.18)*k*1.1,min(1.,(k*.9+a*.55)*m));}";
  var SOFT = "precision highp float;attribute vec2 q;uniform vec4 B;uniform vec2 S;varying vec2 v;void main(){v=q;vec2 p=B.xy+q*B.zw;gl_Position=vec4(p.x/S.x*2.-1.,1.-p.y/S.y*2.,0.,1.);}";
  // M: 0 flat, 1 soft disc, 2 flash, 3 smoke, 4 a box with round corners (H = soft edge, corner)
  var SOFTF = "precision highp float;varying vec2 v;uniform vec4 C,B;uniform vec2 H;uniform float M;" +
    "float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x),f.y);}" +
    "void main(){float r=length(v),m=1.;if(M>3.5){vec2 d=max(abs(v)*B.zw-(B.zw-H.x-H.y),0.);m=1.-smoothstep(0.,H.x,length(d)-H.y);}" +
    "else if(M>2.5){float n=ns(v*2.2+H)*.6+ns(v*4.7+H*1.7)*.4;m=(1.-smoothstep(.15,1.,r+(n-.5)*.7))*(.45+.75*n);}" +
    "else if(M>1.5){m=.9*exp(-r*r*46.)+.4*exp(-r*r*4.5)*(1.-smoothstep(.7,1.,r));}else if(M>.5){m=1.-smoothstep(0.,1.,r);m*=m;}" +
    "if(M>.5&&M<1.5)m+=(h1(gl_FragCoord.xy)-.5)*.02*m;gl_FragColor=C*m;}";

  function prog(vs, fs) {
    var p = g.createProgram(); [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]].forEach(function (x) { var s = g.createShader(x[0]); g.shaderSource(s, x[1]); g.compileShader(s); g.attachShader(p, s); });
    ["q", "A", "B", "C", "D"].forEach(function (n, i) { g.bindAttribLocation(p, i, n); }); g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error("fwgl link " + (g.getProgramInfoLog(p) || ""));
    var u = {}; for (var i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i++) { var k = g.getActiveUniform(p, i).name.replace("[0]", ""); u[k] = g.getUniformLocation(p, k); }
    return { p: p, u: u };
  }
  function start(pane) {
    if (dead || !pane) return false;
    if (cv) { if (cv.parentNode !== pane) pane.appendChild(cv); return true; }
    try {
      var c = D.createElement("canvas"), o = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false };
      c.className = "pn-fw"; c.setAttribute("aria-hidden", "true"); c.style.cssText = "position:absolute;left:0;top:0;pointer-events:none";
      g = c.getContext("webgl2", o); ext = null;
      if (!g) { g = c.getContext("webgl", o); ext = g && g.getExtension("ANGLE_instanced_arrays"); if (!ext) throw new Error("no webgl"); }
      pr = { tail: prog(TAIL, TAILF), dot: prog(DOT, DOTF), soft: prog(SOFT, SOFTF) };
      var v = []; for (var i = 0; i <= 8; i++) v.push(i / 8, -1, i / 8, 1);
      buf = { strip: g.createBuffer(), quad: g.createBuffer(), stars: g.createBuffer() };
      g.bindBuffer(g.ARRAY_BUFFER, buf.strip); g.bufferData(g.ARRAY_BUFFER, new Float32Array(v), g.STATIC_DRAW);
      g.bindBuffer(g.ARRAY_BUFFER, buf.quad); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
      g.enable(g.BLEND); g.disable(g.DEPTH_TEST); g.clearColor(0, 0, 0, 0);
      // the phone took the chip away (iPhone: app in the background): plain lines for 10 s, then it may try again
      c.addEventListener("webglcontextlost", function (e) { e.preventDefault(); if (cv !== c) return; drop(); dead = true; W.setTimeout(function () { dead = false; }, 10000); });
      cv = c; cur = null; w = h = 0; pane.appendChild(c); stats.gl = ext ? 1 : 2; return true;
    } catch (e) { dead = true; cv = g = null; try { console.warn("pn fwgl", e && e.message); } catch (x) {} return false; }
  }
  function size(nw, nh, nr) { if (nw === w && nh === h && nr === R) return; w = nw; h = nh; R = nr; cv.width = Math.round(w * R); cv.height = Math.round(h * R); cv.style.width = w + "px"; cv.style.height = h + "px"; }
  function drop() { if (cv && cv.parentNode) cv.parentNode.removeChild(cv); cv = g = cur = null; buf = {}; }
  function hide() { if (cv) cv.style.display = "none"; }   // a sheet lies over the map: nothing is drawn, the clock goes on
  // the show is over: an empty canvas at once; 5 s later the memory of the chip is free again
  function end() {
    undark(); if (!cv) return; hide(); W.clearTimeout(freeT);
    freeT = W.setTimeout(function () { var x = g && g.getExtension("WEBGL_lose_context"), c = cv; drop(); if (x && c) { try { x.loseContext(); } catch (e) {} } }, 5000);
  }

  /* ---------- one picture ---------- */
  function div(i, n) { if (ext) ext.vertexAttribDivisorANGLE(i, n); else g.vertexAttribDivisor(i, n); }
  function soft(x, y, rx, ry, c, m, h1, h2) { var u = pr.soft.u; g.uniform4f(u.B, x, y, rx, ry); g.uniform4f(u.C, c[0], c[1], c[2], c[3]); g.uniform1f(u.M, m); g.uniform2f(u.H, h1 || 0, h2 || 0); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); stats.calls++; }
  function useSoft() {
    g.useProgram(pr.soft.p); g.uniform2f(pr.soft.u.S, w, h); g.bindBuffer(g.ARRAY_BUFFER, buf.quad); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); div(0, 0);
    for (var i = 1; i < 5; i++) { g.disableVertexAttribArray(i); div(i, 0); }
  }
  function inst(from, n) { g.bindBuffer(g.ARRAY_BUFFER, buf.stars); for (var i = 0; i < 4; i++) { g.enableVertexAttribArray(i + 1); g.vertexAttribPointer(i + 1, 4, g.FLOAT, false, F * 4, from * F * 4 + i * 16); div(i + 1, n); } }
  function uni(p, plan, t, a, v) { g.useProgram(p.p); g.uniform1f(p.u.T, t); g.uniform1f(p.u.R, R); g.uniform1f(p.u.Q, a); g.uniform4f(p.u.V, v.x, v.y, v.k, 900); g.uniform2f(p.u.S, w, h); g.uniform3fv(p.u.P, plan.flat); }
  function pins(holes, edge) { for (var i = 0; i < holes.length; i++) { var q = holes[i]; soft((q[0] + q[2]) / 2, (q[1] + q[3]) / 2, (q[2] - q[0]) / 2 + edge, (q[3] - q[1]) / 2 + edge, [0, 0, 0, 1], 4, edge, 10); } }
  // v = { x, y (the ground point, px), k (px for one unit), w, h, R, tilt }, holes = [[left, top, right, bottom]] now, a = 0..1 fade
  function draw(pane, plan, t, a, v, holes) {
    if (!start(pane)) return false;
    var t0 = W.performance.now(), i, u;
    W.clearTimeout(freeT); cv.style.display = ""; size(v.w, v.h, v.R); stats.calls = 0;
    if (cur !== plan) { cur = plan; plan.flat = new Float32Array([].concat.apply([], plan.cols)); g.bindBuffer(g.ARRAY_BUFFER, buf.stars); g.bufferData(g.ARRAY_BUFFER, plan.S, g.STATIC_DRAW); }
    g.viewport(0, 0, cv.width, cv.height); g.clear(g.COLOR_BUFFER_BIT);
    var sp = PN.fw.span(plan, t), n = sp[1] - sp[0]; stats.stars = n; g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    if (n > 0) {
      uni(pr.tail, plan, t, a, v); g.bindBuffer(g.ARRAY_BUFFER, buf.strip); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); div(0, 0); inst(sp[0], 1);
      if (ext) ext.drawArraysInstancedANGLE(g.TRIANGLE_STRIP, 0, 18, n); else g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 18, n);
      uni(pr.dot, plan, t, a, v); g.disableVertexAttribArray(0); inst(sp[0], 0); g.drawArrays(g.POINTS, 0, n); stats.calls += 2;
    }
    useSoft();
    plan.hearts.forEach(function (q) { u = (t - q.t) / 0.3; if (u < 0 || u > 1) return; var c = plan.cols[q.c], f = (1 - u) * (1 - u) * a, r = q.r * (0.75 + 0.5 * u) * v.k * 1.5; soft(v.x + q.x * v.k, v.y - q.y * v.k, r, r, [(0.55 + 0.45 * c[0]) * f, (0.55 + 0.45 * c[1]) * f, (0.55 + 0.45 * c[2]) * f, 0.7 * f], 2); });
    if (holes.length) { g.blendFunc(g.ZERO, g.ONE_MINUS_SRC_ALPHA); pins(holes, 14); }   // a star goes behind a pin. Only the stars: a hole in the smoke or in the light on the ground was a dark box round each pub
    if (stats.lod < 1) glow(plan, t, a, v);
    i = W.performance.now() - t0; stats.frames++; stats.ms += i; stats.max = Math.max(stats.max, i);
    return true;
  }
  // light on the ground (up in 80 ms, down in 600 ms, a warm white, never over 0.20) and the smoke that the next shells light up
  function glow(plan, t, a, v) {
    g.blendFunc(g.ONE, g.ONE);
    plan.lights.forEach(function (q) { var u = t - q.t; if (u < 0 || u > 0.68) return; var f = (u < 0.08 ? u / 0.08 : 1 - (u - 0.08) / 0.6) * q.a * a, r = 190 * v.k; soft(v.x + q.x * v.k, v.y - 12 * v.k, r, r * (v.tilt ? 0.5 : 0.8), [f, 0.87 * f, 0.68 * f, 0], 1); var c = plan.cols[q.c], r2 = q.r * 1.9 * v.k; f *= 0.95; soft(v.x + q.x * v.k, v.y - q.y * v.k, r2, r2, [(0.25 + 0.75 * c[0]) * f, (0.25 + 0.75 * c[1]) * f, (0.25 + 0.75 * c[2]) * f, 0], 1); });
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    plan.smoke.forEach(function (q) {
      var u = t - q.t; if (u < 0 || u > q.L) return; var e = u / q.L, f = Math.min(1, u / 0.35) * (1 - e) * q.a * a, lit = 0.55, r = (q.r0 + (q.r1 - q.r0) * (1 - Math.exp(-2.2 * e))) * v.k, c = [0.62, 0.66, 0.82];
      plan.hearts.forEach(function (b) { var d = t - b.t; if (d < 0 || d > 0.7) return; var near = 1 - Math.min(1, Math.hypot(b.x - q.x, b.y - q.y) / 130); if (near > 0) { var s = near * (1 - d / 0.7) * 1.1, k = plan.cols[b.c]; lit += s; c = [0, 1, 2].map(function (j) { return c[j] + (k[j] - c[j]) * Math.min(0.75, s); }); } });
      f *= lit; soft(v.x + (q.x + 9 * u) * v.k, v.y - (q.y + 5 * u) * v.k, r, r * 0.82, [c[0] * f, c[1] * f, c[2] * f, 0.55 * f], 3, q.ph * 9, q.ph * 4);
    });
  }

  /* ---------- the dark: a part of the map ----------
     Before: a dark sheet on our own canvas, with a hole for each pin. It was late while a finger moved the map, and round each pub stood a bright box
     (owner 2 Jan 2027, I-205 "everything darkens except around like things", I-206 "this darkening thing, it doesn't follow along that well").
     Now: ONE layer in the map's own drawing, over the ground, the houses and the street names and under all lamps, bars, names and faces of ours. So it is
     never late and needs no hole. It spreads out from the place where the show starts, stays weaker round a sign that shines (the golden year) and never
     takes more than DARK of the light. A map that stands still is drawn again only while the dark comes and goes. */
  var DARK = 0.4, DL = "pn-dark", LOW = ["olnu-clouds", "olnu-heat", "pn-light-halo-a", "pn-light-halo-b", "pn-ss-glow", "pn-ss-wire", "pn-ss-bulb-bloom", "olnu-place", "olnu-bar-dote", "olnu-bar-dot", "olnu-bar-lbl", "olnu-bar-full"], dk = null;
  var DVS = "#version 300 es\nin vec2 q;void main(){gl_Position=vec4(q,0.,1.);}";
  // u_c: the middle (px), the front of the dark, its soft width · u_k: strength, tilt, px of the chip for one px, height · u_b: a sign that shines (middle, half size), u_s: how much
  var DFS = "#version 300 es\nprecision highp float;uniform vec4 u_c,u_k,u_b[2];uniform vec2 u_s;uniform vec3 u_ink,u_gold;out vec4 o;void main(){vec2 p=vec2(gl_FragCoord.x,u_k.w-gl_FragCoord.y)/u_k.z;" +
    "float a=u_k.x*(1.-smoothstep(u_c.z-u_c.w,u_c.z,length((p-u_c.xy)*vec2(1.,u_k.y)))),l=0.;" +
    "for(int i=0;i<2;i++){float e=length(max(abs(p-u_b[i].xy)-u_b[i].zw,0.)*vec2(1.,u_k.y))/(u_b[i].w*1.5+46.),w=u_s[i]*exp(-e*e*2.);l+=w*smoothstep(0.,.4,e)*a;a*=1.-.92*w;}" +
    "a+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.006*step(.001,a);o=vec4(u_ink*a+u_gold*l,a);}";
  function darkDraw(c) {   // the map calls this in its own picture: the camera is the camera of this picture
    if (!dk || !(dk.k > 0.002)) return; var m = dk.m, x = dk.x, u, i, e = m.getCanvas(), w = parseFloat(e.style.width) || e.clientWidth, h = parseFloat(e.style.height) || e.clientHeight, r = e.width / w, q = m.project(dk.o.ll), ty = 1 / Math.max(0.45, Math.cos(m.getPitch() * Math.PI / 180)), far = 0, b = [], s = [0, 0], t0 = W.performance.now();
    if (!x || x.c !== c) { try { x = dk.x = darkMake(c); } catch (err) { dk.k = 0; stats.derr = String(err && err.message || err); return; } }
    q = { x: Math.max(-w, Math.min(2 * w, q.x)), y: Math.max(-h, Math.min(2 * h, q.y)) };
    [[0, 0], [w, 0], [0, h], [w, h]].forEach(function (p) { far = Math.max(far, Math.hypot(p[0] - q.x, (p[1] - q.y) * ty)); });
    for (i = 0; i < 2; i++) { var z = dk.lit[i], p = z && quad(m, z); if (p) s[i] = 1; b.push.apply(b, p || [-9999, -9999, 1, 1]); }
    dk.at = [q.x, q.y]; dk.boxes = b; var soft = 0.55 * far + 60; u = x.u;
    c.useProgram(x.p); c.bindVertexArray(x.v); c.disable(c.DEPTH_TEST); c.disable(c.CULL_FACE); c.enable(c.BLEND); c.blendFunc(c.ONE, c.ONE_MINUS_SRC_ALPHA);
    c.uniform4f(u.u_c, q.x, q.y, dk.g * (far + soft), soft); c.uniform4f(u.u_k, dk.k * DARK, ty, r, e.height); c.uniform4fv(u.u_b, b); c.uniform2f(u.u_s, s[0], s[1]); c.uniform3f(u.u_ink, 0.016, 0.02, 0.07); c.uniform3f(u.u_gold, 0.42, 0.27, 0.07);
    c.drawArrays(c.TRIANGLES, 0, 3); c.bindVertexArray(null); stats.dark = (stats.dark || 0) + 1; stats.darkMs = W.performance.now() - t0;
  }
  function darkMake(c) {
    var p = c.createProgram(), u = {}, v = c.createVertexArray(), b = c.createBuffer(); [[c.VERTEX_SHADER, DVS], [c.FRAGMENT_SHADER, DFS]].forEach(function (x) { var s = c.createShader(x[0]); c.shaderSource(s, x[1]); c.compileShader(s); c.attachShader(p, s); c.deleteShader(s); });
    c.bindAttribLocation(p, 0, "q"); c.linkProgram(p); if (!c.getProgramParameter(p, c.LINK_STATUS)) throw new Error("fwgl dark " + (c.getProgramInfoLog(p) || ""));
    ["u_c", "u_k", "u_b", "u_s", "u_ink", "u_gold"].forEach(function (n) { u[n] = c.getUniformLocation(p, n); });
    c.bindVertexArray(v); c.bindBuffer(c.ARRAY_BUFFER, b); c.bufferData(c.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), c.STATIC_DRAW); c.enableVertexAttribArray(0); c.vertexAttribPointer(0, 2, c.FLOAT, false, 0, 0); c.bindVertexArray(null);
    return { c: c, p: p, u: u, v: v, b: b };
  }
  // the box of a sign on the screen, from [west, south, east, north, metres high] → [middle x, y, half width, half height] or null (not on the screen)
  function quad(m, z) {
    var x = [], y = []; [[0, 1], [2, 1], [2, 3], [0, 3]].forEach(function (k) { var q = m.project([z[k[0]], z[k[1]]]); x.push(q.x); y.push(q.y); });
    var l = Math.min.apply(null, x), r = Math.max.apply(null, x), t = Math.min.apply(null, y), b = Math.max.apply(null, y); if (!isFinite(l + r + t + b) || r - l > 4000) return null;
    t -= (z[4] || 0) * (r - l) / ((z[2] - z[0]) * 111320 * Math.cos(z[1] * Math.PI / 180)) * Math.sin(m.getPitch() * Math.PI / 180);   // it stands up in the tilted view
    return [(l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2];
  }
  // k = 0..1 how dark, o = { ll: [lng, lat] where it starts, g: 0..1 how far it has come, lit: signs that shine }. → true: the map draws it. k = 0: gone
  function dark(m, k, o) {
    if (!m || !m.addLayer || !m.isStyleLoaded) return false;
    if (!(k > 0)) { undark(); return true; }
    if (!dk || dk.m !== m) { undark(); dk = { m: m, k: 0, g: 0, lit: [], x: null, o: o }; }
    try { if (!m.getLayer(DL)) { var at = LOW.filter(function (l) { return m.getLayer(l); })[0]; m.addLayer({ id: DL, type: "custom", renderingMode: "2d", render: darkDraw, onRemove: function (mm, c) { var x = dk && dk.x; if (x && x.c === c) dk.x = null; if (x && !c.isContextLost()) { c.deleteProgram(x.p); c.deleteVertexArray(x.v); c.deleteBuffer(x.b); } } }, at); } } catch (e) { dk = null; return false; }
    var g = o.g == null ? 1 : o.g; dk.lit = o.lit || []; if (Math.abs(k - dk.k) > 0.003 || Math.abs(g - dk.g) > 0.003 || dk.o.ll !== o.ll) { dk.k = k; dk.g = g; dk.o = o; m.triggerRepaint(); }
    return true;
  }
  function undark() { var d = dk; if (!d) return; try { if (d.m.getLayer(DL)) d.m.removeLayer(DL); } catch (e) {} dk = null; }

  /* ---------- no WebGL: the same stars as plain lines ---------- */
  function flat(c, plan, t, a, v, veil) {   // veil = 0..1: no map layer can make the dark (a map of plain pictures): a dark sheet here, js/seasonsky.js cuts the pins free
    var s = PN.fw.span(plan, t), S = plan.S, by = {}, i;
    for (i = s[0]; i < s[1]; i++) {
      var o = i * F, u = t - S[o]; if (u < 0 || u > S[o + 1]) continue;
      if (S[o + 14] > 0 && (u * S[o + 14] + S[o + 15]) % 1 > 0.45) continue;
      var e = u / S[o + 1], k = e < S[o + 13] % 1 ? S[o + 12] : Math.floor(S[o + 13]), al = e < 0.6 || S[o + 15] > 1.5 ? 3 : e < 0.8 ? 2 : 1, key = k + "|" + al;
      var p = PN.fw.at(S, o, u), q = PN.fw.at(S, o, Math.max(0, u - Math.max(0.05, S[o + 7] * 0.7)));
      (by[key] = by[key] || []).push([v.x + q[0] * v.k, v.y - q[1] * v.k, v.x + p[0] * v.k, v.y - p[1] * v.k]);
    }
    if (plan.veil && veil) { c.fillStyle = "rgba(4,6,18," + (DARK * veil * plan.veil).toFixed(3) + ")"; c.fillRect(0, 0, v.w, v.h); }
    c.save(); c.globalCompositeOperation = "lighter"; c.lineCap = "round"; c.lineWidth = 2.2 * v.k;
    Object.keys(by).forEach(function (key) { var x = key.split("|"), m = plan.cols[+x[0]]; c.strokeStyle = "rgba(" + m.map(function (z) { return Math.round(z * 255); }).join(",") + "," + (a * x[1] / 3).toFixed(2) + ")"; c.beginPath(); by[key].forEach(function (l) { c.moveTo(l[0], l[1]); c.lineTo(l[2], l[3]); }); c.stroke(); });
    c.restore(); return true;
  }

  PN.fwgl = { draw: draw, flat: flat, dark: dark, hide: hide, end: end, stats: stats, _dk: function () { return dk; }, on: function () { return !!cv && cv.style.display !== "none"; }, ok: function () { return !dead; }, _kill: function (b) { dead = b !== false; if (dead) drop(); } };
})();
