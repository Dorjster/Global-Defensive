#!/usr/bin/env node
// CS2's own buy-menu and Loadout-screen material from the host's Counter-Strike 2 install into
// user-assets/icons/buymenu/ (or, without a user-assets folder in this checkout, the desktop app's assets folder) —
// Valve's files, local only, never committed (user-assets/ is git-ignored; tests/no-valve-data.mjs). The pages read it
// through dist/gd-cs2-ui.js (one buymenu.json); without it they draw GD's own pictures in GD's own font (Barlow, 'GD UI').
// What it takes (each optional — a missing one is listed and ours stays):
//   panorama/images/icons/equipment/<name>.vsvg_c   every GD gun's icon, the knives, and the gear and grenades the buy
//                                                   menu draws: kevlar, assaultsuit (Kevlar & Helmet), taser (Zeus x27),
//                                                   defuser, flashbang, smokegrenade, hegrenade, molotov, incgrenade,
//                                                   decoy, c4 (buymenu.vxml #ItemIcon; loadout_grid GetDefName)
//   panorama/images/icons/ui/{undo, filter, filter_line, random, cancel, sort, loadout, buyzone}.vsvg_c
//                                                   the Refund arrow and the Loadout screen's controls
//   panorama/images/backgrounds/bluedots_large_png.vtex_c   the dot pattern behind the menus (at 1 %)
//   game/csgo/panorama/fonts/stratum2.uifont        the Stratum2 family (a loose depot file, not in the VPK): unpacked
//                                                   with Source2Viewer-CLI and listed under CS2's own family names. Not
//                                                   in the extract → the one DepotDownloader line to fetch it is printed
//                                                   (it needs your Steam login, so this tool never runs it).
//   resource/csgo_english.txt                       only the buy menu's words: the gear / grenade names (SFUI_WPNHUD_*),
//                                                   the buy-menu descriptions (SFUI_BuyMenu_InfoDescription_*) and the
//                                                   guns' (CSGO_Item_Desc_*) — written to buymenu.json, plain text
//   node tools/import-cs2-buymenu.mjs [--cs2 <dir>] [--out <dir>]
//     --cs2 <dir>   the CS2 extract (default ~/CS2-extract: game/game/csgo/pak01_dir.vpk, tools/s2v)
//     --out <dir>   where to install (default user-assets/icons/buymenu, else the app's assets/icons/buymenu). An existing
//                   folder is moved to <out>.bak-<stamp> first — nothing is overwritten.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// GD id → CS2 equipment icon (panorama/images/icons/equipment/<name>.svg). Guns as the kill feed's table; the gear as the
// buy menu's own (kevlar / assaultsuit — not the HUD's armor / armor_helmet).
export const BUY_ICONS = {
  pistol: 'glock', usps: 'usp_silencer', p2000: 'hkp2000', elite: 'elite', p250: 'p250', fiveseven: 'fiveseven', tec9: 'tec9', cz75: 'cz75a', deagle: 'deagle', revolver: 'revolver',
  mac10: 'mac10', mp9: 'mp9', mp7: 'mp7', smg: 'mp5sd', ump45: 'ump45', p90: 'p90', bizon: 'bizon', shotgun: 'nova', xm1014: 'xm1014', mag7: 'mag7', sawedoff: 'sawedoff', lmg: 'm249', negev: 'negev',
  galil: 'galilar', famas: 'famas', ak: 'ak47', m4: 'm4a1', m4s: 'm4a1_silencer', sg553: 'sg556', aug: 'aug', ssg08: 'ssg08', sniper: 'awp', scar20: 'scar20', g3sg1: 'g3sg1',
  knife: 'knife', knife_t: 'knife_t', kevlar: 'kevlar', helmet: 'assaultsuit', zeus: 'taser', kit: 'defuser',
  flash: 'flashbang', smoke: 'smokegrenade', he: 'hegrenade', molotov: 'molotov', incendiary: 'incgrenade', decoy: 'decoy', c4: 'c4',
};
export const UI_ICONS = ['undo', 'filter', 'filter_line', 'random', 'cancel', 'sort', 'loadout', 'buyzone'];
// GD id → csgo_english tokens: the name (gear and grenades: the guns' names are GD's already) and the description.
export const NAME_TOKENS = { kevlar: 'SFUI_WPNHUD_KEVLAR', helmet: 'SFUI_WPNHUD_ASSAULTSUIT', kit: 'SFUI_WPNHUD_DEFUSER', zeus: 'SFUI_WPNHUD_Taser', he: 'SFUI_WPNHUD_HE_Grenade', flash: 'SFUI_WPNHUD_Flashbang', smoke: 'SFUI_WPNHUD_Smoke_Grenade', molotov: 'SFUI_WPNHUD_Molotov', incendiary: 'SFUI_WPNHUD_IncGrenade', decoy: 'SFUI_WPNHUD_Decoy' };
export const DESC_TOKENS = {
  kevlar: 'SFUI_BuyMenu_InfoDescription_kevlar', helmet: 'SFUI_BuyMenu_InfoDescription_assaultsuit', zeus: 'SFUI_BuyMenu_InfoDescription_taser', kit: 'SFUI_BuyMenu_InfoDescription_defuser',
  flash: 'SFUI_BuyMenu_InfoDescription_flashbang', smoke: 'SFUI_BuyMenu_InfoDescription_smokegrenade', he: 'SFUI_BuyMenu_InfoDescription_hegrenade', molotov: 'SFUI_BuyMenu_InfoDescription_molotov', incendiary: 'SFUI_BuyMenu_InfoDescription_incgrenade', decoy: 'SFUI_BuyMenu_InfoDescription_decoy',
  ...Object.fromEntries(Object.entries({ pistol: 'Glock18', usps: 'usp_silencer', p2000: 'HKP2000', elite: 'Elites', p250: 'P250', fiveseven: 'FiveSeven', tec9: 'Tec9', cz75: 'CZ75a', deagle: 'DesertEagle', revolver: 'Revolver',
    mac10: 'Mac10', mp9: 'MP9', mp7: 'MP7', smg: 'MP5SD', ump45: 'UMP45', p90: 'P90', bizon: 'Bizon', shotgun: 'Nova', xm1014: 'XM1014', mag7: 'Mag7', sawedoff: 'SawedOff', lmg: 'M249', negev: 'Negev',
    galil: 'GalilAR', famas: 'Famas', ak: 'AK47', m4: 'M4A4', m4s: 'm4a1_silencer', sg553: 'SG553', aug: 'Aug', ssg08: 'SSG08', sniper: 'AWP', scar20: 'SCAR20', g3sg1: 'G3SG1' }).map(([id, t]) => [id, 'CSGO_Item_Desc_' + t])),
};
export const FONT_FILE = 'game/csgo/panorama/fonts/stratum2.uifont';
export const fontCommand = cs2 => `echo '${FONT_FILE}' > ${cs2}/files_fonts.txt\ncd ${cs2} && ./tools/depotdownloader/DepotDownloader -app 730 -os windows -depot 2347770 -filelist files_fonts.txt -dir game -username <your Steam login> -remember-password`;

// csgo_english.txt (UTF-16 or UTF-8) → the tokens asked for, as plain text (tags dropped, <br> as a space), keys any case.
export function readTokens(buf, want) {
  const txt = buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8'), lc = new Map(want.map(t => [t.toLowerCase(), t])), out = {};
  for (const m of txt.matchAll(/^\s*"([^"\n]+)"\s+"((?:[^"\\\n]|\\.)*)"/gm)) { const t = lc.get(m[1].toLowerCase()); if (t && !(t in out)) out[t] = m[2].replace(/\\"/g, '"').replace(/\\n/g, ' ').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim(); }
  return out;
}
// A TrueType / OpenType file's family, weight and style (name table 16/17 else 1/2; OS/2 usWeightClass, fsSelection).
export function fontInfo(b) {
  const tag = b.toString('latin1', 0, 4); if (b.length < 12 || !(b.readUInt32BE(0) === 0x00010000 || tag === 'OTTO' || tag === 'true')) return null;
  const n = b.readUInt16BE(4), T = {}; for (let i = 0; i < n; i++) { const o = 12 + i * 16; if (o + 16 > b.length) return null; T[b.toString('latin1', o, o + 4)] = b.readUInt32BE(o + 8); }
  const names = {}; if (T.name !== undefined) { const t = T.name, count = b.readUInt16BE(t + 2), str = t + b.readUInt16BE(t + 4);
    for (let i = 0; i < count; i++) { const r = t + 6 + i * 12, pid = b.readUInt16BE(r), id = b.readUInt16BE(r + 6), len = b.readUInt16BE(r + 8), off = str + b.readUInt16BE(r + 10); if (off + len > b.length) continue;
      let s = null; if (pid === 3 || pid === 0) { const u = Buffer.alloc(len); for (let j = 0; j + 1 < len; j += 2) { u[j] = b[off + j + 1]; u[j + 1] = b[off + j]; } s = u.toString('utf16le'); } else if (pid === 1) s = b.toString('latin1', off, off + len);
      if (s && (names[id] === undefined || pid === 3)) names[id] = s; } }
  let weight = 400, italic = false; if (T['OS/2'] !== undefined && T['OS/2'] + 64 <= b.length) { weight = b.readUInt16BE(T['OS/2'] + 4) || 400; italic = !!(b.readUInt16BE(T['OS/2'] + 62) & 1); }
  const family = names[16] || names[1], sub = names[17] || names[2] || ''; if (!family) return null;
  return { family: family.trim(), sub: sub.trim(), weight, style: italic || /italic|oblique/i.test(sub) ? 'italic' : 'normal' };
}
// Where the tool installs by default: this checkout's user-assets, else the desktop app's assets folder (lan/room.mjs gdAppDir).
export function defaultOut(root) {
  if (existsSync(path.join(root, 'user-assets'))) return path.join(root, 'user-assets', 'icons', 'buymenu');
  const h = os.homedir(), N = 'Global Defensive', app = process.env.GD_APP_DIR ? path.resolve(process.env.GD_APP_DIR) : process.platform === 'darwin' ? path.join(h, 'Library', 'Application Support', N) : process.platform === 'win32' ? path.join(process.env.APPDATA || path.join(h, 'AppData', 'Roaming'), N) : path.join(process.env.XDG_CONFIG_HOME || path.join(h, '.config'), N);
  return path.join(app, 'assets', 'icons', 'buymenu');
}
const walk = d => { const out = []; for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) out.push(...walk(p)); else out.push(p); } return out; };

async function main() {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const CS2 = path.resolve(arg('--cs2', path.join(os.homedir(), 'CS2-extract'))), OUT = path.resolve(arg('--out', defaultOut(ROOT)));
  const VPK = path.join(CS2, 'game', 'game', 'csgo', 'pak01_dir.vpk'), S2V = path.join(CS2, 'tools', 's2v', 'Source2Viewer-CLI');
  for (const [what, p] of [['CS2 install (pak01_dir.vpk)', VPK], ['Source2Viewer-CLI', S2V]]) if (!existsSync(p)) { console.error(`No ${what} at ${p} (--cs2 <dir>)`); process.exit(1); }
  console.log('Installing into ' + OUT);
  // every GD gun has an icon in the table (a new gun added to weapons-data.js without one is listed)
  try { const { WEAPONS } = await import(pathToFileURL(path.join(ROOT, 'dist', 'weapons-data.js')).href); const no = WEAPONS.map(w => w.id).filter(id => !BUY_ICONS[id]); if (no.length) console.log('No CS2 icon name for: ' + no.join(', ') + ' (the menus draw ours)'); } catch {}
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'gd-buymenu-'));
  try {
    const vfiles = [...new Set(Object.values(BUY_ICONS))].map(n => `panorama/images/icons/equipment/${n}.vsvg_c`).concat(UI_ICONS.map(n => `panorama/images/icons/ui/${n}.vsvg_c`), ['panorama/images/backgrounds/bluedots_large_png.vtex_c']);
    execFileSync(S2V, ['-i', VPK, '-f', vfiles.join(','), '-d', '-o', tmp], { stdio: ['ignore', 'ignore', 'inherit'], maxBuffer: 64 << 20 });
    const eq = n => path.join(tmp, 'panorama/images/icons/equipment', n + '.svg'), ui = n => path.join(tmp, 'panorama/images/icons/ui', n + '.svg'), dotsP = path.join(tmp, 'panorama/images/backgrounds/bluedots_large_png.png');
    const files = [], icons = {}, uiOut = {}, missing = [];
    for (const [id, n] of Object.entries(BUY_ICONS)) { if (existsSync(eq(n))) { icons[id] = 'equipment/' + n + '.svg'; if (!files.some(f => f[0] === icons[id])) files.push([icons[id], eq(n)]); } else missing.push(n); }
    for (const n of UI_ICONS) { if (existsSync(ui(n))) { uiOut[n] = 'ui/' + n + '.svg'; files.push([uiOut[n], ui(n)]); } else missing.push('ui/' + n); }
    const dots = existsSync(dotsP) ? 'bluedots_large.png' : null; if (dots) files.push([dots, dotsP]); else missing.push('bluedots_large');
    if (!Object.keys(icons).length) throw Error('None of the equipment icons are in this CS2 install');
    if (missing.length) console.log('Not in this install (the menus draw ours): ' + [...new Set(missing)].join(', '));
    // fonts: the loose stratum2.uifont, when it was fetched
    const fonts = [], uif = path.join(CS2, 'game', FONT_FILE);
    if (!existsSync(uif)) console.log(`\nStratum2 (CS2's UI font) is not in ${CS2} yet: it is a loose depot file, not in the VPK. Fetch it once (your Steam login) and run this tool again:\n\n${fontCommand(CS2)}\n\nUntil then the menus use GD's own Barlow ('GD UI').\n`);
    else { const fd = path.join(tmp, 'fonts-out'); mkdirSync(fd);
      try { execFileSync(S2V, ['-i', uif, '-d', '-o', fd], { stdio: ['ignore', 'ignore', 'inherit'], maxBuffer: 256 << 20 }); } catch (e) { console.log('Source2Viewer-CLI could not unpack ' + uif + ': ' + String(e.message).split('\n')[0]); }
      const got = existsSync(fd) ? walk(fd).filter(f => /\.(ttf|otf)$/i.test(f)) : [];
      if (!got.length) console.log('No .ttf / .otf came out of ' + uif + ' (this Source2Viewer-CLI build may not read UI font packages): the menus keep GD\'s Barlow');
      const seen = new Set(); for (const f of got) { const b = readFileSync(f), inf = fontInfo(b); if (!inf) { console.log('Not a font I can read: ' + path.basename(f)); continue; }
        const key = inf.family + '|' + inf.weight + '|' + inf.style; if (seen.has(key)) continue; seen.add(key);
        const file = 'fonts/' + (inf.family + '-' + inf.weight + (inf.style === 'italic' ? 'i' : '')).toLowerCase().replace(/[^a-z0-9-]+/g, '-') + '.ttf.bin'; files.push([file, f]); fonts.push({ family: inf.family, weight: inf.weight, style: inf.style, file }); }
      if (fonts.length) console.log(`${fonts.length} Stratum2 faces: ${[...new Set(fonts.map(f => f.family))].join(', ')}`); }
    // words: the buy menu's only
    const strings = { names: {}, desc: {} }, en = [path.join(CS2, 'export', 'depot-txt', 'resource', 'csgo_english.txt'), path.join(CS2, 'game', 'game', 'csgo', 'resource', 'csgo_english.txt')].find(existsSync);
    if (!en) console.log('No csgo_english.txt in the extract: the menus keep GD\'s words');
    else { const tok = readTokens(readFileSync(en), [...Object.values(NAME_TOKENS), ...Object.values(DESC_TOKENS)]);
      for (const [id, t] of Object.entries(NAME_TOKENS)) if (tok[t]) strings.names[id] = tok[t];
      for (const [id, t] of Object.entries(DESC_TOKENS)) if (tok[t]) strings.desc[id] = tok[t];
      console.log(`${Object.keys(strings.names).length} names, ${Object.keys(strings.desc).length} descriptions from csgo_english.txt`); }
    if (existsSync(OUT) && readdirSync(OUT).length) { const bak = `${OUT}.bak-${new Date().toISOString().replace(/\D/g, '').slice(0, 12)}`; renameSync(OUT, bak); console.log('Backed up the old folder to ' + bak); }
    const h = createHash('sha1');
    for (const [rel, src] of files) { const b = readFileSync(src), dst = path.join(OUT, rel); mkdirSync(path.dirname(dst), { recursive: true }); h.update(rel).update(b); writeFileSync(dst, b, { flag: 'wx' }); }
    const json = { hash: h.update(JSON.stringify(strings)).digest('hex').slice(0, 12), icons, ui: uiOut, dots, fonts, strings };
    writeFileSync(path.join(OUT, 'buymenu.json'), JSON.stringify(json, null, 1) + '\n', { flag: 'wx' });
    console.log(`${files.length} files (${Object.keys(icons).length} item icons, ${Object.keys(uiOut).length} UI icons${dots ? ', the dots' : ''}${fonts.length ? ', ' + fonts.length + ' fonts' : ''}) -> ${OUT}`);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
// (a tool: imported — e.g. by a test for its tables — it does nothing)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
