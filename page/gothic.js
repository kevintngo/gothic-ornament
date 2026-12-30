'use strict'
;(() => {
  const KINDS = [
    { word: 'cathedral', name: 'Cathedral', about: 'A great church, seen from the inside. The light is at the far end.' },
    { word: 'doorway', name: 'Doorway', about: 'Arches inside arches. They lead to a window, a hall, or a flight of stairs.' },
    { word: 'window', name: 'Window', about: 'A tall church window. Thin bars of stone divide it again and again, with colored glass behind them.' },
    { word: 'city', name: 'City', about: 'A town of pointed towers, dark up close and bright far away.' },
    { word: 'stairs', name: 'Stairs', about: 'Stairs that turn around and around inside a tower, seen from right above.' },
    { word: 'vault', name: 'Vault', about: 'A vault is a ceiling built from arches. Here they spread out like fans, seen from right below.' },
    { word: 'folds', name: 'Folds', about: 'A star-shaped ceiling made of folded paper, seen from right below.' },
    { word: 'rose', name: 'Rose', about: 'Rings of petals. Each ring lies deeper than the one around it.' },
    { word: 'labyrinth', name: 'Labyrinth', about: 'One long path to the center, cut deep into the paper. It has no dead ends.' },
  ]
  const FIRST = [[304, 4, 12, 7], [15, 305, 303, 308, 9], [310, 312, 305, 4, 10], [26, 306, 309, 8, 12], [23, 310, 18, 303], [303, 305, 12, 306], [315, 304, 9, 301, 347, 27], [4, 8, 24, 11], [309, 22, 9, 303, 2, 8]].flatMap((seeds, kind) => seeds.map(seed => [kind, seed]))
  const MOST = 99999
  const LONG = 3600
  const LEAVE = 380
  const SWAY = 9000
  const TICKS = 256
  const SLOWEST = 0.10

  const $ = id => document.getElementById(id)
  const touch = matchMedia('(pointer: coarse)').matches
  const clamp = (x, a, b) => Math.min(Math.max(x, a), b)
  const place = $('place')
  const pad = $('pad')
  const closer = $('closer')
  const number = $('number')
  const guide = $('guide')

  function thread() {
    let ready
    const open = async text => {
      const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0))
      const e = (await WebAssembly.instantiate(bytes, {})).instance.exports
      e.__wasm_call_ctors?.()
      return e
    }
    const paper = e => {
      const n = 1024
      const at = e.blood_alloc(n * n * 2, 16) >>> 0
      e.paper_square(at, n * n * 2, n)
      const out = new Uint8Array(e.memory.buffer, at, n * n * 2).slice()
      e.blood_free(at, n * n * 2)
      postMessage({ paper: out, size: n }, [out.buffer])
    }
    const draw = (e, { id, kind, seed, dots }) => {
      const begun = performance.now()
      const piece = e.piece_draw(kind, seed, dots)
      if (!piece) throw new Error('no such piece')
      const facts = e.blood_alloc(32, 16) >>> 0
      e.piece_facts(piece, facts, 8)
      const [corners, ww, wh, side, lo, hi, main] = new Uint32Array(e.memory.buffer, facts, 7)
      e.blood_free(facts, 32)
      const words = e.blood_alloc(80, 16) >>> 0
      e.piece_words(piece, words, 80)
      const letters = new Uint8Array(e.memory.buffer, words, 80)
      const colors = new TextDecoder().decode(letters.slice(1, 1 + letters[0]))
      e.blood_free(words, 80)
      const sizes = [corners * 16, 257 * 4, ww * wh * 3, side * side]
      const at = sizes.map(n => e.blood_alloc(n, 16) >>> 0)
      e.piece_take(piece, at[0], sizes[0], at[1], 257, at[2], sizes[2], at[3], sizes[3])
      e.piece_drop(piece)
      const parts = sizes.map((n, i) => { const out = new Uint8Array(e.memory.buffer, at[i], n).slice(); e.blood_free(at[i], n); return out })
      postMessage({
        id, kind, seed, dots: side, corners, ww, wh, reach: [lo / 1e6 - 1, hi / 1e6 - 1], main, colors,
        ribbons: parts[0], marks: new Uint32Array(parts[1].buffer), wash: parts[2], near: parts[3], took: performance.now() - begun,
      }, parts.map(p => p.buffer))
    }
    onmessage = ({ data }) => {
      if (data.pen) { ready = open(data.pen); ready.then(paper, () => postMessage({ broken: true })); return }
      ready.then(e => draw(e, data)).catch(why => postMessage({ id: data.id, kind: data.kind, seed: data.seed, failed: String(why) }))
    }
  }

  let worker, running, orders = 0
  function hire() {
    worker = new Worker(URL.createObjectURL(new Blob([`(${thread})()`], { type: 'text/javascript' })))
    worker.onmessage = ({ data }) => {
      if (data.paper) { screen.paper(data.paper, data.size); return }
      if (data.broken) { stuck('This browser cannot show the drawings. Please try a newer one.'); return }
      const done = running
      if (!done || done.id !== data.id) return
      running = null
      if (data.failed) rehire()
      done.settle(data)
    }
    worker.postMessage({ pen: PEN })
    if (running) send(running)
  }
  const send = ({ id, kind, seed, dots }) => worker.postMessage({ id, kind, seed, dots })
  function rehire() { worker.terminate(); hire() }
  function order(kind, seed, dots) {
    if (running && running.kind === kind && running.seed === seed && running.dots === dots) return running.promise
    if (running) { running.settle({ failed: 'dropped' }); running = null; if (worker) rehire() }
    const id = ++orders
    let settle
    const promise = new Promise(done => { settle = done })
    running = { id, kind, seed, dots, promise, settle }
    if (worker) send(running)
    return promise
  }

  const PEN_V = `#version 300 es
precision highp float;
layout(location=0) in vec2 aAt;
layout(location=1) in vec2 aNormal;
layout(location=2) in float aHalf;
layout(location=3) in float aFlag;
layout(location=4) in float aWhen;
layout(location=5) in vec4 aInk;
uniform float uSide;
uniform vec3 uPart;
out vec2 vOff;
out float vHalf;
out float vWhen;
flat out vec4 vInk;
vec3 light(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
void main() {
  vec2 at = (aAt * 1.1 - 0.05) * uSide;
  float side = aFlag > 128.0 ? -1.0 : 1.0;
  float end = mod(aFlag, 128.0) - 1.0;
  vHalf = aHalf * uSide / 28000.0;
  float far = vHalf + 1.0;
  vec2 n = aNormal * 2.0 * (127.0 / 128.0);
  at += n * side * far;
  vec2 ahead = vec2(n.y, -n.x);
  if (end > 0.5) at += ahead * far * (end > 1.5 ? 1.0 : -1.0);
  vOff = vec2(side * far, end > 0.5 ? far : 0.0);
  vWhen = aWhen;
  vInk = vec4(light(aInk.rgb), aInk.a);
  vec2 q = (at / uSide - uPart.xy) * uPart.z;
  gl_Position = vec4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0);
}`
  const PEN_F = `#version 300 es
precision highp float;
in vec2 vOff;
in float vHalf;
in float vWhen;
flat in vec4 vInk;
uniform vec2 uSpan;
out vec4 color;
void main() {
  if (vWhen < uSpan.x || vWhen >= uSpan.y) discard;
  float c = min(vHalf + 0.5 - length(vOff), min(vHalf * 2.0, 1.0)) * vInk.a;
  if (c <= 0.0) discard;
  color = vec4(vInk.rgb * c, c);
}`
  const SHEET_V = `#version 300 es
void main() { gl_Position = vec4(float(gl_VertexID % 2) * 4.0 - 1.0, float(gl_VertexID / 2) * 4.0 - 1.0, 0.0, 1.0); }`
  const SHEET_F = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uInk, uWash, uNear, uPaper;
uniform float uHigh;
uniform vec3 uSheet;
uniform vec2 uTilt;
uniform vec2 uReach;
uniform float uTime;
uniform float uGone;
uniform vec3 uPart;
uniform vec4 uRim;
uniform float uAny;
out vec4 color;

uint mixed(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ (x >> 16); }
float dice(ivec2 p) { return float(mixed(uint(p.x) * 1973u + mixed(uint(p.y) * 9277u + 26699u)) & 0xffffu) / 65535.0; }
float cloud(vec2 p) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dice(i), dice(i + ivec2(1, 0)), f.x), mix(dice(i + ivec2(0, 1)), dice(i + ivec2(1, 1)), f.x), f.y) * 2.0 - 1.0;
}
vec3 shown(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

vec3 paint(vec2 u) {
  vec2 n = vec2(textureSize(uWash, 0));
  if (uPart.z < 1.2) return textureLod(uWash, u + 0.5 / n, 0.0).rgb;
  vec2 q = u * n - 0.5;
  vec2 i = floor(q), f = q - i, g = 1.0 - f;
  vec2 a = g * g * g / 6.0, d = f * f * f / 6.0;
  vec2 b = 2.0 / 3.0 - 0.5 * f * f * (2.0 - f), c = 2.0 / 3.0 - 0.5 * g * g * (2.0 - g);
  vec2 s = a + b, t = c + d;
  vec2 lo = (i - 0.5 + b / s) / n, hi = (i + 1.5 + d / t) / n;
  return s.y * (s.x * textureLod(uWash, vec2(lo.x, lo.y), 0.0).rgb + t.x * textureLod(uWash, vec2(hi.x, lo.y), 0.0).rgb)
       + t.y * (s.x * textureLod(uWash, vec2(lo.x, hi.y), 0.0).rgb + t.x * textureLod(uWash, vec2(hi.x, hi.y), 0.0).rgb);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uHigh - gl_FragCoord.y);
  vec2 tooth = texture(uPaper, p / 1024.0).rg;
  float rough = (tooth.y - 0.5) * 2.5;
  vec3 c = vec3(0.868, 0.792, 0.655) * (tooth.x * 0.4 + 0.8);
  vec2 q = (p - uSheet.xy) / uSheet.z;
  if (uAny > 0.5 && q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0) {
    vec4 rim = vec4(q, 1.0 - q) / max(uRim, vec4(0.0001));
    float edge = min(min(rim.x, rim.y), min(rim.z, rim.w)) + cloud(q * 46.0) * 0.30;
    float there = smoothstep(0.25, 0.85, edge);
    vec2 here = uPart.xy + q / uPart.z;
    vec2 u = here;
    float wall = 0.0;
    if (dot(uTilt, uTilt) > 1e-9) {
      float s = uReach.y;
      float hop = (uReach.y - uReach.x) / 28.0;
      float had = 0.0;
      for (int i = 0; i < 30; i++) {
        u = here - uTilt * s;
        had = mix(uReach.x, uReach.y, textureLod(uNear, u, 0.0).r);
        if (had >= s) break;
        s -= hop;
      }
      float a = s, b = s + hop;
      for (int i = 0; i < 4; i++) {
        float m = (a + b) * 0.5;
        float h = mix(uReach.x, uReach.y, textureLod(uNear, here - uTilt * m, 0.0).r);
        if (h >= m) a = m; else b = m;
      }
      u = here - uTilt * a;
      had = mix(uReach.x, uReach.y, textureLod(uNear, u, 0.0).r);
      wall = smoothstep(0.02, 0.06, had - a);
    }
    float near = textureLod(uNear, u, 0.0).r;
    float late = 0.34 + 0.40 * near + 0.055 * cloud(here * 6.0) + 0.030 * cloud(here * 19.0);
    float wet = uTime - late;
    float spread = smoothstep(0.0, 0.11, wet);
    spread *= 1.0 + 0.45 * smoothstep(0.0, 0.05, wet) * (1.0 - smoothstep(0.05, 0.16, wet));
    vec3 w = paint(u);
    float off = smoothstep(-0.35, 0.35, uGone * 1.9 - 0.45 - cloud(q * 5.0) * 0.35);
    float stay = there * (1.0 - off);
    c *= pow(max(w * w, vec3(0.0004)), vec3((1.0 - rough * 0.32) * spread * stay * (1.0 + 0.35 * wall)));
    vec2 onto = (u - uPart.xy) * uPart.z;
    vec4 ink = textureLod(uInk, vec2(onto.x, 1.0 - onto.y), 0.0) * stay;
    c = c * (1.0 - ink.a) + ink.rgb;
  }
  color = vec4(shown(c), 1.0);
}`

  const screen = (() => {
    const canvas = $('sheet')
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
    if (!gl) return null
    let pen, sheet, paperMap, layer, piece, grain
    const build = (v, f, names) => {
      const p = gl.createProgram()
      for (const [type, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
        const s = gl.createShader(type)
        gl.shaderSource(s, text)
        gl.compileShader(s)
        gl.attachShader(p, s)
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s))
      }
      gl.linkProgram(p)
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p))
      const at = {}
      for (const n of names) at[n] = gl.getUniformLocation(p, n)
      return { p, at }
    }
    const map = (smooth, wrap) => {
      const t = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR : gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE)
      return t
    }
    const start = () => {
      pen = build(PEN_V, PEN_F, ['uSide', 'uSpan', 'uPart'])
      sheet = build(SHEET_V, SHEET_F, ['uInk', 'uWash', 'uNear', 'uPaper', 'uHigh', 'uSheet', 'uTilt', 'uReach', 'uTime', 'uGone', 'uPart', 'uRim', 'uAny'])
      gl.useProgram(sheet.p)
      ;['uInk', 'uWash', 'uNear', 'uPaper'].forEach((n, i) => gl.uniform1i(sheet.at[n], i))
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.disable(gl.DITHER)
      layer = null
      piece = null
      paperMap = map(true, gl.MIRRORED_REPEAT)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 1, 1, 0, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array([128, 128]))
      if (grain) lay()
    }
    const lay = () => {
      gl.bindTexture(gl.TEXTURE_2D, paperMap)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, grain.size, grain.size, 0, gl.RG, gl.UNSIGNED_BYTE, grain.bytes)
    }
    const layer_of = side => {
      const t = map(true)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, side, side)
      const f = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, f)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      return { t, f, side }
    }
    const forget_layer = l => { if (l) { gl.deleteTexture(l.t); gl.deleteFramebuffer(l.f) } }
    const load = d => {
      const v = gl.createVertexArray()
      gl.bindVertexArray(v)
      const b = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.bufferData(gl.ARRAY_BUFFER, d.ribbons, gl.STATIC_DRAW)
      const parts = [[2, gl.UNSIGNED_SHORT, true, 0], [2, gl.BYTE, true, 4], [1, gl.UNSIGNED_BYTE, false, 6], [1, gl.UNSIGNED_BYTE, false, 7], [1, gl.UNSIGNED_SHORT, true, 8], [4, gl.UNSIGNED_BYTE, true, 12]]
      parts.forEach(([n, type, norm, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, norm, 16, at) })
      gl.bindVertexArray(null)
      const wash = map(true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, d.ww, d.wh, 0, gl.RGB, gl.UNSIGNED_BYTE, d.wash)
      const near = map(true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, d.dots, d.dots, 0, gl.RED, gl.UNSIGNED_BYTE, d.near)
      return { d, v, b, wash, near }
    }
    const forget = q => { if (q) { gl.deleteVertexArray(q.v); gl.deleteBuffer(q.b); gl.deleteTexture(q.wash); gl.deleteTexture(q.near) } }
    const ink = (q, l, from, to, part) => {
      const m = q.d.marks
      const a = m[clamp(Math.floor((from - SLOWEST) * TICKS), 0, TICKS)]
      const b = m[clamp(Math.floor(to * TICKS) + 1, 0, TICKS)]
      if (b <= a) return
      gl.bindFramebuffer(gl.FRAMEBUFFER, l.f)
      gl.viewport(0, 0, l.side, l.side)
      gl.useProgram(pen.p)
      gl.uniform1f(pen.at.uSide, l.side * part[2])
      gl.uniform3f(pen.at.uPart, ...part)
      gl.uniform2f(pen.at.uSpan, from, to)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.bindVertexArray(q.v)
      gl.drawArrays(gl.TRIANGLE_STRIP, a, b - a)
      gl.bindVertexArray(null)
      gl.disable(gl.BLEND)
    }
    const compose = (q, l, to, w, h, s) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to)
      gl.viewport(0, 0, w, h)
      gl.useProgram(sheet.p)
      const u = sheet.at
      const maps = [l && l.t, q && q.wash, q && q.near, paperMap]
      maps.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t || paperMap) })
      gl.activeTexture(gl.TEXTURE0)
      gl.uniform1f(u.uHigh, h)
      gl.uniform3f(u.uSheet, s.x, s.y, s.side)
      gl.uniform2f(u.uTilt, s.tilt[0], s.tilt[1])
      gl.uniform2f(u.uReach, q ? q.d.reach[0] : 0, q ? q.d.reach[1] : 1)
      gl.uniform1f(u.uTime, s.time)
      gl.uniform1f(u.uGone, s.gone)
      gl.uniform3f(u.uPart, ...s.part)
      gl.uniform4f(u.uRim, ...s.rim)
      gl.uniform1f(u.uAny, q ? 1 : 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    start()
    const me = {
      canvas,
      lost: false,
      paper(bytes, size) { grain = { bytes, size }; lay(); wake() },
      get has() { return !!piece },
      get piece() { return piece && piece.d },
      show(d) { forget(piece); piece = d ? load(d) : null; me.wipe() },
      fit(w, h, side) {
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
        if (!layer || layer.side !== side) { forget_layer(layer); layer = layer_of(side); return true }
        return false
      },
      ink(from, to) { if (piece && layer) ink(piece, layer, from, to, view.part) },
      wipe() { if (layer) { gl.bindFramebuffer(gl.FRAMEBUFFER, layer.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT) } },
      frame(s) { compose(piece, layer, null, canvas.width, canvas.height, s) },
      picture(d, side) {
        const q = load(d)
        const l = layer_of(side)
        ink(q, l, -1, 2, [0, 0, 1])
        const t = map(true)
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, side, side)
        const f = gl.createFramebuffer()
        gl.bindFramebuffer(gl.FRAMEBUFFER, f)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
        compose(q, l, f, side, side, { x: 0, y: 0, side, tilt: [0, 0], time: 3, gone: 0, part: [0, 0, 1], rim: [0, 0, 0, 0] })
        const px = new Uint8Array(side * side * 4)
        gl.readPixels(0, 0, side, side, gl.RGBA, gl.UNSIGNED_BYTE, px)
        gl.deleteTexture(t)
        gl.deleteFramebuffer(f)
        forget_layer(l)
        forget(q)
        const out = document.createElement('canvas')
        out.width = out.height = side
        const g = out.getContext('2d')
        const image = g.createImageData(side, side)
        for (let y = 0; y < side; y++) image.data.set(px.subarray((side - 1 - y) * side * 4, (side - y) * side * 4), y * side * 4)
        g.putImageData(image, 0, 0)
        return out
      },
      get most() { return Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096) },
    }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); me.lost = true })
    canvas.addEventListener('webglcontextrestored', () => { me.lost = false; const d = piece && piece.d; start(); if (d) piece = load(d); fit(true) })
    return me
  })()

  const view = { x: 0, y: 0, side: 100, dpr: 1, rim: [0.03, 0.03, 0.03, 0.03], tilt: [0, 0], time: 0, gone: 0, part: [0, 0, 1] }
  const now = { kind: -1, seed: 0, phase: 'blank', since: 0, drawn: 0 }
  const kept = new Map()
  const past = []
  let choice = -1
  let wanted
  let ahead
  let sharp = 1200
  let slow = false

  const key = (kind, seed) => `${kind}-${seed}`
  const roll = () => 1 + Math.floor(Math.random() * MOST)
  const next_of = () => ({ kind: choice < 0 ? Math.floor(Math.random() * KINDS.length) : choice, seed: roll() })

  function keep(d) {
    kept.delete(key(d.kind, d.seed))
    kept.set(key(d.kind, d.seed), d)
    while (kept.size > (touch ? 4 : 8)) kept.delete(kept.keys().next().value)
  }
  async function fetch_piece(kind, seed) {
    const had = kept.get(key(kind, seed))
    if (had && had.dots >= sharp * 0.8) return had
    const d = await order(kind, seed, sharp)
    if (d.failed) return null
    if (d.took > 3200 && sharp > 900) { slow = true; sharp = 900 }
    keep(d)
    return d
  }

  async function draw(kind, seed, back) {
    if (now.kind >= 0 && !back) { past.push([now.kind, now.seed]); if (past.length > 200) past.shift() }
    now.kind = kind
    now.seed = seed
    const mine = wanted = { kind, seed, d: null }
    label()
    say('')
    place.setAttribute('aria-busy', 'true')
    if (now.phase !== 'blank' && now.phase !== 'leaving') { now.phase = 'leaving'; now.since = 0 }
    wake()
    setTimeout(() => { if (wanted === mine && !mine.d) say(worker ? 'Thinking it up…' : 'Loading…') }, 1200)
    const d = await fetch_piece(kind, seed)
    if (wanted !== mine) return
    if (!d) { place.setAttribute('aria-busy', 'false'); say('That one did not work. Please try another.', true); return }
    mine.d = d
    wake()
  }
  function another() {
    const go = ahead && (choice < 0 || ahead.kind === choice) ? ahead : next_of()
    ahead = null
    draw(go.kind, go.seed)
  }
  function back() { const q = past.pop(); if (q) draw(q[0], q[1], true) }
  function think_ahead() {
    if (ahead || running || document.hidden) return
    const go = next_of()
    ahead = go
    order(go.kind, go.seed, sharp).then(d => { if (!d.failed) keep(d); else if (ahead === go) ahead = null })
  }

  function begin(d) {
    const first = !document.body.classList.contains('begun')
    screen.show(d)
    paint_desk(d.main)
    now.phase = 'drawing'
    now.since = 0
    now.drawn = -1
    view.gone = 0
    view.time = 0
    wanted = null
    step_back()
    aimed.forEach((v, i) => { view.part[i] = v })
    document.body.classList.add('begun')
    const k = KINDS[d.kind]
    place.setAttribute('aria-label', `${k.name} number ${d.seed}. ${k.about} Its colors are ${d.colors}.`)
    say('')
    if (!first) tell(`${k.name} ${d.seed}, in ${d.colors}.`)
    if (still) finish()
    think_ahead()
  }
  function finish() {
    screen.wipe()
    screen.ink(-1, 2)
    now.phase = 'done'
    view.time = 3
    look.until = 0
    place.setAttribute('aria-busy', 'false')
    if (!hinted) { hinted = true; say(touch ? 'Tap it to look closer' : 'Click it to look closer') }
  }

  const REACH = touch ? 0.034 : 0.026
  const CLOSE = 2.7
  const NEAREST = 4.5
  const look = { x: 0, y: 0, held: false, asked: false, until: 0 }
  const aimed = [0, 0, 1]
  const close = () => aimed[2] > 1.01

  function aim(e) {
    if (still) return
    const r = place.getBoundingClientRect()
    look.x = clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2), -1.2, 1.2)
    look.y = clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 2), -1.2, 1.2)
    look.held = true
    look.asked = false
    wake()
  }
  function go_to(x, y, z) {
    aimed[2] = clamp(z, 1, NEAREST)
    aimed[0] = clamp(x, 0, 1 - 1 / aimed[2])
    aimed[1] = clamp(y, 0, 1 - 1 / aimed[2])
    place.classList.toggle('close', close())
    const near = close() || !pad.hidden
    const name = near ? 'Step back' : 'Look closer'
    closer.classList.toggle('near', near)
    closer.setAttribute('aria-label', name)
    closer.title = name
    wake()
  }
  function spot(x, y) {
    const c = screen.canvas.getBoundingClientRect()
    return [clamp(((x - c.left) * view.dpr - view.x) / view.side, 0, 1), clamp(((y - c.top) * view.dpr - view.y) / view.side, 0, 1)]
  }
  function zoom_at(x, y, z) {
    const [a, b] = spot(x, y)
    const w = clamp(z, 1, NEAREST)
    go_to(aimed[0] + a / aimed[2] - a / w, aimed[1] + b / aimed[2] - b / w, w)
  }
  function zoom_by(by) {
    const z = clamp(aimed[2] * by, 1, NEAREST)
    const half = 0.5 / aimed[2] - 0.5 / z
    go_to(aimed[0] + half, aimed[1] + half, z)
  }
  function move(x, y) {
    if (close()) { go_to(aimed[0] + x * 0.3 / aimed[2], aimed[1] + y * 0.3 / aimed[2], aimed[2]); return }
    look.x = clamp(look.x + x * 0.5, -1, 1)
    look.y = clamp(look.y + y * 0.5, -1, 1)
    look.held = look.asked = true
    wake()
  }
  function step_back() {
    const inside = pad.contains(document.activeElement)
    pad.hidden = true
    if (inside) closer.focus()
    if (look.asked) Object.assign(look, { x: 0, y: 0, held: false, asked: false })
    go_to(0, 0, 1)
  }
  function step_closer() {
    if (!screen.has) return
    pad.hidden = false
    look.until = 0
    go_to(0.5 - 0.5 / CLOSE, 0.5 - 0.5 / CLOSE, CLOSE)
    say('')
    tell('Up close. The arrow keys move the drawing. Plus and minus zoom. Escape steps back.')
  }

  let asleep = true
  let hinted = false
  let last = 0
  function wake() { if (asleep) { asleep = false; last = 0; requestAnimationFrame(frame) } }
  function frame(t) {
    const step = last ? Math.min(t - last, 50) : 16
    last = t
    if (screen.lost) { asleep = true; return }
    let busy = false
    if (now.phase === 'leaving') {
      now.since += step
      view.gone = clamp(now.since / LEAVE, 0, 1)
      if (view.gone >= 1 || still) { screen.show(null); now.phase = 'blank' } else busy = true
    }
    if (now.phase === 'blank' && wanted && wanted.d) { begin(wanted.d); busy = true } else if (now.phase === 'drawing') {
      now.since += step
      const to = now.since / LONG
      if (to >= 1.02) { finish(); look.until = t + SWAY } else { screen.ink(now.drawn, to); now.drawn = to; view.time = to }
      busy = true
    }
    let gx = 0, gy = 0
    if (look.held && (look.asked || !still)) { gx = look.x; gy = look.y } else if (!still && now.phase === 'done' && t < look.until) {
      const a = Math.min((look.until - t) / 2500, 1) * Math.min((SWAY - look.until + t) / 1200, 1) * 0.55
      gx = Math.sin(t / 1150) * a
      gy = Math.sin(t / 1600 + 1) * a * 0.6
      busy = true
    }
    const p = view.part
    if (p[0] !== aimed[0] || p[1] !== aimed[1] || p[2] !== aimed[2]) {
      const e = still ? 1 : 1 - Math.exp(-step / 75)
      const z = p[2] * (aimed[2] / p[2]) ** e
      const f = Math.abs(1 / aimed[2] - 1 / p[2]) > 1e-6 ? (1 / z - 1 / p[2]) / (1 / aimed[2] - 1 / p[2]) : e
      p[0] += (aimed[0] - p[0]) * f
      p[1] += (aimed[1] - p[1]) * f
      p[2] = z
      if (Math.abs(p[2] / aimed[2] - 1) < 0.0008 && Math.hypot(p[0] - aimed[0], p[1] - aimed[1]) < 0.0002) aimed.forEach((v, i) => { p[i] = v })
      screen.wipe()
      if (now.phase !== 'blank') screen.ink(-1, now.phase === 'drawing' ? now.drawn : 2)
      busy = true
    }
    const k = still ? 1 : 1 - Math.exp(-step / 130)
    const dx = -gx * REACH - view.tilt[0]
    const dy = -gy * REACH - view.tilt[1]
    view.tilt[0] += dx * k
    view.tilt[1] += dy * k
    if (Math.abs(dx) + Math.abs(dy) > 0.00004) busy = true
    else if (gx === 0 && gy === 0) view.tilt[0] = view.tilt[1] = 0
    screen.frame(view)
    if (busy) requestAnimationFrame(frame)
    else asleep = true
  }

  const scrolls = () => document.documentElement.scrollHeight > innerHeight + 1
  let later
  function fit(anew) {
    const c = screen.canvas.getBoundingClientRect()
    const r = place.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 3, 8000 / Math.max(c.width, c.height))
    const side = Math.min(r.width, r.height)
    const x = r.left - c.left + (r.width - side) / 2
    const y = r.top - c.top + (r.height - side) / 2
    const px = Math.max(Math.round(side * dpr), 64)
    const ink = Math.min(px, 2200)
    view.x = Math.round(x * dpr)
    view.y = Math.round(y * dpr)
    view.side = px
    view.dpr = dpr
    view.rim = [x, y, c.width - x - side, c.height - y - side].map(gap => gap < 2 ? 0 : 0.035)
    const root = document.documentElement.style
    root.setProperty('--pad-x', `${x + side / 2}px`)
    root.setProperty('--pad-y', `${y + side}px`)
    root.setProperty('--square', `inset(${y}px ${c.width - x - side}px ${c.height - y - side}px ${x}px)`)
    document.body.classList.toggle('scrolls', scrolls())
    if (!slow) sharp = clamp(ink, 720, 1240)
    const fresh = screen.fit(Math.round(c.width * dpr), Math.round(c.height * dpr), ink)
    if ((fresh || anew) && screen.has && now.phase !== 'blank') screen.ink(-1, now.phase === 'drawing' ? now.drawn : 2)
    wake()
    clearTimeout(later)
    later = setTimeout(sharpen, 700)
  }
  async function sharpen() {
    const d = screen.piece
    if (!d || now.phase !== 'done' || running || d.dots >= sharp * 0.72) return
    const fine = await order(d.kind, d.seed, sharp)
    if (fine.failed || screen.piece !== d || now.phase !== 'done') return
    keep(fine)
    screen.show(fine)
    screen.ink(-1, 2)
    wake()
  }

  function say(text, alone) {
    $('news').textContent = text
    $('caption').classList.toggle('alone', !!alone)
    number.removeAttribute('aria-invalid')
    number.removeAttribute('aria-describedby')
  }
  const tell = text => { $('spoken').textContent = text }
  function stuck(text) {
    place.setAttribute('aria-busy', 'false')
    document.body.classList.add('begun')
    for (const b of document.querySelectorAll('#desk button, #desk input, #still')) b.disabled = true
    say(text, true)
  }
  const dim = (b, off) => { if (off) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled') }

  function label() {
    const k = KINDS[now.kind]
    $('name').textContent = `${k.name} ${now.seed}`
    number.value = now.seed
    dim($('back'), !past.length)
    const word = `#${k.word}-${now.seed}`
    if (location.hash !== word) history.replaceState(null, '', word)
    document.title = `${k.name} ${now.seed} · Gothic Ornament`
  }
  const brightness = c => c.map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
  const CREAM = brightness([246 / 255, 239 / 255, 224 / 255])
  function paint_desk(main) {
    let c = [main >> 16 & 255, main >> 8 & 255, main & 255].map(v => v / 255)
    while ((CREAM + 0.05) / (brightness(c) + 0.05) < 7.5) c = c.map(v => v * 0.94)
    document.documentElement.style.setProperty('--main', `rgb(${c.map(v => Math.round(v * 255)).join(' ')})`)
  }
  function prefer(kind) {
    choice = kind
    for (const b of $('kinds').querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.kind === kind))
  }
  function choose(kind) {
    prefer(kind)
    if (ahead && kind >= 0 && ahead.kind !== kind) ahead = null
    another()
  }
  function ask(e) {
    e.preventDefault()
    const text = number.value.replace(/[\s,]/g, '')
    const n = /^\d{1,9}$/.test(text) ? +text : 0
    if (n < 1) {
      say('Type a whole number from 1 to 999,999,999.', true)
      number.setAttribute('aria-invalid', 'true')
      number.setAttribute('aria-describedby', 'news')
      number.focus()
      number.select()
      return
    }
    if (touch) number.blur()
    if (n !== now.seed) draw(now.kind, n)
    else label()
  }

  let saving = false
  let ready
  async function save() {
    const d0 = screen.piece
    if (!d0 || saving) return
    if (ready && ready.d === d0) { give(ready.file); return }
    saving = true
    dim($('save'), true)
    say('Saving the picture…')
    await new Promise(go => setTimeout(go, 30))
    const fine = await order(d0.kind, d0.seed, touch ? 1500 : 2200)
    if (!fine.failed && !running) rehire()
    const d = fine.failed ? d0 : { ...fine, ribbons: d0.ribbons, marks: d0.marks }
    const side = Math.min(touch ? 2048 : 3000, screen.most)
    const picture = screen.picture(d, side)
    const blob = await new Promise(done => picture.toBlob(done, 'image/jpeg', 0.95))
    ready = { d: d0, file: new File([blob], `gothic-ornament-${KINDS[d0.kind].word}-${d0.seed}.jpg`, { type: 'image/jpeg' }) }
    saving = false
    dim($('save'), false)
    wake()
    think_ahead()
    give(ready.file)
  }
  async function give(file) {
    if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); say('') } catch (why) { say(why.name === 'AbortError' ? '' : 'It is ready. Tap Save again.') }
      return
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 20000)
    say('Picture saved')
  }
  async function link() {
    if (touch && navigator.share) {
      try { await navigator.share({ title: document.title, url: location.href }); say('') } catch (why) { if (why.name !== 'AbortError') say('Copy this page’s address to share it') }
      return
    }
    try { await navigator.clipboard.writeText(location.href); say('Link copied') } catch { say('Copy this page’s address to share it') }
  }

  const asked_still = matchMedia('(prefers-reduced-motion: reduce)')
  const MOTION = 'gothic-ornament-motion'
  const kept_motion = () => { try { return localStorage.getItem(MOTION) } catch { return null } }
  let still = kept_motion() ? kept_motion() === 'off' : asked_still.matches
  function set_motion() {
    document.body.classList.toggle('still', still)
    document.body.classList.toggle('moves', !still)
    $('still').textContent = still ? 'Allow motion' : 'Stop motion'
    if (still && now.phase === 'drawing') finish()
    if (still && !look.asked) look.held = false
    wake()
  }
  function switch_motion() {
    still = !still
    try { localStorage.setItem(MOTION, still ? 'off' : 'on') } catch { return set_motion() }
    set_motion()
  }

  function from_address() {
    const m = /^#([a-z]+)-(\d{1,9})$/.exec(location.hash)
    const kind = m ? KINDS.findIndex(k => k.word === m[1]) : -1
    return kind >= 0 && +m[2] > 0 ? [kind, +m[2]] : null
  }

  const WAYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  const ZOOMS = { '+': 1.43, '=': 1.43, '-': 0.7, _: 0.7 }
  function press(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || guide.open || e.target.tagName === 'INPUT') return
    const moving = !pad.hidden && (pad.contains(e.target) || e.target === closer)
    if (e.key === 'Escape' && (close() || !pad.hidden)) step_back()
    else if (moving && WAYS[e.key]) move(...WAYS[e.key])
    else if (moving && ZOOMS[e.key]) zoom_by(ZOOMS[e.key])
    else if (e.key === 'ArrowRight' && !e.repeat) another()
    else if (e.key === 'ArrowLeft' && !e.repeat) back()
    else return
    e.preventDefault()
  }

  function listen_to_hands() {
    const held = new Map()
    let began, moved
    const middle = () => { const p = [...held.values()]; return { x: (p[0].x + p[p.length - 1].x) / 2, y: (p[0].y + p[p.length - 1].y) / 2, far: Math.hypot(p[0].x - p[p.length - 1].x, p[0].y - p[p.length - 1].y) } }
    place.addEventListener('pointerdown', e => {
      if (e.button > 0) return
      held.set(e.pointerId, { x: e.clientX, y: e.clientY })
      place.setPointerCapture(e.pointerId)
      if (held.size === 1) { began = e.timeStamp; moved = 0 } else { moved = 99; look.held = false }
    })
    place.addEventListener('pointermove', e => {
      const was = held.get(e.pointerId)
      if (!was) { if (e.pointerType === 'mouse') aim(e); return }
      const a = middle()
      moved += Math.hypot(e.clientX - was.x, e.clientY - was.y)
      held.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (moved < 9) return
      const b = middle()
      if (held.size > 1 || close()) {
        const step = view.dpr / view.side / aimed[2]
        go_to(aimed[0] - (b.x - a.x) * step, aimed[1] - (b.y - a.y) * step, aimed[2])
        if (held.size > 1 && a.far > 8) zoom_at(b.x, b.y, aimed[2] * b.far / a.far)
        for (let i = 0; i < 3; i++) view.part[i] += (aimed[i] - view.part[i]) * 0.6
      } else aim(e)
    })
    const up = e => {
      if (!held.delete(e.pointerId)) return
      if (e.pointerType !== 'mouse') { look.held = false; look.until = 0; wake() }
      if (held.size === 0 && e.type === 'pointerup' && moved < 9 && e.timeStamp - began < 450) {
        if (close()) step_back()
        else zoom_at(e.clientX, e.clientY, CLOSE)
      } else if (held.size === 0 && aimed[2] < 1.06) go_to(0, 0, 1)
    }
    place.addEventListener('pointerup', up)
    place.addEventListener('pointercancel', up)
    place.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !held.size && !look.asked) { look.held = false; wake() } })
    place.addEventListener('wheel', e => {
      if (!e.ctrlKey && !close() && scrolls()) return
      e.preventDefault()
      zoom_at(e.clientX, e.clientY, aimed[2] * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.012 : 0.0022)))
    }, { passive: false })
  }

  function lay_out() {
    const names = [[-1, 'Any'], ...KINDS.map((k, i) => [i, k.name])]
    for (const [i, name] of names) {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = name
      b.dataset.kind = i
      b.setAttribute('aria-pressed', String(i === choice))
      b.onclick = () => choose(i)
      $('kinds').append(b)
      if (i === 1 || i === 3 || i === 5) $('kinds').append(Object.assign(document.createElement('i'), { className: i === 3 ? 'two' : 'three' }))
    }
    for (const k of KINDS) {
      const row = document.createElement('div')
      row.append(Object.assign(document.createElement('dt'), { textContent: k.name }), Object.assign(document.createElement('dd'), { textContent: k.about }))
      $('kinds-told').append(row)
    }
    $('help').onclick = () => { guide.showModal(); $('guide-text').scrollTop = 0 }
    $('shut').onclick = () => guide.close()
    guide.onclose = () => $('help').focus()
    guide.onclick = e => { if (e.target === guide) guide.close() }
  }
  function fetch_pen() {
    const s = document.createElement('script')
    s.src = 'page/pen.js'
    s.onload = hire
    s.onerror = () => stuck('The drawing engine did not load. Please reload the page.')
    document.head.append(s)
  }

  function open() {
    lay_out()
    if (!screen) { stuck('This browser cannot show the drawings. Please try a newer one.'); return }
    set_motion()
    $('still').onclick = switch_motion
    $('new').onclick = another
    $('back').onclick = back
    $('save').onclick = save
    $('link').onclick = link
    $('ask').onsubmit = ask
    number.onfocus = () => number.select()
    closer.onclick = () => { if (close() || !pad.hidden) step_back(); else step_closer() }
    for (const b of pad.querySelectorAll('button')) b.onclick = () => { if (b.dataset.zoom) zoom_by(+b.dataset.zoom); else move(...b.dataset.move.split(' ').map(Number)) }
    addEventListener('keydown', press)
    addEventListener('hashchange', () => {
      const q = from_address()
      if (!q || (q[0] === now.kind && q[1] === now.seed)) return
      if (choice >= 0 && q[0] !== choice) prefer(-1)
      draw(q[0], q[1])
    })
    asked_still.addEventListener('change', () => { if (!kept_motion()) { still = asked_still.matches; set_motion() } })
    document.addEventListener('visibilitychange', () => { if (!document.hidden && now.phase === 'done') think_ahead() })
    listen_to_hands()
    const watch = new ResizeObserver(() => fit())
    watch.observe(place)
    watch.observe(document.body)
    addEventListener('resize', () => fit())
    fit()
    fetch_pen()
    const q = from_address() || FIRST[Math.floor(Math.random() * FIRST.length)]
    draw(q[0], q[1])
  }
  open()
})()
