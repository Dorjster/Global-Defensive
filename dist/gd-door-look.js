// 1.9.4 doors' looks on a CS2 map's own look (cs2-render.js prepare calls these once a look is built; arena-scene.js
// switches the stage each frame it changes). Nothing here runs per frame.
//
// TINT — the owner: "cache blue door looks white". CS2 draws a door's model × its entity's rendercolor (Cache's door
// 101 161 191: blue paint; Nuke's 223 149 32 / 255 153 0: orange; Inferno's wooden door 161 74 74; Overpass's metal door
// 117 134 93). Source 2 Viewer writes a placed prop's tint as its glTF base colour (sRGB → linear) — the map's fixed
// props have theirs — but the doors and breakables, exported apart as entities (export_ents.py), came without: Inferno's,
// Overpass's and Cache's doors drew untinted (Nuke's took the colour of a fixed copy of the same model near it,
// cs2-render.js's dedupe — not always its own). Each door now takes its own (gd-doors.js doorTint: the map file's
// rendercolor, else CS2's value for that door), the way the map's fixed props are drawn.
// TEXTURE — Cache's door also drew without its texture: the entity's export wrote its pictures beside the glb, and the
// look's build (convert_world.py) found no pixels for them, so the material kept a flat 0.5 grey. CS2 paints it with the
// same material as the map's fixed copies of that trim (ch2_trim_metal_painted_wear_blend_02a), which the look has with
// its picture: a door with no picture takes the picture of the look's material of the same name (borrowDoorMaps).
//
// STAGES (gd-doors.js): a breakable door draws CS2's damage models — damage1 … damage4, each the leaf with more of it
// shot away — as it is hurt, from the files tools/import-cs2-doors.mjs puts in the user assets (models.doors: each
// stage's mesh as Source 2 Viewer exports it, in the model's own frame — the same frame as the door's mesh in the look,
// so it takes that mesh's matrix and material: the same picture, tint and program, nothing compiled). Their baked light:
// each corner takes the light of the whole door's nearest corner (CS2 lights its doors from light probes; the look bakes
// the whole door's per corner). Without the import the whole door stays drawn at every stage (its holes are still
// there for bullets, sight and grenades — arena-maps.js); the console says to import.
import * as THREE from './three.module.js';
import { gltfLoader } from './gltf-loader.js';
import { userAssets, userAssetURL } from './user-assets.js';

const base = n => String(n || '').replace(/__nolm$/, '').replace(/\.\d+$/, '');
// The pictures of the look's fixed materials by name, for the doors that came without theirs. meshes: the look's
// { material } list before the doors are drawn (glTF materials: s.map); doors: Set of the doors' entity numbers;
// moverOf(o): an object's mover entity (−1: none). Returns Map name → texture.
export function borrowDoorMaps(scene, moverOf) { const maps = new Map(); scene.traverse(o => { if (!o.isMesh || moverOf(o) >= 0) return; const s = o.material; if (s?.map && !maps.has(base(s.name))) maps.set(base(s.name), s.map); }); return maps; }
// A door's tint on its meshes (rgb 0–255, sRGB: three.js colours are linear — as Source 2 Viewer's base colours). k: the
// material's own scale (Lambert without baked light: cs2-render.js LIT). Glass on a door keeps its own.
const C = new THREE.Color();
export function tintDoor(G, rgb) { if (!G || !rgb) return 0; let n = 0; C.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
  G.traverse(o => { if (!o.isMesh || o.userData.glass || o.userData.doorStage) return; const M = o.material, k = M.userData.litK || 1; M.color.copy(C).multiplyScalar(k); n++; }); return n; }
// LIGHT — the owner's "cache blue door looks white" was its light too: Cache's door came out of the export with its baked
// vertex light all 1.0 (every corner, every channel — the export baked nothing for it), so the baked shader drew it at full
// light in the dim Squeaky hall, blue or not, brighter than the wall round it. CS2 lights a door from the light probes
// where it stands. A door whose vertex light is that flat 1.0 takes, at each corner, the baked light of the nearest
// corner of the map's fixed props round it (the frame, the wall's trims: CS2 bakes its static props' light per vertex)
// facing the same way — the light that falls there. Doors with real baked light (Nuke's, Inferno's, Overpass's) are
// left as they are. still: the look's fixed meshes (in the door's frame: the look's root). Once, at build; returns the
// corners lit.
const VA = new THREE.Vector3(), VN = new THREE.Vector3(), NM = new THREE.Matrix3(), BOX = new THREE.Box3();
export function lightUnbaked(G, still, reach = .8) { if (!G) return 0; const doors = []; G.traverse(o => { if (!o.isMesh || o.userData.glass || o.userData.doorStage) return; const C4 = o.geometry.attributes.color; if (!C4 || C4.itemSize !== 4) return;
    for (let i = 0; i < C4.count; i++) if (C4.getX(i) < .999 || C4.getY(i) < .999 || C4.getZ(i) < .999) return; doors.push(o); });
  if (!doors.length) return 0;
  const area = new THREE.Box3(); for (const o of doors) { o.geometry.computeBoundingBox(); area.union(BOX.copy(o.geometry.boundingBox).applyMatrix4(o.matrix)); } area.expandByScalar(reach);
  // the fixed props' lit corners in that space: position, normal, light (rgba)
  const P = [], N = [], L = [];
  for (const m of still) { const g = m.geometry, C4 = g.attributes.color, pos = g.attributes.position, nor = g.attributes.normal; if (!C4 || C4.itemSize !== 4 || !pos || !nor) continue; if (!g.boundingBox) g.computeBoundingBox(); if (!area.intersectsBox(BOX.copy(g.boundingBox).applyMatrix4(m.matrix))) continue;
    NM.getNormalMatrix(m.matrix); for (let i = 0; i < pos.count; i++) { VA.fromBufferAttribute(pos, i).applyMatrix4(m.matrix); if (!area.containsPoint(VA)) continue; const r = C4.getX(i), gg = C4.getY(i), b = C4.getZ(i); if (r >= .999 && gg >= .999 && b >= .999) continue;
      VN.fromBufferAttribute(nor, i).applyMatrix3(NM).normalize(); P.push(VA.x, VA.y, VA.z); N.push(VN.x, VN.y, VN.z); L.push(r, gg, b, C4.getW(i)); } }
  const k = P.length / 3; if (!k) return 0; let lit = 0;
  for (const o of doors) { const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, out = new Float32Array(pos.count * 4); NM.getNormalMatrix(o.matrix);
    for (let i = 0; i < pos.count; i++) { VA.fromBufferAttribute(pos, i).applyMatrix4(o.matrix); if (nor) VN.fromBufferAttribute(nor, i).applyMatrix3(NM).normalize(); else VN.set(0, 0, 0);
      let best = -1, bd = Infinity, any = -1, ad = Infinity; for (let j = 0; j < k; j++) { const dx = P[j * 3] - VA.x, dy = P[j * 3 + 1] - VA.y, dz = P[j * 3 + 2] - VA.z, d = dx * dx + dy * dy + dz * dz; if (d < ad) { ad = d; any = j; } if (d < bd && N[j * 3] * VN.x + N[j * 3 + 1] * VN.y + N[j * 3 + 2] * VN.z > .5) { bd = d; best = j; } }
      const j = best >= 0 ? best : any; for (let c = 0; c < 4; c++) out[i * 4 + c] = L[j * 4 + c]; lit++; }
    const ng = g.clone(); ng.setAttribute('color', new THREE.BufferAttribute(out, 4)); ng.userData = { ...g.userData }; o.geometry = ng; }
  return lit; }
// The stage meshes of a breakable door, loaded once per model (Promise of [null, g1 … g4]: BufferGeometries).
const STAGES = new Map();
function stageGeometries(model) { if (STAGES.has(model)) return STAGES.get(model);
  const p = userAssets().then(ua => { const D = ua?.models?.doors?.[model]; if (!D?.stages?.length) return null;
    return Promise.all(D.stages.map(f => f ? gltfLoader().loadAsync(userAssetURL(ua, f)).then(g => { const list = []; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh) list.push({ geo: o.geometry, mat: o.material?.name || '', m: o.matrixWorld.clone() }); }); return list; }).catch(() => null) : null)); }).catch(() => null);
  STAGES.set(model, p); return p; }
// The nearest whole-door corner's light for each corner of a stage mesh (both in the model's frame).
function lightFrom(geo, whole) { const P = geo.attributes.position, W = whole.attributes.position, WC = whole.attributes.color; if (!WC) return; const n = P.count, out = new Float32Array(n * 4), w = W.count;
  for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let best = 0, bd = Infinity; for (let j = 0; j < w; j++) { const dx = W.getX(j) - x, dy = W.getY(j) - y, dz = W.getZ(j) - z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = j; } }
    for (let c = 0; c < 4; c++) out[i * 4 + c] = c < WC.itemSize ? WC.getComponent(best, c) : 1; }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 4)); }
// Gives mover group G (a breakable door's: its meshes in the look) setStage(k) — 0 the whole door, 1 … 4 CS2's damage
// models. The stage meshes come when loaded; until then (or without the import) the whole door shows.
export function doorStages(G, model) { if (!G || !model) return; const whole = []; G.traverse(o => { if (o.isMesh && !o.userData.glass) whole.push(o); }); if (!whole.length) return;
  let stage = 0, parts = null; const show = () => { for (const o of whole) o.visible = !parts || stage === 0; if (parts) parts.forEach((list, k) => { for (const o of list) { o.visible = k === stage; o.layers.mask = whole[0].layers.mask; } }); };
  G.userData.setStage = k => { stage = k | 0; show(); };
  G.userData.doorStage = () => stage;
  stageGeometries(model).then(S => { if (!S) { console.info('[GD] ' + model + ': CS2\'s damage models are not imported (node tools/import-cs2-doors.mjs) — its holes are not drawn'); return; }
    parts = S.map((list, k) => (k === 0 || !list ? [] : list.map(({ geo, mat, m }) => { const own = whole.find(o => base(o.material.name) === base(mat)) || whole[0], g = geo.clone(); g.applyMatrix4(m); lightFrom(g, own.geometry);
      const mesh = new THREE.Mesh(g, own.material); mesh.matrixAutoUpdate = false; mesh.matrix.copy(own.matrix); mesh.castShadow = own.castShadow; mesh.receiveShadow = own.receiveShadow; mesh.userData = { ...own.userData, doorStage: k }; mesh.visible = false; own.parent.add(mesh); mesh.updateMatrixWorld(true); return mesh; })));
    G.userData.stageMeshes = parts; show(); }); }
