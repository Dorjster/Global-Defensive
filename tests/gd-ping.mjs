// b12 radar review — CS2's player ping on the page (dist/gd-ping.js), node with a tiny DOM:
//  · two players' first pings (each player's count starts at 1, so both carry n = 1) each keep their own world pin —
//    no pin is torn down and rebuilt every frame, none hides the other;
//  · a player's new ping replaces his last one; marks leave after PING_MS;
//  · pingPoint: the map's first surface on the view ray, else the floor plane, else a point ahead.
//   node tests/gd-ping.mjs
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
let made = 0;
const mk = () => { made++; const e = { style: {}, children: [], textContent: '', removed: false, set innerHTML(v) { this.lastElementChild = { textContent: '' }; }, remove() { this.removed = true; layer.children = layer.children.filter(c => c !== this); } }; return e; };
const layer = { children: [], append(e) { this.children.push(e); } };
globalThis.document = { head: { append() {} }, body: { insertAdjacentHTML() {} }, createElement: mk, getElementById: () => layer };
globalThis.innerWidth = 800; globalThis.innerHeight = 600;
let T = 1000; performance.now = () => T;
const { createPings, pingPoint, PING_MS } = await import('../dist/gd-ping.js');
made = 0;
// a camera at the origin looking down −z (identity view), a simple perspective matrix
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], P = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -.2, 0];
const camera = { matrixWorld: { elements: I }, matrixWorldInverse: { elements: I }, projectionMatrix: { elements: P }, updateMatrixWorld() {} };
let onPing = null; const lan = { onGdPing(fn) { onPing = fn; }, gdPing: async () => ({}) };
const pg = createPings({ lan, camera, colorOf: () => '#fff' }); made = 0;
onPing({ k: 'ann', name: 'Ann', x: -5, y: 0, z: -50, n: 1 }); onPing({ k: 'bob', name: 'Bob', x: 5, y: 0, z: -50, n: 1 });
pg.update(); const m1 = made; for (let i = 0; i < 10; i++) { T += 16; pg.update(); }
check('two players\' first pings (both n = 1): two pins, both shown', layer.children.length === 2 && layer.children.every(e => e.style.display === ''), layer.children.length);
check('…built once, not rebuilt every frame', made === m1 && m1 === 2, m1 + ' → ' + made);
onPing({ k: 'ann', name: 'Ann', x: 0, y: 0, z: -40, n: 2 }); pg.update();
check('a player\'s new ping replaces his last one', pg.list.length === 2 && pg.list.filter(p => p.k === 'ann').length === 1 && layer.children.length === 2, pg.list.map(p => p.k + p.n).join(','));
T += PING_MS + 10; pg.update(); check('marks leave after PING_MS', pg.list.length === 0 && layer.children.length === 0);
{ const mesh = { first: () => .1 }; const a = pingPoint({ x: 0, y: 10, z: 0 }, { x: 0, y: 0, z: -1 }, mesh); check('pingPoint: the first map surface on the ray', Math.abs(a.z + 150) < 1e-9, JSON.stringify(a));
  const b = pingPoint({ x: 0, y: 10, z: 0 }, { x: 0, y: -.5, z: -Math.sqrt(.75) }, null, 0); check('…else the floor plane under you', Math.abs(b.y) < 1e-9 && b.z < 0, JSON.stringify(b)); }
console.log(`${ok}/${n}`); if (ok !== n) { console.log('FAIL: gd-ping'); process.exit(1); } console.log('PASS: gd-ping · ' + n + ' checks (pins per player and number, replace, expiry, where a ping lands)');
