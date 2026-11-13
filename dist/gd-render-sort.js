// Global Defensive (b11 graphics PERF): fewer WebGL calls per frame in a match, the same picture.
//
// 1. The draw order of opaque things. three.js's own order (painterSortStable) is group, render order, then MATERIAL id,
//    then distance — and a CS2 map's ~360 materials were made in file order, so neighbours in that order mostly use
//    different programs (cs2-render.js: baked light map / vertex light, with or without normal map, second layer, cut-out,
//    side…). Measured on Dust II, Medium, a live round (gd-plans/b11/graphics/perf.md): 248 program switches a frame, and
//    with each switch the textures every program keeps bound (the light map, the sun mask, the colour table, the live sun
//    shadows, the exposure) bound again — 1361 bindTexture + 1300 activeTexture. Here the order is group, render order,
//    cut-outs last, PROGRAM, material, distance: 42 switches, 827 / 756 binds. Distance was never the order across materials (three.js's
//    material-id step came first), so nothing is drawn further back-to-front than before; the picture is the same (opaque,
//    depth-tested: order only decides which hidden pixels are shaded). Transparent things keep three.js's own back-to-front
//    order. The program is read once a frame per material (frame()), not per comparison.
// 2. The map's six live point lights (gd-exposure.js BAKED_LIGHTS_U: uBPLp vec4[6], uBPLc vec3[6], shared by every map
//    material) were sent again on every material change — three.js keeps no copy of an array uniform's last value — 345
//    uniform4fv + 345 uniform3fv calls a frame for the same twelve numbers. A WebGL program keeps its uniforms' values, so
//    each program needs them once per change of the values: their `needsUpdate` (three.js's own per-uniform switch,
//    WebGLUniforms.upload) answers true only the first time a program meets this frame's values (frame() moves the
//    values' generation on; the program in use is known from the context's useProgram, which three.js's state calls only
//    when the program actually changes).
// Only while a GD match is drawn (graphics.js: set on, set off — other modes keep three.js's own order and uploads).

// Cut-outs (alpha tested: foliage, fences, grates — the fragment shader may discard) after the solid ones: a GPU can only
// drop a hidden pixel before shading it once the solid depth in front of it is known (Apple's hidden-surface removal,
// everyone's early depth test), and a shader that discards turns that off for itself — drawn last, most of a cut-out's
// hidden pixels are rejected by the walls already drawn. The picture is the same (opaque and depth-tested either way).
const cut = m => m.alphaTest > 0 ? 1 : 0;
// The comparison (pure; tests/gd-render-sort.mjs): items as three.js's render list holds them, `pid(material)` the program's id.
export function opaqueOrder(pid) {
  return (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || cut(a.material) - cut(b.material) || pid(a.material) - pid(b.material) || a.material.id - b.material.id || a.z - b.z || a.id - b.id;
}

export function createGdDrawOrder(renderer, arrays = []) {
  const P = renderer.properties; let frameNo = 1, gen = 1, on = false, cur = null, hooked = false;
  // the program of a material, looked up once a frame (a material without one yet sorts first: 0)
  const pid = m => { if (m.__gdPidF === frameNo) return m.__gdPid; const p = P.get(m).currentProgram; m.__gdPidF = frameNo; return m.__gdPid = p ? p.id : 0; };
  const sort = opaqueOrder(pid);
  const stats = { uploads: 0, skipped: 0 };
  function hook() {
    if (hooked) return; hooked = true; const gl = renderer.getContext(), use = gl.useProgram;
    gl.useProgram = function (p) { cur = p; return use.call(this, p); };   // (the context's own; three.js's state calls it only on a change)
    for (const u of arrays) { const key = Symbol('gdArr'); let want = true;
      Object.defineProperty(u, 'needsUpdate', { configurable: true, get() { if (!on || !cur) { stats.uploads++; return want; } if (cur[key] === gen) { stats.skipped++; return false; } cur[key] = gen; stats.uploads++; return true; }, set(v) { want = v !== false; } }); }
  }
  return {
    get on() { return on; },
    stats,
    // on (a GD match is drawn) / off: the order and the array uploads as three.js does them
    set(v) { v = !!v; if (v === on) return; on = v; if (v) hook(); renderer.setOpaqueSort(v ? sort : null); gen++; },
    // each frame, before its render: materials' programs read afresh; the arrays' values may have changed
    frame() { frameNo++; gen++; },
    // (tests) the current program id as the sort sees it
    pid,
  };
}
