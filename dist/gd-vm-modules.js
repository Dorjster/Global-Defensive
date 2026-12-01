// ITEM 9 (1.9.2): the StatTrak™ counter and the name tag on your first-person weapon, as CS2 fits them, so an inspect
// shows the skin, the kill count and the name together.
// CS2 hangs two small models on every skinnable weapon (weapons/models/shared/stattrak/stattrak_module.vmdl and
// .../nametag/nametag_module.vmdl) at the weapon model's own attachments "stattrak" and "nametag": a bone and an offset
// (inches) with a rotation. ATTACH below holds those numbers for every first-person set GD has [CS2: each weapon's
// .vmdl m_attachments, read from pak01_dir.vpk with Source2Viewer-CLI; the AUG through tools/cs2-fp/kv3_compat.py].
// The two models themselves are Valve files and never ship: GD draws its own small stand-ins of the same size
// (module box 1.66 × 0.48 × 0.67 in, display 1.55 × 0.40 in on its outer face; name plate 2.82 × 0.05 × 0.37 in) [CS2
// mesh bounds] with their faces painted here: six orange dot-matrix cells (CS2's display: g_nStatTrakValue, 6 digits,
// self-lit — stattrak_module_display.vmat) and the name in light letters on a dark plate. Knives show the display alone
// on the blade (CS2: stattrak_module_display_knife). A weapon that is not yours (picked up) shows "ERROR!" in place of
// the count (CS2's digit atlas holds ERROR! / USER / UNKNWN; which one CS2 shows to a non-owner is GD's reading) [GD].
// Cost: nothing per frame. The faces are painted only when the count, the name or the owner changes (refresh), at the
// Graphics preset's size (Low / Medium / High: TIERS); Low and Medium use unlit / Lambert materials. Two to four extra
// draws, only on a StatTrak or name-tagged weapon.
// [GD 1.9.4] StatTrak™ is removed (the owner's decision): STATTRAK = false — the module is never built (no mesh, no
// canvas, no paint) and refreshModules never shows a count or ERROR!; the name tag plate stays. The StatTrak™ code below
// (ATTACH st, TIERS st, stattrakText, paintStatTrak) is unused and left for a later clean-up.
import * as THREE from './three.module.js';
export const STATTRAK = false;
const HU = .0254;   // (the first-person sets are in metres; CS2's attachment offsets in inches)
// [bone, x, y, z (in), qx, qy, qz, qw] in the bone's own frame (x forward, y left, z up — the sets keep CS2's bone frames).
const W = 'weapon_offset';
export const ATTACH = {
  ak: { st: [W, 5.410972, .712275, -1.660331, 0, -.0224, 0, .999749], nt: [W, -2.920489, .886987, -1.948997, 0, -.016241, 0, .999868] },
  aug: { st: [W, -.797972, 1.105392, -1.627515, 0, 0, 0, 1], nt: [W, -8.132848, 1.292666, -1.452966, .010249, -.002374, -.001853, .999943] },
  bizon: { st: [W, -6.424485, .508689, -1.6706, 0, 0, 0, 1], nt: [W, -2.372632, .951925, -.801317, 0, 0, 0, 1] },
  cz75: { st: [W, 4.283904, .2846, -.278201, 0, 0, 0, 1], nt: ['slide', 3.934083, .461254, -.210592, 0, .00004, 0, 1] },
  deagle: { st: [W, 3.179347, .305583, -.689593, 0, 0, 0, 1], nt: [W, -1.533975, .6594, -2.400209, .000419, .764104, -.002346, .645088] },
  elite: { st: ['weapon_r', 3.539161, .321476, -.559314, 0, 0, 0, 1], nt: ['weapon_r', 4.014865, .492113, .163106, 0, 0, 0, 1] },
  famas: { st: [W, -4.608734, .821457, -.862732, 0, 0, 0, 1], nt: [W, -7.706471, .790613, .653551, .103966, -.000001, -.000006, .994581] },
  fiveseven: { st: [W, 3.055787, .222187, -.750923, 0, 0, 0, 1], nt: [W, -2.608716, .491842, -3.017983, -.000066, .78602, -.004144, .618187] },
  g3sg1: { st: [W, -5.739408, .916354, -.765139, 0, 0, 0, 1], nt: [W, -10.637178, .831731, -.382628, 0, 0, 0, 1] },
  galil: { st: [W, -3.037799, .720664, -1.389419, 0, 0, 0, 1], nt: [W, -1.070847, .540434, .506114, 0, 0, 0, 1] },
  lmg: { st: [W, -1.046011, .795091, -1.705591, 0, 0, 0, 1], nt: [W, -4.17502, 1.161912, -.75063, 0, 0, 0, 1] },
  m4: { st: [W, 2.445892, .771804, -.220241, 0, 0, 0, 1], nt: [W, -2.04892, .929561, -.099322, 0, 0, 0, 1] },
  m4s: { st: [W, 2.579336, .51396, -.125385, 0, 0, 0, 1], nt: [W, -1.562394, .408139, .939296, 0, 0, 0, 1] },
  mac10: { st: [W, 1.456845, 1.130164, -2.60084, 0, 0, 0, 1], nt: [W, -2.727038, 1.284637, -1.784177, 0, 0, 0, 1] },
  mag7: { st: [W, -8.432167, 1.020966, .742471, 0, 0, 0, 1], nt: [W, -2.846489, 1.186472, .614831, 0, 0, 0, 1] },
  mp7: { st: [W, 1.133478, .442275, .014127, 0, 0, 0, 1], nt: [W, -3.31874, .573834, -.539251, 0, 0, 0, 1] },
  mp9: { st: [W, -.995963, .879915, -.847667, 0, 0, 0, 1], nt: [W, -3.323728, 1.027084, -.611304, 0, 0, 0, 1] },
  negev: { st: [W, .699068, 1.126254, -1.357054, .000786, 0, 0, 1], nt: [W, -2.445783, 1.457326, -.198194, 0, 0, 0, 1] },
  p2000: { st: [W, 3.137436, .27887, -.66958, 0, 0, 0, 1], nt: [W, -1.238096, .588865, -2.430862, -.000048, .80574, .00002, .592269] },
  p250: { st: [W, 3.362767, .219419, -.935999, 0, 0, 0, 1], nt: [W, -1.388056, .689995, -2.876254, .041001, .784159, -.053184, .616916] },
  p90: { st: [W, -4.21268, 1.002375, -1.374235, 0, 0, 0, 1], nt: [W, -6.611429, 1.150382, -1.676662, 0, 0, 0, 1] },
  pistol: { st: [W, 3.595489, .310831, -.645781, 0, 0, 0, 1], nt: [W, -.928811, .605123, -2.038977, -.012612, -.565022, -.007318, .824947] },
  revolver: { st: [W, 3.4267, -.089109, .110632, 0, 0, 0, 1], nt: [W, 1.174889, .377416, 2.07467, 0, 0, 0, 1] },
  sawedoff: { st: [W, -.471122, .744736, -2.13236, 0, 0, 0, 1], nt: [W, 2.159732, .906206, -.746463, 0, 0, 0, 1] },
  scar20: { st: [W, -3.600311, .846232, -.4605, 0, 0, 0, 1], nt: [W, -3.011779, .921418, .196838, .164938, 0, 0, .986304] },
  sg553: { st: [W, -2.982148, .500425, .010268, .114375, -.000024, -.000011, .993438], nt: [W, -7.144347, .74913, -.103935, .217286, -.000028, -.00001, .976108] },
  shotgun: { st: [W, -1.325698, .806994, -1.812357, -.015629, -.000006, -.000005, .999878], nt: [W, .700785, .946241, -.891712, .009836, -.000001, .000001, .999952] },
  smg: { st: [W, .325715, .702095, -1.041369, 0, 0, 0, 1], nt: [W, 2.1498, .949044, .68043, .311745, -.001505, -.002282, .950162] },
  sniper: { st: [W, -4.322453, .816197, -1.288105, 0, 0, 0, 1], nt: [W, -9.565953, .967744, -3.49805, 0, 0, 0, 1] },
  ssg08: { st: [W, -.317586, .978261, -1.083446, 0, 0, 0, 1], nt: [W, -11.400976, .668115, .122116, 0, 0, 0, 1] },
  tec9: { st: [W, -.740059, .621154, .349195, 0, 0, 0, 1], nt: [W, 3.164101, .920645, .931969, 0, 0, 0, 1] },
  ump45: { st: [W, 8.351994, .770951, -1.563747, 0, 0, 0, 1], nt: [W, -1.179952, .736244, 1.256015, 0, 0, 0, 1] },
  usps: { st: [W, 2.955275, .328095, -.537923, 0, 0, 0, 1], nt: [W, 2.797353, .558857, .84894, -.000013, -.000015, -.000073, 1] },
  xm1014: { st: [W, -2.313604, .6474, -2.148463, 0, 0, 0, 1], nt: [W, -.070024, .803636, -1.056956, 0, 0, 0, 1] },
  zeus: { st: [W, 1.156154, .513379, -2.462179, 0, -.030475, 0, .999536], nt: [W, .330558, .312591, .616364, .707107, 0, 0, .707107] },
  // knives: the display alone (CS2's knife display), the name plate as on a gun
  knife: { st: [W, .353726, .093777, 5.837668, -.075405, -.703075, -.068925, .70374], nt: [W, .311112, -.442964, -1.114953, -.6999, -.056152, -.70975, .056943], knife: true },
  'knife-t': { st: [W, -.095095, -.066148, 4.688343, -.70666, -.025139, -.70666, .025139], nt: [W, -.36044, .485406, -.8573, .056814, -.69589, .03416, .715082], knife: true },
  bayonet: { st: [W, .299489, -.086753, 6.791288, -.702405, -.085926, -.701313, .086043], nt: [W, 0, .58206, -.964116, 0, -.711383, 0, .702804], knife: true },
  butterfly: { st: ['blade', .532586, .057988, 3.655856, .054918, .714077, -.058242, .695475], nt: ['rear', .015184, .365096, -3.632685, .005681, .660454, .004998, .750829], knife: true },
  flip: { st: ['blade', .037494, -.051754, 4.068531, .655983, .044454, .75317, -.02108], nt: [W, -.298821, .383223, -1.846175, 0, -.706643, 0, .70757], knife: true },
  karambit: { st: [W, 2.522739, .19111, 3.096513, -.887445, -.038148, -.453218, .074697], nt: [W, -.571209, -.066646, -1.106086, -.606253, -.01123, .795167, -.006363], knife: true },
  m9: { st: [W, -.326975, -.139315, 3.983773, -.707092, .004277, -.707096, .004277], nt: [W, -.536057, .518252, -1.214263, .096846, -.704325, -.097951, -.696385], knife: true },
  nomad: { st: ['blade', -.162668, -.151998, 3.011081, .722751, -.000001, .691108, .000001], nt: [W, -.374116, .315347, -.515231, 0, -.709735, 0, .704469], knife: true },
  skeleton: { st: [W, .404124, -.110034, 5.059988, -.662595, -.079004, -.740595, .07903], nt: [W, -.016893, -.178708, -1.615242, -.706562, -.000002, -.707651, .000002], knife: true },
  stiletto: { st: ['blade', .11335, -.052556, 3.027021, -.705143, -.052656, -.705144, .052656], nt: [W, .46048, .502096, .798919, -.092453, -.698011, -.091646, .704155], knife: true },
  talon: { st: [W, 2.272129, .185363, 2.867795, -.918943, -.036619, -.383129, .086105], nt: [W, .074257, -.114424, .072621, -.84361, -.000001, -.536956, .000001], knife: true },
};
// (grenades have neither; the C4's "nametag" is never used — the bomb takes no skin)
// Paint sizes per Graphics preset (px): the display's 6 cells, the name plate. Nothing else changes with the preset.
export const TIERS = { low: { st: [96, 24], nt: [256, 32], lit: 'basic' }, medium: { st: [192, 48], nt: [384, 48], lit: 'lambert' }, high: { st: [384, 96], nt: [512, 64], lit: 'standard' } };
export const tierOf = graphics => graphics === 'Low' ? 'low' : graphics === 'Medium' ? 'medium' : 'high';
// What the display shows: the count as six digits (leading zeros, capped at 999999), or ERROR! on a weapon that isn't yours.
export const stattrakText = (kills, mine = true) => mine ? String(Math.max(0, Math.min(999999, kills | 0))).padStart(6, '0') : 'ERROR!';
// CS2's display cells are 5 × 7 dots (stattrak_digit_atlas: 0–9, ERROR!, USER, UNKNWN); our own glyphs of the same grid.
const G = { 0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111', 3: '11111000100010000010000011000101110',
  4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110', 6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000',
  8: '01110100011000101110100011000101110', 9: '01110100011000101111000010001001100', E: '11111100001000011110100001000011111', R: '11110100011000111110101001001010001',
  O: '01110100011000110001100011000101110', '!': '00100001000010000100001000000000100' };
const ORANGE = '#ff8a24', DIM = '#3a1208', BACK = '#0b0605';
let mkCanvas = (w, h) => { if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h); if (typeof document !== 'undefined' && document.createElement) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; } return null; };
export const setCanvasForTest = f => { mkCanvas = f; };
function paintStatTrak(ctx, w, h, text) {
  ctx.fillStyle = BACK; ctx.fillRect(0, 0, w, h); const cw = w / 6, dot = Math.min(cw / 6.2, h / 8.4), ox = (cw - dot * 5) / 2, oy = (h - dot * 7) / 2, r = dot * .38;
  for (let i = 0; i < 6; i++) { const g = G[text[i]] || ''; for (let k = 0; k < 35; k++) { ctx.fillStyle = g[k] === '1' ? ORANGE : DIM; ctx.fillRect(i * cw + ox + (k % 5) * dot + (dot / 2 - r), oy + (k / 5 | 0) * dot + (dot / 2 - r), r * 2, r * 2); } }
}
function paintName(ctx, w, h, name) {
  ctx.fillStyle = '#1b1c1e'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#5a5c5f'; ctx.lineWidth = Math.max(1, h / 24); ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, w - 2 * ctx.lineWidth, h - 2 * ctx.lineWidth);
  let px = Math.round(h * .62); ctx.font = `600 ${px}px "Stratum2", "Arial Narrow", Arial, sans-serif`; const mw = w * .92; let tw = ctx.measureText?.(name)?.width || 0; if (tw > mw) { px = Math.max(6, Math.floor(px * mw / tw)); ctx.font = `600 ${px}px "Stratum2", "Arial Narrow", Arial, sans-serif`; }
  ctx.fillStyle = '#dcdcd4'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(name, w / 2, h / 2);
}
// A face: a canvas texture on a plane in the attachment frame, facing +y (out of the weapon's side), text along −x
// (read from the side it faces) and up +z. w, h, cy (centre height), y: inches.
const FACE = new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
function face(wIn, hIn, y, cz, px) {
  const c = mkCanvas(px[0], px[1]), tex = c ? new THREE.CanvasTexture(c) : null; if (tex) { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; }
  const g = new THREE.PlaneGeometry(wIn * HU, hIn * HU); g.applyMatrix4(FACE); g.translate(0, y * HU, cz * HU);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, color: tex ? 0xffffff : 0x111111 })); m.userData.canvas = c; m.userData.text = ''; return m;
}
const bodyMat = (lit, color) => lit === 'standard' ? new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .35 }) : lit === 'lambert' ? new THREE.MeshLambertMaterial({ color }) : new THREE.MeshBasicMaterial({ color });
function box(x0, x1, y0, y1, z0, z1, mat) { const g = new THREE.BoxGeometry((x1 - x0) * HU, (y1 - y0) * HU, (z1 - z0) * HU); g.translate((x0 + x1) / 2 * HU, (y0 + y1) / 2 * HU, (z0 + z1) / 2 * HU); return new THREE.Mesh(g, mat); }
const place = (o, a) => { o.position.set(a[1] * HU, a[2] * HU, a[3] * HU); o.quaternion.set(a[4], a[5], a[6], a[7]).normalize(); return o; };
// Build a set's two modules (hidden until refresh shows them) under its bones. tier: 'low' | 'medium' | 'high'.
export function buildModules(root, setId, tier = 'medium') {
  const A = ATTACH[setId], T = TIERS[tier] || TIERS.medium; if (!A || !root) return null; const out = { setId, tier, st: null, stFace: null, nt: null, ntFace: null, shown: '' };
  if (STATTRAK && A.st) { const bone = root.getObjectByName(A.st[0]); if (bone) { const g = place(new THREE.Group(), A.st); g.name = 'gd-stattrak';
    if (!A.knife) g.add(box(-.829, .829, -.232, .17, -.246, .423, bodyMat(T.lit, 0x3a3c3f)), box(-.829, .829, .17, .251, -.246, -.06, bodyMat(T.lit, 0x2e3033)), box(-.829, .829, .17, .251, .37, .423, bodyMat(T.lit, 0x2e3033)));
    out.stFace = face(1.548, .397, A.knife ? .02 : .202, .1585, T.st); g.add(out.stFace); g.visible = false; bone.add(g); out.st = g; } }
  if (A.nt) { const bone = root.getObjectByName(A.nt[0]); if (bone) { const g = place(new THREE.Group(), A.nt); g.name = 'gd-nametag';
    g.add(box(-1.408, 1.408, -.015, .03, -.189, .182, bodyMat(T.lit, 0x8a8c8e))); out.ntFace = face(2.62, .3, .032, -.0035, T.nt); g.add(out.ntFace); g.visible = false; bone.add(g); out.nt = g; } }
  return out.st || out.nt ? out : null;
}
const repaint = (m, text, paint) => { if (m.userData.text === text) return false; m.userData.text = text; const c = m.userData.canvas, ctx = c?.getContext?.('2d'); if (ctx) { paint(ctx, c.width, c.height, text); if (m.material.map) m.material.map.needsUpdate = true; } return true; };
// Show what the skin record asks for: the module on a StatTrak™ weapon (its count, or ERROR! not in its owner's hands),
// the plate with a name tag. Paints only what changed. Returns true when anything changed.
export function refreshModules(mods, skin, mine = true) {
  if (!mods) return false; const st = STATTRAK && !!skin?.st, name = String(skin?.name || '').trim(), key = (st ? stattrakText(skin.kills, mine) : '-') + '|' + name;
  if (key === mods.shown) return false; mods.shown = key;
  if (mods.st) { mods.st.visible = st; if (st) repaint(mods.stFace, stattrakText(skin.kills, mine), paintStatTrak); }
  if (mods.nt) { mods.nt.visible = !!name; if (name) repaint(mods.ntFace, name, paintName); }
  return true;
}
// One set of modules per first-person set (the sets are built once and kept): made on first need, rebuilt when the
// Graphics preset's tier changes.
const bySet = new WeakMap();
export function modulesFor(fp, tier) {
  if (!fp?.root) return null; let m = bySet.get(fp);
  if (m && m.tier !== tier) { for (const g of [m.st, m.nt]) if (g) { g.removeFromParent(); g.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); } m = null; bySet.delete(fp); }
  if (m === undefined || m === null) { m = buildModules(fp.root, fp.setId, tier) || false; bySet.set(fp, m); }
  return m || null;
}
