// Global Defensive's LAN room: the authoritative match (dist/gd-world.js), HTTP API, server-sent frames, the skins save,
// the asset-pack installer and team voice. Used by `node lan/server.mjs` (web package) and in-process by the desktop app
// (Electron main). It loads no Infra Simulator module.
import http from 'node:http';
import https from 'node:https';
import {selfSigned} from './selfsigned.mjs';
import {readZip} from './zip.mjs';
import {openZip,zipEntryName} from './zip.mjs';import {createWriteStream} from 'node:fs';import {once as gdOnce} from 'node:events';   // (53.0.1, Global Defensive's asset packs: the upload kept on disk, read one entry at a time)
import {readFile,stat,writeFile,rename,mkdir,readdir,mkdtemp,rm} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {randomBytes,createHash} from 'node:crypto';
const here=path.dirname(fileURLToPath(import.meta.url));
// options: { port=8090, bind='0.0.0.0', dataDir, roomCode, hostKey, mapsDir, assetsDir, appDataDir, userDirsBase, keepAliveTimeout, log, error }
//  · dataDir: the room's own files — gd-skins.json (everyone's skins and knives), room-code.txt (the passcode, kept across
//    restarts) and lan-tls.json (the HTTPS twin's self-signed key, made here on first start, never shipped). Default lan/.
//    savePath (a file path, as Infra Simulator's room took it) still works: its folder is the dataDir.
//  · keepAliveTimeout (ms): how long the HTTP servers keep an idle connection (Node's default 5 s when not given).
//  · appDataDir: the desktop app's data folder, whose maps/ and assets/ stand in for a missing <repo>/user-maps and
//    <repo>/user-assets (below). Default (env GD_APP_DIR, else the platform's): only for the plain repo room — no dataDir
//    or savePath given, i.e. `npm start` — never for a room with its own data folder (the tests: they must not read, or
//    write lineups and packs into, the player's real install). false / 'off' turns it off. userDirsBase: the folder whose
//    user-maps / user-assets are the defaults (the repo; a test points it at an empty one).
export async function startRoom(options={}){
const log=options.log||console.log,logError=options.error||console.error;
const project=path.resolve(here,'..');
const root=await stat(path.join(project,'dist','index.html')).then(()=>path.join(project,'dist')).catch(()=>project);
const {ARENA}=await import(pathToFileURL(path.join(root,'facility-layout.js')));
// The room's data folder (see options above).
const dataDir=path.resolve(options.dataDir||(options.savePath?path.dirname(options.savePath):path.join(project,'lan')));await mkdir(dataDir,{recursive:true}).catch(()=>{});
const {combatApply,combatTick,ownedWeapons,poseAmmo,poseMode,isDown}=await import(pathToFileURL(path.join(root,'combat-logic.js')));const {createPoseHistory,rewound}=await import(pathToFileURL(path.join(root,'lag-comp.js')));/* lag compensation: poses kept a second, hits judged where the shooter saw the target */const poseHistory=createPoseHistory();let combatDirty=false,combatRev=0;
// Every combat state that leaves the host carries a rising revision (frames, replies, world snapshots): a client never
// steps back to an older one when a reply and a stream frame cross.
const stampCombat=()=>{const c=world.operations?.game?.combat;if(c)c.rev=++combatRev;};
const {arenaTick,botRoster,epochError,arenaEpochKey,arenaView,shiftClock,skinsLive,NET_PROTOCOL,forgetPending}=await import(pathToFileURL(path.join(root,'arena-logic.js')));
// b12 radar: who is spotted is the host's (gd-radar-spot.js — CS2's radarvisdistance / radarvismaxdot, the host's sight lines), 'sp' on each roster entry.
const {radarSees}=await import(pathToFileURL(path.join(root,'arena-logic.js')));const {createSpotter}=await import(pathToFileURL(path.join(root,'gd-radar-spot.js')));const spotter=createSpotter((ax,ay,az,bx,by,bz,fy,cr)=>radarSees(world.operations.game,ax,ay,az,bx,by,bz,fy,cr));
// Weapon skins (skins.js): not in the arena frame — their own message ('skins': { srev, full?, set }), the whole table on a
// join / reconnect / new match, then only what changed (a player's pick, the picks of a round landing at
// the freeze), never skipped. The CS2 finishes this computer imported (user-assets/skins/skins.json) are the catalogue a
// pick is checked against. Everyone's picks are saved in the room's data folder (gd-skins.json) — at most every 5 s, never
// in a live round — and read back (checked again) at start.
const {setSkinCatalog,setGloveCatalog,takeSkinDelta,fullSkins,skinSave,cleanSkinSave}=await import(pathToFileURL(path.join(root,'skins.js')));
const {userFile:lineupFile,cleanLineup,MAP_ID:LINEUP_MAP}=await import(pathToFileURL(path.join(root,'gd-lineups.js')));/* v53 S2: Global Defensive practice lineups, the player's own (user-assets/lineups/<map>.json) */
const {poseGate,fallCheck,PITCH_GD}=await import(pathToFileURL(path.join(root,'arena-move.js')));const {hostMoveBits}=await import(pathToFileURL(path.join(root,'gd-step-state.js')));const {gaCheck}=await import(pathToFileURL(path.join(root,'gd-agent-anim.js')));const {waterOf,waterLevel}=await import(pathToFileURL(path.join(root,'gd-water.js')));/* (b13 water: CS2's water — a landing in it costs no fall damage) *//* (v53 GUNS final: PITCH_GD — CS2's ±89° look in Global Defensive, the relayed pitches below) */const {hurt:hurtBody}=await import(pathToFileURL(path.join(root,'combat-logic.js')));/* Global Defensive poses: the movement check and fall damage (arena-move.js; the host never runs the movement itself) */
// Global Defensive state frames ('combat'): the combat state, plus — when they changed — the arena (arenaView: map, match,
// lobby, settings, loadouts) and the loadouts, each with its own rising revision (arev, lrev) so a client applies the
// newest of each whichever channel brings it first (a hit's reply can overtake the stream). Never the world snapshot:
// a match action changes only the match.
let arenaRev=0,loadoutRev=0,lastArenaKey='',tickMs=0,tickMsMax=0,tickMsAt=0,tickT0=0;
const {matchStats}=await import(pathToFileURL(path.join(root,'arena-defuse.js')));let msAt=0;
// Defuse match stats (Tab scoreboard, round history, the last round's damage report: arena-defuse.js matchStats): not part of
// the combat state — added as f.ms only on catch-up, for 1.5 s after they change (several frames: one may be skipped) and
// every 3 s. Pages that do not know it ignore it (NET_PROTOCOL unchanged).
const gdFrame=(g,{arena=false,loadout=false}={})=>{const f={...g.combat,sent:Date.now(),tk:tickMs};{const pp=propsFrame(g,arena);if(pp)f.pp=pp;}/* v53 PROPS: the physics props the host moves (gd-props.js: quantised, only those moving; all displaced on a full frame) */const ms=matchStats(g);if(ms&&(arena||f.sent-ms.at<1500||f.sent-msAt>3000)){f.ms=ms;msAt=f.sent;}if(arena){f.arena=arenaView(g);f.arev=++arenaRev;f.lrev=++loadoutRev;}else if(loadout){f.loadout=g.arena?.loadout||{};f.lrev=++loadoutRev;}return f;};   // (the arena carries its loadouts: one lrev for both)
// v53 PROPS (Global Defensive): the host simulates the CS2 maps' physics props (gd-props.js: 64 Hz, knocked by shots,
// knives, HE and bodies; grenades bounce off them) and sends them in its combat frames (pp, above); guests only draw them.
const {propsTick,propsFrame,setPropModels}=await import(pathToFileURL(path.join(root,'gd-props.js')));
const {dropKnockTick}=await import(pathToFileURL(path.join(root,'gd-drop-knock.js')));const {nadeShotTick}=await import(pathToFileURL(path.join(root,'gd-nade-shot.js')));/* b9 */
const {chatRecipients}=await import(pathToFileURL(path.join(root,'gd-radio.js')));const {radioSend,radioTo}=await import(pathToFileURL(path.join(root,'gd-radio-host.js')));const {botChatter,botHeard}=await import(pathToFileURL(path.join(root,'gd-bot-chatter.js')));/* CS2's radio: the host builds every call (text, place, voice take, the shared 1 s voice block) and the bots' chatter */const {locationOf}=await import(pathToFileURL(path.join(root,'gd-radar-art.js')));const {ARENA_MAPS:MAPS,useMapFile,unbuildMapFile}=await import(pathToFileURL(path.join(root,'arena-maps.js')));let builtMap=null;/* (b12 heat review: the map the match is on — the others' builds are let go: arena-maps.js unbuildMapFile) */const {CS_MAP_IDS,FILE_MAP_IDS}=await import(pathToFileURL(path.join(root,'cs-maps','themes.js')));
// Maps from files (Counter-Strike 1.6 .bsp, imported on this computer, never shipped): <mapsDir>/<id>.bsp replaces the
// built-in map <id> (dust2, mirage…). Loaded here for the host's own logic (bots, sites, spawns) and served to every
// player, who loads the same file before entering (dist/user-maps.js).
// `npm start` from a checkout has no user-maps / user-assets of its own (git-ignored; tools/import-* fill them, or only
// the desktop app's folder when the player imported through the app): a missing default then falls back to the desktop
// app's data folder (Electron's userData for "Global Defensive": ~/Library/Application Support/…, %APPDATA%\…,
// ~/.config/…), so the player's imported CS2 maps and looks are found. Said in the log either way. The fallback is then
// also where this room installs packs and uploaded maps: the same folder the app reads, one set of imports.
const gdAppDir=(()=>{const o=options.appDataDir!==undefined?options.appDataDir:options.dataDir||options.savePath?false:process.env.GD_APP_DIR;if(o===false||o==='off'||o==='0')return null;if(o)return path.resolve(String(o));const h=os.homedir(),N='Global Defensive';
  return process.platform==='darwin'?path.join(h,'Library','Application Support',N):process.platform==='win32'?path.join(process.env.APPDATA||path.join(h,'AppData','Roaming'),N):path.join(process.env.XDG_CONFIG_HOME||path.join(h,'.config'),N);})();
const gdIsDir=d=>stat(d).then(s=>s.isDirectory(),()=>false);   // (stat follows a link: a user-maps link to another checkout counts as there)
async function gdUserDir(given,repoName,appName,what){if(given)return path.resolve(given);const own=path.resolve(options.userDirsBase||project,repoName);
  if(gdAppDir&&!await gdIsDir(own)&&await gdIsDir(path.join(gdAppDir,appName))){log(what+': '+path.join(gdAppDir,appName)+' (the desktop app\'s; '+own+' is missing)');return path.join(gdAppDir,appName);}
  if(gdAppDir)log(what+': '+own);return own;}
const mapsDir=await gdUserDir(options.mapsDir||process.env.GD_MAPS_DIR,'user-maps','maps','Map files'),userMaps=new Map();
async function loadMapFile(id,data){useMapFile(id,data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));userMaps.set(id,{id,size:data.length,hash:createHash('sha1').update(data).digest('hex').slice(0,12)});}
for(const f of await readdir(mapsDir).catch(()=>[])){const id=f.replace(/\.bsp$/i,'');if(!f.toLowerCase().endsWith('.bsp')||!FILE_MAP_IDS.includes(id))continue;try{await loadMapFile(id,await readFile(path.join(mapsDir,f)));log('Map from file: '+id+' ('+f+')');}catch(e){logError('Map file '+f+' skipped: '+e.message);}}
// Models from files (Counter-Strike 2 agents, guns, knives, bomb and defuse kit, converted on this computer by
// tools/import-cs2-models.mjs, never shipped): <assetsDir>/manifest.json lists them; served to every player in the room
// (dist/user-assets.js), who then draws them in place of the built-in models.
const assetsDir=await gdUserDir(options.assetsDir||process.env.GD_ASSETS_DIR,'user-assets','assets','Imported models');
const ASSET_MIME={'.bin':'application/octet-stream','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary','.json':'application/json','.ogg':'audio/ogg','.svg':'image/svg+xml','.webp':'image/webp'};   // (.ogg, .svg: CS2's sounds and icons, imported)
// An asset pack (one .zip made by tools/import-cs2-models.mjs: infra-pack.json, assets/…, maps/<id>.bsp) installed in
// one step on any computer: models into assetsDir, maps into mapsDir (each checked and loaded), every player told.
// CS2 gloves ride the same way under gloves-pack/ (import-cs2-models --with-gloves; tools/cs2-gloves/manifest.mjs installGloves:
// gloves/ kept as gloves.bak-…, two backups kept), never through assets/gloves/.
// CS2 finishes ride under skins-pack/ (import-cs2-models --with-skins): unpacked to a temporary folder and installed as the
// import tool installs them (tools/cs2-skins/manifest.mjs installSkins: checked, never written over file by file, the old
// skins/ kept as skins.bak-…, two backups kept); never through assets/skins/ (that would overwrite the installed set).
// (53.0.1) Also the "Infra Simulator Assets" folder zipped whole (Finder → Compress: one top folder, __MACOSX/ and ._
// AppleDouble entries, a READ ME): no infra-pack.json but assets/manifest.json; its one top folder is left out, Finder's
// own files skipped, and its assets/skins/ and assets/gloves/ go through installSkins / installGloves exactly as
// skins-pack/ and gloves-pack/ do (backups kept, never written over file by file). The pack is a file on disk (the upload,
// below), read one entry at a time (lan/zip.mjs openZip: CRC-checked, zip64, zip-bomb and link guards): memory stays
// about the largest file in it, not the pack.
const GD_PACK_JUNK=/(^|\/)(__MACOSX(\/|$)|\._|\.DS_Store$)/,GD_PACK_ROOTS=new Set(['infra-pack.json','assets','maps','skins-pack','gloves-pack']);
// (53.0.1) All or nothing, as v53.0.0 (which unpacked and checked the whole pack before writing): every entry is first
// unpacked and CRC-checked into a staging folder inside assetsDir (.gd-pack-staging-…: the same disk, so each file is
// then moved in place by a rename; a dot folder, never served), the skins and gloves into their temporary folders; only
// when all of them are good do the installed files change. A damaged entry anywhere: refused, nothing installed.
async function installPack(file){const gdZip=await openZip(file);let files=0,maps=0,skins=0,gloves=0,gdSkipped=0,tmp=null,gtmp=null,stage=null;
  try{const gdReal=gdZip.entries.filter(e=>!e.dir&&!GD_PACK_JUNK.test(e.name)),first=gdReal[0]?.name.split('/')[0];
  const top=first&&gdReal[0].name.includes('/')&&!GD_PACK_ROOTS.has(first)&&gdReal.every(e=>e.name.startsWith(first+'/'))?first+'/':'',gdRel=e=>e.name.slice(top.length);   // (Finder: everything in one folder)
  const pack=gdReal.some(e=>gdRel(e)==='infra-pack.json'),folder=!pack&&gdReal.some(e=>gdRel(e)==='assets/manifest.json');
  if(!pack&&!folder)throw new Error('no infra-pack.json in it, nor assets/manifest.json of the Global Defensive assets folder zipped whole (asset packs are made by tools/import-cs2-models.mjs)');
  await mkdir(assetsDir,{recursive:true});stage=await mkdtemp(path.join(assetsDir,'.gd-pack-staging-'));const gdA=path.join(stage,'assets'),gdM=path.join(stage,'maps'),gdPut=new Set(),gdMaps=new Set();
  const gdInto=async(dir,sub,e)=>{const f=path.resolve(dir,sub);if(!f.startsWith(dir+path.sep))return false;await mkdir(path.dirname(f),{recursive:true});await gdZip.extractTo(e,f);return true;};   // (streamed: CRC-checked, through f.part)
  for(const e of gdReal){const name=gdRel(e);let m;if(!zipEntryName(name)||name.split('/').some(x=>x.startsWith('.'))){gdSkipped++;continue;}
    if((m=/^assets\/([a-z0-9][a-z0-9_.\-\/]*)$/i.exec(name))&&!/^(skins|gloves)(\/|\.)/i.test(m[1])&&ASSET_MIME[path.extname(name)]){if(await gdInto(gdA,m[1],e)){gdPut.add(m[1]);files++;}else gdSkipped++;}
    else if((m=(folder?/^assets\/skins\/([a-z0-9][a-z0-9_.\-\/]*)$/i:/^skins-pack\/([a-z0-9][a-z0-9_.\-\/]*)$/i).exec(name)||/^skins-pack\/([a-z0-9][a-z0-9_.\-\/]*)$/i.exec(name))&&ASSET_MIME[path.extname(name)]){tmp??=await mkdtemp(path.join(os.tmpdir(),'gd-skins-pack-'));if(await gdInto(tmp,m[1],e))skins++;else gdSkipped++;}
    else if((m=(folder?/^assets\/gloves\/([a-z0-9][a-z0-9_.\-\/]*)$/i:/^gloves-pack\/([a-z0-9][a-z0-9_.\-\/]*)$/i).exec(name)||/^gloves-pack\/([a-z0-9][a-z0-9_.\-\/]*)$/i.exec(name))&&ASSET_MIME[path.extname(name)]){gtmp??=await mkdtemp(path.join(os.tmpdir(),'gd-gloves-pack-'));if(await gdInto(gtmp,m[1],e))gloves++;else gdSkipped++;}
    else if((m=/^maps\/([a-z0-9]+)\.bsp$/.exec(name))&&FILE_MAP_IDS.includes(m[1])){await gdInto(gdM,m[1]+'.bsp',e);gdMaps.add(m[1]);}
    else gdSkipped++;}
  // The skins and gloves checked as their installers check them (validateManifest), before anything installed changes.
  const gdSk=tmp&&await import(pathToFileURL(path.join(project,'tools','cs2-skins','manifest.mjs'))),gdGl=gtmp&&await import(pathToFileURL(path.join(project,'tools','cs2-gloves','manifest.mjs')));
  for(const [mod,dir] of [[gdSk,tmp],[gdGl,gtmp]])if(mod){const v=mod.validateManifest(dir);if(!v.ok)throw new Error('the baked folder does not pass the check:\n  '+v.errors.join('\n  '));}
  // Every entry unpacked and checked: now the installed set changes (models moved in, maps loaded and written, then the
  // skins and gloves through their installers), in the order v53.0.0 wrote them.
  for(const rel of gdPut){const f=path.join(assetsDir,rel);await mkdir(path.dirname(f),{recursive:true});await rename(path.join(gdA,rel),f);}
  for(const gdId of gdMaps){const data=await readFile(path.join(gdM,gdId+'.bsp'));await loadMapFile(gdId,data);await mkdir(mapsDir,{recursive:true});await writeFile(path.join(mapsDir,gdId+'.bsp'),data);maps++;}
  let skinsNote=null;if(tmp){const r=gdSk.installSkins({assets:assetsDir,from:tmp,log});skinsNote=r.unchanged?'unchanged':'installed';await loadSkinCatalog();}
  let glovesNote=null;if(gtmp){const r=gdGl.installGloves({assets:assetsDir,from:gtmp,log});glovesNote=r.unchanged?'unchanged':'installed';await loadGloveCatalog();}
  return {ok:true,layout:pack?'pack':'folder',files,maps,skins,gloves,skipped:gdSkipped,...(skinsNote?{skinsNote}:{}),...(glovesNote?{glovesNote}:{})};}finally{await gdZip.close().catch(()=>{});for(const d of [stage,tmp,gtmp])if(d)await rm(d,{recursive:true,force:true}).catch(()=>{});}}
// (53.0.1, Global Defensive's asset packs) What a room that quit mid-install left: staging folders in assetsDir (an hour
// old) and uploads in the temporary folder (a day old: another room may be installing one right now).
{const gdOld=async(dir,re,age)=>{for(const f of await readdir(dir).catch(()=>[]))if(re.test(f)){const p=path.join(dir,f),st=await stat(p).catch(()=>null);if(st&&Date.now()-st.mtimeMs>age)await rm(p,{recursive:true,force:true}).catch(()=>{});}};
 await gdOld(assetsDir,/^\.gd-pack-staging-/,3600e3);await gdOld(os.tmpdir(),/^gd-(pack-upload|skins-pack|gloves-pack)-/,86400e3);}
// The CS2 finish catalogue (skins.js setSkinCatalog): read at start and after a pack; none → built-in finishes only.
async function loadSkinCatalog(){const m=await readFile(path.join(assetsDir,'skins','skins.json'),'utf8').then(JSON.parse).catch(()=>null);setSkinCatalog(m);if(m)log('CS2 finishes: '+Object.keys(m.weapons||{}).length+' guns, '+Object.keys(m.knives||{}).length+' knife finishes');}
await loadSkinCatalog();
// The CS2 glove catalogue (skins.js setGloveCatalog: a 'gloves' pick is checked against it): read at start and after a pack.
async function loadGloveCatalog(){const m=await readFile(path.join(assetsDir,'gloves','gloves.json'),'utf8').then(JSON.parse).catch(()=>null);setGloveCatalog(m);if(m)log('CS2 gloves: '+Object.keys(m.types||{}).length+' types, '+Object.keys(m.finishes||{}).length+' finishes');}
await loadGloveCatalog();
// v53 AGENTS H8 (Global Defensive): CS2's hit capsules from the agents' models (tools/import-cs2-sleeves.mjs → manifest
// models.hitboxes; local only) on the host's hit test (combat-logic traceShot → gd-hitboxes.js); none: our own rayBody, as
// before. Every guest reads the same file from this room (cs2-agents.js loadAgents), so its prediction is the host's.
async function loadHitboxes(){const {useHitboxes}=await import(pathToFileURL(path.join(root,'gd-hitboxes.js')));const man=await readFile(path.join(assetsDir,'manifest.json'),'utf8').then(JSON.parse).catch(()=>null),f=man?.models?.agents?man.models.hitboxes?.file:null;/* (v53 AGENTS, Global Defensive: only with CS2's agents drawn — the same rule as every page, cs2-agents.js loadAgents) */
  const m=typeof f==='string'&&/^[a-z0-9][a-z0-9_.\-\/]*\.json$/i.test(f)&&!f.split('/').some(x=>!x||x.startsWith('.'))?await readFile(path.join(assetsDir,f),'utf8').then(JSON.parse).catch(()=>null):null;if(useHitboxes(m))log('CS2 hit boxes: '+m.raw?.ct?.boxes?.length+' capsules, '+Object.keys(m.sides?.ct?.poses||{}).length+' holds ('+Object.values(m.agents||{}).join(', ')+')');}
await loadHitboxes();
// v53 PROPS: CS2's masses and surfaces of the maps' physics props (tools/import-cs2-props.mjs → gd-props/props.json; local
// only); none: gd-props.js's own estimates.
{const m=await readFile(path.join(assetsDir,'gd-props','props.json'),'utf8').then(JSON.parse).catch(()=>null);if(setPropModels(m))log('CS2 physics props: '+Object.keys(m.models).length+' models');}

const {hostActionError,EMOTE_IDS,FACE_IDS,SKIN_IDS,HAT_IDS,OUTFIT_IDS,CARRY_IDS,cleanName}=await import(pathToFileURL(path.join(root,'play-rules.js')));
// Every player's name is their own in the room: a match keys teams, money, loadouts and spawns by name, so two players
// both called "Engineer" (the name cleanName gives a blank one) were one player there (same spot, same team). A taken name
// gets a number: "Engineer 2".
const uniqueName=(n,self=null)=>{const k=v=>String(v).trim().toLowerCase(),taken=v=>[...players.values()].some(q=>q!==self&&k(q.name)===k(v));let out=n,i=2;while(taken(out))out=String(n).slice(0,36)+' '+(i++);return out;};
// The match: Global Defensive's world (gd-world.js: { version, mode 'free' | 'arena', arena, combat }; no facility).
const {createGdWorld}=await import(pathToFileURL(path.join(root,'gd-world.js')));const world=createGdWorld();
// Skins: the save (gd-skins.json, everyone's skins and knives by player name), read back through the host's checks.
const skinsPath=path.join(dataDir,'gd-skins.json');let skinsSig='',skinsSavedAt=0,skinsQueue=Promise.resolve();
try{const r=cleanSkinSave(JSON.parse(await readFile(skinsPath,'utf8')));world.operations.seedArena?.(r);log('Skins and knives of '+new Set([...Object.keys(r.skins),...Object.keys(r.knives)]).size+' players read'+(r.dropped?' ('+r.dropped+' entries not usable, dropped)':''));}catch(e){if(e.code!=='ENOENT')logError('Skins save could not be read:',e.message);}
// (atomic: tmp + rename; at most every 5 s and only when something changed; never in a live round — the host's thread is the match's)
function saveSkins(force=false){const g=world.operations?.game,A=g?.mode==='arena'&&g.arena;if(!A||!force&&(Date.now()-skinsSavedAt<5000||skinsLive(g)))return skinsQueue;skinsSavedAt=Date.now();const sig=(A.srev||0)+'|'+JSON.stringify(A.knives||{});if(sig===skinsSig)return skinsQueue;skinsSig=sig;const data=JSON.stringify(skinSave(A));
  skinsQueue=skinsQueue.then(async()=>{await writeFile(skinsPath+'.tmp',data);await rename(skinsPath+'.tmp',skinsPath);}).catch(e=>logError('Skins save failed:',e.message));return skinsQueue;}
// Out to the pages: a page that has not had this table (a new stream, the first match, a table read from the save) gets
// all of it; the others what changed since the last call. (The table outlives matches — a rematch or the next map sends
// nothing: 10 fully skinned players are ~150 KB.) Each encoded once.
function sendSkins(){const g=world.operations?.game;if(g?.mode!=='arena'||!g.arena)return;const A=g.arena,d=takeSkinDelta(A);A.skins??={};let fj=null,dj=null;
  for(const p of players.values()){if(!p.stream||!streamOk(p,'skins'))continue;if(p.skinsOf!==A.skins){p.skinsOf=A.skins;write(p,'skins',fj??=JSON.stringify(fullSkins(A)));}else if(d)write(p,'skins',dj??=JSON.stringify(d));}}
// World snapshots to pages carry no skins (they come in their own message; up to 140 KB in every snapshot otherwise).
const snapOut=()=>{const b=world.snapshotFor(),A=b.operations?.arena;if(A){delete A.skins;delete A.skinsNext;delete A.skinsDirty;delete A.srev;}return b;};
const players=new Map();let revision=0,actionQueue=Promise.resolve(),mutating=false;const events=[];let port=Number(options.port??8090),host=options.bind||'0.0.0.0';
function lanAddresses(){const out=[];try{for(const list of Object.values(os.networkInterfaces()))for(const i of list??[])if(i.family==='IPv4'&&!i.internal)out.push(i.address+':'+(server?.address()?.port||port));}catch{}return out;}
// The room code is kept in the data folder, so guests can rejoin after a host restart with the same code.
const roomFile=path.join(dataDir,'room-code.txt');let roomCode=options.roomCode||await readFile(roomFile,'utf8').then(x=>x.trim()).catch(()=>'')||randomBytes(3).toString('hex').toUpperCase();if(!options.roomCode)await writeFile(roomFile,roomCode).catch(()=>{});
const hostKey=options.hostKey||randomBytes(24).toString('hex');
let gdPackBusy=false;   // (53.0.1: one Global Defensive asset pack installed at a time)
// Out of a match (the menu, the join pose z 11) a pose stays in the box v53's hall gave it — the same numbers, so nothing
// outside a match is ever read as in the arena (z < ARENA.maxZ).
const LOBBY={minX:-44,maxX:164,minZ:-28,maxZ:190};
const loopback=req=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
const RATE={'/api/pose':45,'/api/combat':60,'/api/voice':60};   // requests a second per player (below: the rest 35)
const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
const roster=()=>[...players.values()].map(p=>({id:p.id,name:p.name,role:p.role,color:p.color,slot:[0x6bd9ff,0xffc875,0xaf98ff,0x82e5aa,0xff879e,0xe2e779,0x7ca1ff,0xc5a27d,0x94d8d3,0xe19df5,0xe2b7a5,0xb4c4d4].indexOf(p.color),pose:p.pose,...(p.ready?{readyMap:p.ready.bad?'':p.ready.map}:{}),...(loadingMap(p)?{loading:true}:{})})).concat(botRoster(world.operations?.game||{}));   // arena bots appear as players · loading: still on another map (/api/arena-ready)
const loadingMap=p=>{const g=world.operations?.game;return !!p.ready&&g?.mode==='arena'&&!!g.arena&&(p.ready.map!==g.arena.map||!!p.ready.bad);};
// Backpressure (one ordered stream per player): positions ('players') and combat states ('combat') are superseded by the
// next one, so a player who is behind skips them instead of being sent seconds of stale frames — and gets the whole
// current state once it has caught up (on the tick). Behind: more than 128 KB of state frames sent that the page has not
// read yet — it says how much it has read on every request (X-Gd-Seen; the operating system's socket buffers hold
// hundreds of KB, so the server's own queue alone shows a stall far too late) — or 128 KB unsent here. World snapshots,
// chat, voice and comms are never skipped; a stream 1 MB behind here is cut (the page reconnects and rejoins).
const BEHIND=131072,CUT=1048576,SKIPPABLE=new Set(['players','combat']),COUNTED=new Set(['players','combat','world']);
// (the backlog its last request showed; and, when it has said nothing for 1.2 s — a page says at least every 0.5 s
// (multiplayer.js: /api/seen when it has nothing else to send) — everything sent since: a page cut off by a Wi-Fi stall
// stops getting stale frames while the stall lasts. A page that never says — tests, older pages — and every page outside
// Global Defensive (it only says so in a match) are judged by the queue here only.)
const lagOf=p=>p.acks&&world.operations?.game?.mode==='arena'?Math.max(p.ackLag||0,Date.now()-(p.ackAt||0)>1200?(p.sentBytes||0)-(p.seenBytes||0):0):0;
// (in a match only: out of one — the menu — the 2 MB cut, nothing skipped.)
function streamOk(p,type){const n=p.stream.writableLength,gd=world.operations?.game?.mode==='arena';if(n>(gd?CUT:2000000)){p.stream.destroy();p.stream=null;return false;}if(gd&&SKIPPABLE.has(type)&&(n>BEHIND||lagOf(p)>BEHIND)){p.behind=true;return false;}return true;}
function write(p,type,json){p.stream.write(`event: ${type}\ndata: ${json}\n\n`);if(COUNTED.has(type))p.sentBytes=(p.sentBytes||0)+json.length;}
function send(p,type,data){if(!p.stream||!streamOk(p,type))return;write(p,type,JSON.stringify(data));}
function broadcast(type,data){let json=null;for(const p of players.values()){if(!p.stream||!streamOk(p,type))continue;write(p,type,json??=JSON.stringify(data));}}   // (encoded once, for everyone)
function worldEvent(message){events.unshift(message);events.length=Math.min(events.length,8);stampCombat();broadcast('world',{revision,world:snapOut(),events,arev:arenaRev,lrev:loadoutRev});}   // (a match started or left: everyone gets the world, encoded once)
function remove(id){const p=players.get(id);if(!p)return;poseHistory.forget(id);p.stream?.end();players.delete(id);broadcast('players',roster());}
// b13: a person who left (Leave — the page's pagehide beacon too — or gone: the tick's sweep) and is not back within 10 s
// loses the team move waiting for the next round (arena-logic.js forgetPending; CS2: a disconnect drops a queued team
// change). Back within 10 s under the same name keeps it: the host's own reloaded page (it sends Leave and joins again
// by itself in ~1–3 s), a dropped network the client rejoins on its own; a guest's reloaded page lands on the menu and
// keeps it only if it joins again within the 10 s (GD's own grace, OURS — the room's existing "stream closed" window).
const leftNames=new Map();function left(id){const p=players.get(id);if(p)leftNames.set(String(p.name).trim().toLowerCase(),Date.now());remove(id);}
function forgetLeft(now){if(!leftNames.size)return;for(const [n,t] of leftNames){if([...players.values()].some(q=>String(q.name).trim().toLowerCase()===n)){leftNames.delete(n);continue;}if(now-t>10000){leftNames.delete(n);if(forgetPending(world.operations?.game,n))combatDirty=true;}}}
async function body(req){let length=0,chunks=[];for await(const chunk of req){length+=chunk.length;if(length>32768)throw new Error('Request too large');chunks.push(chunk);}return JSON.parse(Buffer.concat(chunks).toString()||'{}');}
const handler=async(req,res)=>{try{
 const url=new URL(req.url,'http://'+req.headers.host);if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host&&req.headers.origin!=='https://'+req.headers.host){/* another computer's Join form (gd-menu.js) asks what this is before it goes there: only the ids, readable from any page — never the passcode, the key or the addresses */if(url.pathname==='/api/room'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*'});res.end(JSON.stringify({protocol:'gd-lan-v1',gd:NET_PROTOCOL,app:'global-defensive'}));return;}json(res,403,{error:'Use this server address directly'});return;}
 // Maps from files: the list, the files, and (the host) adding one.
 if(url.pathname==='/api/user-maps'&&req.method==='GET'){json(res,200,{maps:[...userMaps.values()]});return;}
 if(url.pathname==='/api/user-assets/pack'&&req.method==='POST'){const p=players.get(req.headers['x-player-token']);if(!(p?.isHost||(!p&&loopback(req)))){json(res,403,{error:'Only the host adds models and maps'});return;}
   /* (53.0.1, Global Defensive's asset packs: the upload streams to a temporary file — never one Buffer: the desktop app's V8
      cannot allocate 2.3 GB — removed whatever happens; one pack at a time. 16 GB at most (1.9.5: was 3.5 GB — the full pack with CS2's finishes and gloves is 4.7 GB and was refused; the reader is zip64 and streams entry by entry, lan/zip.mjs). Before: a plain zip addresses 4 GB, the
      v53.0.0 folder zipped is 2.3 GB.) */
   const gdPackMax=16384*1048576;if(Number(req.headers['content-length'])>gdPackMax){json(res,413,{error:'Asset pack too large (16 GB at most)'});return;}
   if(gdPackBusy){json(res,409,{error:'Another asset pack is being installed'});return;}gdPackBusy=true;let gdUp=null,gdReply=null;   /* (the reply sent once the temporary file is gone) */
   try{gdUp=await mkdtemp(path.join(os.tmpdir(),'gd-pack-upload-'));const file=path.join(gdUp,'pack.zip'),ws=createWriteStream(file);let n=0,over=false,werr=null;ws.on('error',e=>{werr=e;});
     try{for await(const c of req){n+=c.length;if(n>gdPackMax){over=true;break;}if(werr)break;if(!ws.write(c))await gdOnce(ws,'drain').catch(()=>{});}}finally{await new Promise(ok=>{if(ws.destroyed)ok();else{ws.once('close',ok);ws.end();}});}
     if(over)gdReply=[413,{error:'Asset pack too large (16 GB at most)'}];else if(werr)gdReply=[500,{error:'The asset pack could not be saved on this computer: '+werr.message+' (Global Defensive needs twice its size free)'}];
   else try{const r=await installPack(file);broadcast('user-maps',{maps:[...userMaps.values()]});loadHitboxes().catch(()=>{});/* (v53 AGENTS: a pack may bring CS2's hit boxes for Global Defensive's host hit test) */broadcast('user-assets',{});log('Asset pack installed: '+r.files+' model files, '+r.maps+' maps'+(r.skinsNote?', CS2 finishes '+r.skinsNote:'')+(r.glovesNote?', CS2 gloves '+r.glovesNote:''));gdReply=[200,r];}catch(e){gdReply=[400,{error:'Not a usable asset pack: '+e.message}];}}finally{if(gdUp)await rm(gdUp,{recursive:true,force:true}).catch(()=>{});gdPackBusy=false;}if(gdReply)json(res,...gdReply);return;}
 /* v53 S2 — Global Defensive practice lineups saved on this computer (gd-lineups.js): GET /api/lineups/<map> → { map, lineups };
    POST { add: lineup } / { remove: id } (the host's page or this computer only — the file is on the host's disk), the
    file rewritten whole through a temporary one (never half-written), at most MAX_USER a map. Not cached. */
 { const m=/^\/api\/lineups\/([a-z0-9_]{1,24})$/.exec(url.pathname); if(m&&LINEUP_MAP.test(m[1])&&(req.method==='GET'||req.method==='POST')){const file=path.join(assetsDir,'lineups',m[1]+'.json'),cur=await readFile(file,'utf8').then(t=>lineupFile(m[1],JSON.parse(t)?.lineups)).catch(()=>lineupFile(m[1],[]));
   if(req.method==='GET'){res.setHeader('Cache-Control','no-store');json(res,200,cur);return;}
   const p=players.get(req.headers['x-player-token']);if(!(p?.isHost||(!p&&loopback(req)))){json(res,403,{error:'Lineups are kept on the host\'s computer: only the host saves them'});return;}
   let b;try{b=await body(req);}catch{json(res,400,{error:'Bad lineup'});return;}
   let list=cur.lineups;if(b?.remove){list=list.filter(l=>l.id!==String(b.remove));}if(b?.add){const c=cleanLineup({...b.add,user:true},m[1]);if(!c){json(res,400,{error:'Not a lineup (a getpos line, a grenade)'});return;}list=list.filter(l=>l.id!==c.id);list.push(c);}
   const out=lineupFile(m[1],list);await mkdir(path.dirname(file),{recursive:true});const tmpF=file+'.'+randomBytes(4).toString('hex')+'.tmp';await writeFile(tmpF,JSON.stringify(out,null,1));await rename(tmpF,file);json(res,200,out);return;} }
 if(url.pathname==='/api/user-assets'&&req.method==='GET'){json(res,200,await readFile(path.join(assetsDir,'manifest.json'),'utf8').then(JSON.parse).catch(()=>({models:{}})));return;}
 if(url.pathname.startsWith('/user-assets/')&&req.method==='GET'){const rel=decodeURIComponent(url.pathname.slice(13)),file=path.resolve(assetsDir,rel),mime=ASSET_MIME[path.extname(file)];
   if(!/^[a-z0-9][a-z0-9_.\-\/]*$/i.test(rel)||rel.split('/').some(x=>!x||x.startsWith('.'))||!file.startsWith(assetsDir+path.sep)||!mime){res.writeHead(403);res.end();return;}
   const data=await readFile(file).catch(()=>null);if(!data){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':mime,'Content-Length':data.length,'Cache-Control':'max-age=31536000, immutable','X-Content-Type-Options':'nosniff',...(mime==='image/svg+xml'?{'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'"}:{})});res.end(data);return;}   /* (an SVG opened on its own runs no script) */
 { const m=/^\/user-maps\/([a-z0-9]+)\.bsp$/.exec(url.pathname); if(m&&req.method==='GET'){if(!userMaps.has(m[1])){json(res,404,{error:'No such map file'});return;}const data=await readFile(path.join(mapsDir,m[1]+'.bsp'));res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':data.length,'Cache-Control':'max-age=31536000, immutable'});res.end(data);return;} }
 { const m=/^\/api\/user-maps\/([a-z0-9]+)$/.exec(url.pathname); if(m&&req.method==='POST'){const p=players.get(req.headers['x-player-token']);if(!(p?.isHost||(!p&&loopback(req)))){json(res,403,{error:'Only the host adds maps'});return;}if(!FILE_MAP_IDS.includes(m[1])){json(res,400,{error:'Unknown map: '+m[1]});return;}
   const chunks=[];let n=0;for await(const c of req){n+=c.length;if(n>1024*1048576)throw new Error('Map file too large');/* Source maps carry their textures and models: CS:GO ports run to 600 MB */chunks.push(c);}const data=Buffer.concat(chunks);
   try{await loadMapFile(m[1],data);}catch(e){json(res,400,{error:'Not a usable Counter-Strike 1.6 map: '+e.message});return;}
   await mkdir(mapsDir,{recursive:true});await writeFile(path.join(mapsDir,m[1]+'.bsp'),data);broadcast('user-maps',{maps:[...userMaps.values()]});json(res,200,{ok:true,...userMaps.get(m[1])});return;} }
 if(url.pathname==='/api/room'&&req.method==='GET'){const localHost=loopback(req)&&![...players.values()].some(p=>p.isHost);json(res,200,{protocol:'gd-lan-v1',gd:NET_PROTOCOL,app:'global-defensive',name:[...players.values()].find(p=>p.isHost)?.name||'',mode:world.operations?.game?.mode||'',hosting:host!=='127.0.0.1',locked:true,players:players.size,maxPlayers:12,localHost,...localHost?{roomCode,hostKey}:{},...loopback(req)?{addresses:lanAddresses(),securePort}:{}/* (the addresses friends type: for this computer's pages always — the host's GD lobby shows them after it joined; never the key) */});return;}
 if(url.pathname==='/api/players-check'&&req.method==='GET'){json(res,players.has(url.searchParams.get('token'))?200:401,{ok:players.has(url.searchParams.get('token'))});return;}
 if(url.pathname==='/api/join'&&req.method==='POST'){const data=await body(req);/* the passcode first: a wrong one never frees anybody's seat (below) */if(data.code!==roomCode){json(res,403,{error:'Incorrect passcode. Ask the host.'});return;}if(data.hostKey&&data.hostKey!==hostKey){json(res,403,{error:'Incorrect host key. Guests should leave it empty.'});return;}{const want=cleanName(data.name).trim().toLowerCase(),asHost=typeof data.hostKey==='string'&&data.hostKey===hostKey;for(const q of [...players.values()])if(String(q.name).trim().toLowerCase()===want&&(!q.isHost||asHost)&&(!q.stream||Date.now()-q.seen>3000))remove(q.token);}/* the same name back from a reloaded page: its old seat goes (it is the same person: its stream closed, or it went quiet). A guest typing the host's name never takes the host's seat. */if(players.size>=12){json(res,409,{error:'Room full (12/12).'});return;}const isHost=typeof data.hostKey==='string'&&data.hostKey===hostKey;if(data.hostKey&&!isHost){json(res,403,{error:'Incorrect host key. Guests should leave it empty.'});return;}if(isHost&&[...players.values()].some(p=>p.isHost)){json(res,409,{error:'The host is already connected.'});return;}const token=randomBytes(16).toString('hex'),id=randomBytes(8).toString('hex'),used=new Set([...players.values()].map(p=>p.color)),color=[0x6bd9ff,0xffc875,0xaf98ff,0x82e5aa,0xff879e,0xe2e779,0x7ca1ff,0xc5a27d,0x94d8d3,0xe19df5,0xe2b7a5,0xb4c4d4].find(c=>!used.has(c));const p={id,token,isHost,role:'field',name:uniqueName(cleanName(data.name)),color,pose:{x:-3+players.size*2,y:9.7,z:11,yaw:0,crouched:false,active:false},seen:Date.now(),stream:null,count:0,window:Date.now()};players.set(token,p);json(res,200,{id,token,isHost,name:p.name,gd:NET_PROTOCOL,revision,arev:arenaRev,lrev:loadoutRev,world:snapOut(),players:roster(),events});broadcast('players',roster());return;}
 if(url.pathname.startsWith('/api/')){const id=req.headers['x-player-token']||url.searchParams.get('token'),p=players.get(id);if(!p){json(res,401,{error:'Join the room first.'});return;}p.seen=Date.now();{const h=req.headers['x-gd-seen'],s=+h;if(h!==undefined&&s>=0&&s<=(p.sentBytes||0)){p.acks=true;p.ackAt=Date.now();p.seenBytes=Math.max(p.seenBytes||0,s);p.ackLag=(p.sentBytes||0)-p.seenBytes;}}/* how much of its stream the page has read (backpressure: streamOk) */{/* Requests per second, per player and per kind: one budget for everything (35) was spent by a Global Defensive
   player's own 30 poses a second plus the hits of a spray, a quick buy or voice set-up — and the refusals lost hits. Poses
   come one at a time (≤30/s; 45 leaves room for a burst after a stall), hits one per target per shot (the fastest CS2 gun
   ≈17 shots/s, a wallbang 2 targets: 60), voice signalling a burst per team mate (60); the rest 35 as before. */
   const kind=RATE[url.pathname]?url.pathname:'other',w=(p.rl??={})[kind]??={at:0,n:0},t=Date.now();if(t-w.at>1000){w.at=t;w.n=0;}if(++w.n>(RATE[kind]||35)){json(res,429,{error:'Too many updates',retryMs:Math.max(0,1000-(t-w.at))});return;}}
 if(url.pathname==='/api/seen'&&req.method==='POST'){json(res,200,{ok:true});return;}   // (only its X-Gd-Seen matters: a quiet page saying how far it has read)
 if(url.pathname==='/api/events'&&req.method==='GET'){p.stream?.end();res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive','X-Accel-Buffering':'no'});res.write(': connected\n\n');p.stream=res;p.streamed=true;p.closedAt=0;p.behind=false;p.sentBytes=0;p.seenBytes=0;p.ackLag=0;/* (a new stream: the page counts what it reads from 0 again) */send(p,'players',roster());send(p,'world',{revision,world:snapOut(),events,arev:arenaRev,lrev:loadoutRev});if(world.operations?.game?.mode==='arena'){stampCombat();send(p,'combat',gdFrame(world.operations.game,{arena:true}));p.skinsOf=null;sendSkins();/* (the whole skins table: this stream has none yet) */}/* (a reconnect: the match as it is now — GD changes no longer move the world revision) */res.on('close',()=>{if(p.stream===res){p.stream=null;p.closedAt=Date.now();}});return;}
 // Team voice signalling (WebRTC offer / answer / ICE), relayed only between current team mates; the audio itself
 // goes peer to peer and never through the room or the game state.
 if(url.pathname==='/api/voice'&&req.method==='POST'){const d=await body(req),q=players.get([...players.keys()].find(t=>players.get(t).id===d.to));const sig=d.signal;if(!q||q===p){json(res,404,{error:'No such player'});return;}
   if(!sig||typeof sig!=='object'||JSON.stringify(sig).length>16000){json(res,400,{error:'Bad voice message'});return;}const a=voiceTeam(p.name),b=voiceTeam(q.name);if(sig.type!=='bye'&&(!a||a!==b)){json(res,403,{error:'Voice is team only'});return;}
   send(q,'voice',{from:p.id,signal:sig});json(res,200,{ok:true});return;}
 // b12 radar — CS2's player ping (player_ping, mouse3): a mark where the sender's crosshair meets the map, shown to his
 // side (alive or dead) and spectators, in the world and on the radar, with UI.PlayerPing. CS2's token rule (WEB:
 // player_ping_token_cooldown 20, 5 tokens): five pings, each token back 20 s after it was spent. Alive players only
 // (OURS), on their side's channel only: the enemy never gets it.
 if(url.pathname==='/api/gdping'&&req.method==='POST'){const d=await body(req),g=world.operations?.game,D=g?.combat?.d,k=vkey(p.name),team=D?.teams?.[k]||null,now=Date.now();
   if(g?.mode!=='arena'||(team!=='t'&&team!=='ct')){json(res,409,{error:'Pings work in a Global Defensive match'});return;}
   if((g.combat?.down?.[k]?.until||0)>now){json(res,409,{error:'Dead players cannot ping'});return;}
   const x=+d.x,y=+d.y,z=+d.z;if(![x,y,z].every(Number.isFinite)||(p.pose&&Math.hypot(x-p.pose.x,z-p.pose.z)>4000)){json(res,400,{error:'Bad ping'});return;}
   p.pingTok=(p.pingTok||[]).filter(t=>now-t<20000);if(p.pingTok.length>=5){json(res,429,{error:'No ping tokens',retry:20000-(now-p.pingTok[0])});return;}p.pingTok.push(now);
   const msg={from:p.id,name:p.name,k,team,x:+x.toFixed(2),y:+y.toFixed(2),z:+z.toFixed(2),at:now,n:(p.pingN=(p.pingN||0)+1)};
   for(const q of players.values()){const qt=D.teams?.[vkey(q.name)]||null;if(qt===team||qt==='spec'||q===p)send(q,'gdping',msg);}
   json(res,200,{ok:true,tokens:5-p.pingTok.length});return;}
 // Global Defensive comms: all / team chat and CS2's radio. The room decides who reads it (gd-radio.js), builds radio
 // lines itself (no free text: gd-radio-host.js — a classic command or a chat-wheel option, CS2's text, the sender's
 // callout, the voice line's take under the shared 1 s block), and rate-limits (chat 0.7 s; radio 1.5 s and 60 a round).
 // A radio call reaches the sender's team (alive or dead) and spectators ([CT] / [T] before it); never the enemy.
 if(url.pathname==='/api/comms'&&req.method==='POST'){const d=await body(req),g=world.operations?.game;if(g?.mode!=='arena'){json(res,409,{error:'Comms work in Global Defensive'});return;}
   const k=vkey(p.name),D=g.combat?.d,team=D?.teams?.[k]||null,down=(g.combat?.down?.[k]?.until||0)>Date.now(),live=!!D&&['live','planted'].includes(D.round?.phase),deadOrSpec=down||team==='spec';
   const kind=d.kind==='radio'?'radio':'say',gap=700;
   if(kind==='radio'){const M=MAPS[g.arena?.map],now=Date.now(),callout=(M&&p.pose?locationOf(M,p.pose.x-ARENA.cx,p.pose.z-ARENA.cz,Number.isFinite(p.pose.y)?p.pose.y-9.7/* eye → feet */:undefined):'')||String(d.callout||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,32)/* (the place names are the radar's, loaded on the players' computers: the sender's own, when the room has none) */;let msg;
     try{msg=radioSend(g,{name:p.name,pose:p.pose,from:p.id},d,now,{callout,site:id=>{const s=M?.sites?.[id];return s?{x:+(ARENA.cx+s[0]).toFixed(1),z:+(ARENA.cz+s[1]).toFixed(1)}:null;},bombAt:()=>{const r=D?.round;if(r?.planted)return{x:+r.planted.x.toFixed(1),z:+r.planted.z.toFixed(1)};const it=(g.combat?.ground||[]).find(x=>x.item==='c4');return it?{x:+it.x.toFixed(1),z:+it.z.toFixed(1)}:null;}});}
     catch(e){json(res,e.status||400,{error:e.message});return;}
     radioOut(msg);botHeard(g,msg,now);json(res,200,{ok:true,vo:msg.vo});return;}
   if(Date.now()-(p.lastComms?.[kind]||0)<gap){json(res,429,{error:'Wait a moment before sending again'});return;}
   const toTeam=!!d.team&&!!team;let text='',ping=null;{text=String(d.text||'').replace(/\s+/g,' ').trim().slice(0,120);if(!text){json(res,400,{error:'Type a message'});return;}}
   const M=MAPS[g.arena?.map],callout=M&&p.pose?locationOf(M,p.pose.x-ARENA.cx,p.pose.z-ARENA.cz,Number.isFinite(p.pose.y)?p.pose.y-9.7/* eye → feet */:undefined):'';(p.lastComms??={})[kind]=Date.now();
   const msg={from:p.id,name:p.name,team,kind,toTeam:kind==='radio'?true:toTeam,text,callout,ping,dead:deadOrSpec,at:Date.now()};
   for(const q of players.values()){const qk=vkey(q.name),qd=(g.combat?.down?.[qk]?.until||0)>Date.now(),qt=D?.teams?.[qk]||null;if(chatRecipients({team,toTeam:msg.toTeam,deadOrSpec,live},{team:qt,deadOrSpec:qd||qt==='spec'}))send(q,'comms',msg);}
   json(res,200,{ok:true});return;}
 if(url.pathname==='/api/name'&&req.method==='POST'){const d=await body(req);p.name=uniqueName(cleanName(d.name),p);broadcast('players',roster());json(res,200,{ok:true,name:p.name});return;}
 // Global Defensive readiness: a client says which map it has loaded and entered (after any map change, the next match on
 // another map, or joining). Until it names the host's map it is `loading` (roster): not in the match — not spawned,
 // shot, counted alive or given the bomb — instead of standing at its old map's coordinates in the new one. A map from a
 // file must be the host's own file (size and hash), or it is fetched again. Clients that never say (tests, older
 // pages) are judged by their pose, as before.
 if(url.pathname==='/api/arena-ready'&&req.method==='POST'){const d=await body(req),g=world.operations?.game;if(g?.mode!=='arena'||!g.arena){json(res,409,{error:'No match running'});return;}const id=String(d.map||'').slice(0,40);
   const file=userMaps.get(id),bad=file?d.hash!==file.hash||(Number.isFinite(d.size)&&d.size!==file.size):!!d.hash;p.ready={map:id,bad,at:Date.now()};pushRoster();   // (kept either way: what this client has — another map or a wrong file is `loading`)
   if(id!==g.arena.map){json(res,409,{error:'The host is on another map now',map:g.arena.map});return;}
   if(bad){json(res,409,{error:file?'Your copy of this map is not the host’s · loading it again':'The host plays the built-in version of this map',refetch:true,map:id,...(file?{hash:file.hash,size:file.size}:{})});return;}
   json(res,200,{ok:true,map:id,match:g.arena.match});return;}
 if(url.pathname==='/api/pose'&&req.method==='POST'){const d=await body(req),v=d.pose;if(!v||!['x','y','z','yaw'].every(k=>Number.isFinite(v[k]))){json(res,400,{error:'Invalid pose'});return;}const inArena=world.operations?.game?.mode==='arena'&&v.z<ARENA.maxZ,was=p.pose,deadBody=inArena&&was&&was.z<ARENA.maxZ&&isDown(world.operations.game,p.name);p.pose={t:Date.now(),ct:Number.isFinite(v.ct)?Math.round(v.ct*10)/10:null/* (b15 movefeel: kept to 0.1 ms — the sender's frame moment; whole ms put ±0.5 ms into 33 ms gaps) */,x:inArena?Math.max(ARENA.minX+1,Math.min(ARENA.maxX-1,v.x)):Math.max(LOBBY.minX+1,Math.min(LOBBY.maxX-1,v.x)),y:Math.max(1,Math.min(inArena?260:80,v.y)),z:inArena?Math.max(ARENA.minZ+1,Math.min(ARENA.maxZ-1,v.z)):Math.max(LOBBY.minZ+1,Math.min(LOBBY.maxZ-1,v.z)),yaw:v.yaw%(Math.PI*2),crouched:!!v.crouched,...(v.fl===1&&inArena?{fl:1}:{}),...(v.nv===1&&inArena?{nv:1}:{})/* (1.9.7: the goggles on — gd-radar-spot.js) *//* (GD 1.9.6 Night Defuse: the flashlight on — others draw its beam; the host's bots read it: arena-logic.js) */,active:!!v.active,laptop:!!v.laptop,face:FACE_IDS.includes(v.face)?v.face:'cute',skin:SKIN_IDS.includes(v.skin)?v.skin:'yellow',hat:HAT_IDS.includes(v.hat)?v.hat:'cap',outfit:OUTFIT_IDS.includes(v.outfit)?v.outfit:'bands',carry:CARRY_IDS.includes(v.carry)?v.carry:null,point:!!v.point,gun:!!v.gun&&ownedWeapons(world.operations?.game||{},p.name).length>0,weapon:(()=>{/* the arena loadout (+ knife) in a match, none outside one */const own=ownedWeapons(world.operations?.game||{},p.name);return own.includes(v.weapon)?v.weapon:own[0]||null;})(),shot:{n:Number.isInteger(v.shot?.n)?v.shot.n%1e9:0,pitch:Number.isFinite(v.shot?.pitch)?Math.max(-(inArena?PITCH_GD:1.5),Math.min(inArena?PITCH_GD:1.5,v.shot.pitch)):0/* (v53 GUNS final: GD's ±89°) */,r:Number.isInteger(v.shot?.r)?v.shot.r%1e9:0,.../* Global Defensive: the newest shot's raw pitch (sp; pitch stays the live look: flash facing, spectating) and yaw, aim punch (°), inaccuracy and scope — others draw its bullets (weapons.js shotDirs) — and the guns that fired (w) and reloaded (rw) last: the ammo is charged to those (combat-logic poseAmmo) */(inArena?(()=>{const s=v.shot||{},own=ownedWeapons(world.operations.game,p.name);return {sp:Number.isFinite(s.sp)?Math.max(-(inArena?PITCH_GD:1.5),Math.min(inArena?PITCH_GD:1.5,s.sp)):undefined,yaw:Number.isFinite(s.yaw)?s.yaw%(Math.PI*2):undefined,pu:Array.isArray(s.pu)&&s.pu.length===2&&s.pu.every(Number.isFinite)?s.pu.map(x=>Math.max(-45,Math.min(45,x))):undefined,ia:Number.isFinite(s.ia)?Math.max(0,Math.min(1,s.ia)):undefined,sc:s.sc?1:0,wm:s.wm===0||s.wm===1?s.wm:undefined/* (1.9.2 ITEM 10: the mode the client asks for the gun in its hands — burst / silencer; the host's own afterwards: combat-logic poseMode) */,w:own.includes(s.w)?s.w:undefined,rw:own.includes(s.rw)?s.rw:undefined,k:Number.isInteger(s.k)?s.k%1e9:undefined,ka:s.ka?1:0,kr:s.kr?1:0/* (b12 knife: the knife's swings numbered, the newest one's attack (1 a stab) and whether it met anything — others see the swing and hear a miss's whoosh, multiplayer.js) */,rs:Number.isInteger(s.rs)?s.rs%1e9:undefined/* (v53 RELOAD, Global Defensive: the reload-start number — the host stamps it on its clock, combat-logic takeReload; others start their view of the reload then) */,o:Array.isArray(s.o)&&s.o.length===3&&s.o.every(Number.isFinite)&&Math.abs(s.o[0]-v.x)<20&&Math.abs(s.o[1]-v.y)<20&&Math.abs(s.o[2]-v.z)<20?[Math.round(s.o[0]*1e3)/1e3,Math.round(s.o[1]*1e3)/1e3,Math.round(s.o[2]*1e3)/1e3]:undefined/* (v53 DETAILS, open-B#19: the eye the newest shot left from — others trace its impacts from there, not from this pose; within 20 units of it) */};})():{})},emote:{id:EMOTE_IDS.includes(v.emote?.id)?v.emote.id:null,n:Number.isInteger(v.emote?.n)?v.emote.n%1e9:0},ping:Number.isFinite(v.ping)?Math.max(0,Math.min(9999,Math.round(v.ping))):null,fy:inArena&&Number.isFinite(v.fy)?Math.max(0,Math.min(260,v.fy)):undefined,ga:inArena?gaCheck(v.ga)||undefined:undefined/* (1.9.2 ITEM 14: the body's animation state — its cycle's phase, velocity (capped), legs' yaw (±45°): drawn and hit with, gd-agent-anim.js; kept in the pose history, lag-comp.js) */};if(inArena&&isDown(world.operations.game,p.name))p.pose.dn=1;/* (1.9.4 AGENTS round 6: the host's mark on a down player's poses — every page keeps his body down until his new life's first pose is drawn, and the pose history (lag-comp.js) tells the last life's poses from the new one's) */if(deadBody){p.pose.mv=0;p.pose.lc=was.lc;/* (1.9.2: a body makes no movement sound) */p.pose.x=was.x;p.pose.y=was.y;p.pose.z=was.z;p.pose.crouched=was.crouched;p.pose.fy=was.fy;p.pose.ey=was.ey;p.pose.ga=undefined;}
   /* Global Defensive: the feet (fy) — what team mates stand on and the hit boxes stand at — kept with the eye's height over
      them (ey: a rewound pose for a hit, lag-comp.js, carries it with its own y); a movement faster than anyone can (spawns
      and the client's own teleports excepted: arena-move.js poseGate) keeps the last spot; a hard landing after a drop the
      host saw costs CS2's fall damage (arena-move.js fallCheck) */
   else if(inArena){const G=world.operations.game,now=Date.now();if(Number.isFinite(p.pose.fy)){const e=Math.max(3,Math.min(15,p.pose.y-p.pose.fy));p.pose.ey=e;p.pose.fy=Math.max(0,p.pose.y-e);}if(!poseGate(p.moveGate??={},p.pose.x,p.pose.z,p.pose.ct,now,G.combat?.spawnTo?.[vkey(p.name)],Number.isInteger(v.tp)?v.tp:0)){p.pose.x=p.moveGate.x;p.pose.z=p.moveGate.z;}const fd=fallCheck(p.fall??={},v.land,p.pose.fy,now,v.land&&Number.isFinite(p.pose.fy)&&waterLevel(waterOf(MAPS[G.arena?.map]),p.pose.x,p.pose.fy,p.pose.z)>0);if(fd>0&&G.combat&&!isDown(G,p.name)){hurtBody(G,p.name,p.name,{id:'fall',name:'Fall'},fd,'legs',now);combatDirty=true;}/* Global Defensive 1.9.2 (silent walk): the mover's state bits (moving, walking, ducked, on the ground, landed, on a ladder) checked against the path the host saw — a walk or crouch faster than 190 HU/s (a walk along a wall reaches 184) for over 0.4 s, or a flight that never comes down, is heard (gd-step-state.js hostMoveBits); landings counted (lc) so none is lost between two rosters. Everyone's footsteps, landings and rungs come from these (multiplayer.js), as CS2's server plays every footstep (mp_footsteps_serverside 1). */const ms=p.mvSt??={};if(ms.tp!==v.tp){ms.q=[];ms.tp=v.tp;}/* (a teleport is no run) */p.pose.mv=hostMoveBits(ms,v.mv,p.pose.x,p.pose.z,p.pose.fy,p.pose.ct,now,p.pose.crouched);p.pose.lc=ms.lc||0;}/* the dead lie where they fell: whatever their camera does while they watch, their body never walks (no ghosts) — back with the next life's spawn */poseHistory.record(p.id,Number.isFinite(p.pose.ct)?p.pose.ct:p.pose.t,p.pose);/* Global Defensive ammo: shots and reloads numbered in the pose (combat-logic.js poseAmmo). */if(world.operations?.game?.mode==='arena'&&poseAmmo(world.operations.game,p.name,p.pose.shot,p.pose.weapon))combatDirty=true;/* 1.9.2 ITEM 10: the burst / silencer mode asked for — taken on the host's clock; the pose then carries the host's mode (everyone hears and sees that) */if(world.operations?.game?.mode==='arena'&&poseMode(world.operations.game,p.name,p.pose.shot,p.pose.weapon))combatDirty=true;json(res,200,{ok:true});if(Date.now()-lastRosterAt>=30)pushRoster();return;}
 // Combat: checked by the host, sent to everyone as the small combat state only (no save, no world queue).
 // A hit is judged in the match and round it was made in (epochError: one from before a round or match change is refused),
 // and counted once: the same shot number on the same target again (a resent or replayed request) is refused here.
 if(url.pathname==='/api/combat'&&req.method==='POST'){const d=await body(req);const game=world.operations?.game,a=d.action&&typeof d.action==='object'?d.action:{};delete a.sameShot;/* (no client sends it: it skipped the fire-rate check) */try{const late=epochError(game,a);if(late)throw Error(late);
   const n=Number.isInteger(a.n)?a.n:null,hk=n!==null?n+':'+a.target:null,seen=p.hits??=[];if(hk!==null&&seen.includes(hk))throw Error('Already counted');
   const R=roster();if(R.find(q=>q.id===a.target)?.loading)throw Error('Not in the match yet');const result=combatApply(game,a,p.name,rewound(poseHistory,R,a,p.id),p.id);if(hk!==null){seen.push(hk);if(seen.length>96)seen.shift();}stampCombat();broadcast('combat',game.combat);json(res,200,{result,combat:game.combat});}catch(e){json(res,400,{error:e.message});}return;}
 if(url.pathname==='/api/action'&&req.method==='POST'){const d=await body(req);const previous=actionQueue;let release;actionQueue=new Promise(resolve=>release=resolve);await previous;mutating=true;try{if(d.revision!==revision&&d.action?.type!=='arena'){/* arena actions (buy, throw, drop…) are checked against the live arena by its own rules: no retry round-trip */json(res,409,{error:'World changed; retry your command.',revision,world:snapOut(),events});return;}const action=d.action;if(!action||typeof action!=='object'){json(res,400,{error:'Invalid action'});return;}const denied=hostActionError(p.isHost,action);if(denied){json(res,403,{error:denied});return;}const result=await world.apply(action,p.id,roster(),{isHost:p.isHost});const message=typeof result==='string'?result:result.message||result.reason||'Updated';
   /* Global Defensive: a buy, throw, drop, door… changes only the match — everyone gets the match (a GD frame: combat +
      arena with its loadouts, a few KB), never the facility's world snapshot; the reply carries the same frame. */
   if(action.type==='arena'&&world.operations.game.mode==='arena'){const g=world.operations.game;delete g.arena.dirty;lastArenaKey=arenaEpochKey(g);stampCombat();const frame=gdFrame(g,{arena:true});broadcast('combat',frame);sendSkins();json(res,200,{message,result,revision,gd:frame});return;}
   revision++;worldEvent(p.name+': '+message);json(res,200,{message,result,revision,world:snapOut(),events});/* same snapshot (and combat revision) as the world event just sent */return;}finally{mutating=false;release();}}
 if(url.pathname==='/api/leave'&&req.method==='POST'){left(p.token);json(res,200,{ok:true});return;}json(res,404,{error:'Not found'});return;
 }
 if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}const pathname=decodeURIComponent(url.pathname);if(pathname.startsWith('/lan/')){res.writeHead(403);res.end();return;}const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)||pathname.split('/').some(s=>s.startsWith('.'))){res.writeHead(403);res.end();return;}const ext=path.extname(file);const mime={'.gltf':'model/gltf+json','.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.glb':'model/gltf-binary','.jpg':'image/jpeg','.bin':'application/octet-stream','.wav':'audio/wav','.ogg':'audio/ogg','.txt':'text/plain','.obj':'text/plain','.mtl':'text/plain','.json':'application/json'}[ext];if(!mime){res.writeHead(404);res.end();return;}const info=await stat(file);if(!info.isFile()){res.writeHead(404);res.end();return;}
 // Revalidated, never re-sent unchanged: guests load the host's game files (tens of MB of models and sounds) over Wi-Fi on
 // every join, reload or rejoin — each is asked for again (no-cache) and answered 304 when its size and time match.
 const etag='W/"'+info.size.toString(36)+'-'+Math.floor(info.mtimeMs).toString(36)+'"';if(req.headers['if-none-match']===etag){res.writeHead(304,{'ETag':etag,'Cache-Control':'no-cache'});res.end();return;}
 const data=req.method==='HEAD'?null:await readFile(file);res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-cache','ETag':etag,'Content-Length':data?data.length:info.size,'X-Content-Type-Options':'nosniff'});res.end(data??undefined);
 }catch(e){if(!res.headersSent)json(res,e.code==='ENOENT'?404:400,{error:e.message});else res.end();}};
const server=http.createServer(handler);if(options.keepAliveTimeout)server.keepAliveTimeout=+options.keepAliveTimeout;
// HTTPS twin (the next port up): a secure origin for players on other computers — browsers only let a page use the
// microphone (team voice) on https or localhost. Self-signed (lan/selfsigned.mjs): made on this computer on first start,
// kept in the data folder (lan-tls.json, never shipped), renewed when this computer's LAN addresses change.
const tlsFile=path.join(dataDir,'lan-tls.json'),ipList=()=>lanAddresses().map(a=>a.split(':')[0]).sort().join(',');let tls=null;
try{const t=JSON.parse(await readFile(tlsFile,'utf8'));if(t.key&&t.cert)tls=t;}catch{}
if(!tls||tls.ips!==ipList()){tls={...selfSigned(ipList().split(',').filter(Boolean)),ips:ipList()};await writeFile(tlsFile,JSON.stringify(tls)).catch(()=>{});}
const secureServer=https.createServer({key:tls.key,cert:tls.cert},handler);if(options.keepAliveTimeout)secureServer.keepAliveTimeout=+options.keepAliveTimeout;let securePort=0;
// Team voice: who may talk to whom — current team mates in a Defuse match only (spectators with spectators; dead
// players still talk to their team, as in CS2). Deathmatch has no team mates, so no voice.
/* A radio message (a player's call, a bot's chatter) to its recipients: gd-radio-host.js radioTo — the sender's team and spectators. */const PL=[],radioOut=msg=>{const g=world.operations?.game,T=g?.combat?.d?.teams||{};for(const q of players.values()){const m=radioTo(msg,T[vkey(q.name)]||null);if(m)send(q,'comms',m);}};
const vkey=n=>String(n||'').trim().toLowerCase().slice(0,40),voiceTeam=name=>{const g=world.operations?.game;if(g?.mode!=='arena')return null;return g.combat?.d?.teams?.[vkey(name)]||null;};
let lastRosterJSON='',lastRosterAt=0;/* Positions go out on the tick and, between ticks, as soon as a pose arrives (at most every 30 ms): no up-to-50 ms wait on the host. */const pushRoster=()=>{lastRosterAt=Date.now();const list=roster();{const g=world.operations?.game;if(g?.mode==='arena'&&g.combat?.d?.teams){try{spotter.tick(g,list,lastRosterAt);spotter.mark(list);}catch(e){}}}/* b12 radar: 'sp' — spotted by the other side (1) or heard firing (2), the host's word */const encoded=JSON.stringify(list);for(const q of list)if(q.bot)poseHistory.record(q.id,q.pose.t,q.pose);if(encoded!==lastRosterJSON){lastRosterJSON=encoded;broadcast('players',list);}};let lastArenaTick=0,lastTickAt=0;const tick=setInterval(()=>{const t0=performance.now(),wall=Date.now();
 // The host's computer slept (a laptop lid shut) or the process stood still: that gap was nobody's play. The match carries on
 // where it stood (shiftClock: every match timer moves on by the gap — no rounds ending, bombs going off or everyone
 // respawning at once on waking) and nobody is dropped for having been quiet while the host was.
 if(lastTickAt&&wall-lastTickAt>3000){const gap=wall-lastTickAt-50;for(const p of players.values()){p.seen+=gap;if(p.closedAt)p.closedAt+=gap;}if(world.operations?.game?.mode==='arena'){shiftClock(world.operations.game,gap,wall);combatDirty=true;lastArenaKey='';}lastArenaTick=0;log('The host stood still for '+Math.round(gap/1000)+' s (asleep?): the match resumes where it was');}lastTickAt=wall;
 // Arena: bots and respawns run 20× a second; HP, kills and spawn orders stream on the small 'combat' channel.
 if(world.operations?.game?.mode==='arena'&&!mutating){const g=world.operations.game,now=Date.now(),dt=lastArenaTick?Math.max(.02,Math.min(.1,(now-lastArenaTick)/1000)):.05;lastArenaTick=now;/* the time that really passed (the timer drifts 40–60 ms): bots move by it, so their speed matches their stamps */PL.length=0;for(const q of players.values())PL.push(q);for(const m of botChatter(g,PL,now))radioOut(m);if(g.arena?.map!==builtMap){builtMap=g.arena?.map;for(const id of Object.keys(MAPS))if(id!==builtMap)unbuildMapFile?.(id);}/* (b12 heat review — the owner: "after 2 matches my laptop going hot": every map the room played stayed built in this process, the desktop app's own, +150–200 MB a map; now only the one in play is) *//* CS2's bot chatter: voice-only radio, the bot's team and spectators (gd-bot-chatter.js) */const changed=[nadeShotTick(g,roster(),now)/* b9: shot grenades go off in this tick (gd-nade-shot.js) */,dropKnockTick(g,roster(),now)/* b9: dropped items pushed by bullets and HE blasts (gd-drop-knock.js) */,arenaTick(g,roster(),dt,now),combatTick(g,now),propsTick(g,roster(),dt,now)/* v53 PROPS: the physics props, after the grenades */,combatDirty].some(Boolean),loadouts=!!g.arena?.dirty,key=arenaEpochKey(g),arena=key!==lastArenaKey;
   // What the tick itself changed reaches everyone: the lobby running out, the end of a match, the next match (same map or
   // the next one), a Deathmatch rematch — the arena rides along whenever arenaEpochKey moves; loadouts (a death, a pickup, a
   // new round) whenever they changed. Nobody keeps an old map, an old lobby or last match's guns.
   if(changed||loadouts||arena){combatDirty=false;if(g.arena)delete g.arena.dirty;lastArenaKey=key;stampCombat();broadcast('combat',gdFrame(g,{arena,loadout:loadouts}));}sendSkins();saveSkins();}
 // A stream that skipped frames (backed up) and has drained: the whole current state, once.
 for(const p of players.values())if(p.behind&&p.stream&&p.stream.writableLength<16384&&lagOf(p)<32768){p.behind=false;const g=world.operations?.game;if(g?.mode==='arena'&&g.arena)send(p,'combat',gdFrame(g,{arena:true}));send(p,'players',roster());}
 for(const p of players.values())if(Date.now()-p.seen>30000||(!p.stream&&p.closedAt&&Date.now()-p.closedAt>10000)||(!p.streamed&&Date.now()-p.seen>10000))left(p.token);/* (a seat that never opened its event stream — gone right after joining, before the page opened it — and quiet 10 s: the same 10 s rule; one that keeps asking, a tool without a stream, stays) */forgetLeft(Date.now());   /* gone: quiet 30 s, or its event stream closed and not back within 10 s (a window closed, the game quit, the network lost — a live page reconnects in about 3 s) */pushRoster();
 {const t1=performance.now(),el=t1-t0,late=tickT0?t0-tickT0-50:0;tickT0=t0;lastTickAt=Date.now();if(el>tickMsMax)tickMsMax=el;if(late>tickMsMax)tickMsMax=late;if(wall-tickMsAt>=1000){tickMs=Math.round(tickMsMax*10)/10;tickMsMax=0;tickMsAt=wall;}}},50);   // (late: the tick ran that much after its time — a request or the previous tick held the room's one thread; lastTickAt: this tick's end, so a long tick of the host's own — the next map built during the scoreboard — is not taken for sleep) 20 position updates a second · tickMs: the longest tick of the last second (GD frames carry it: the perf overlay)
// The match tick runs for the room's lifetime; rebind() closes and reopens only the listener.
function listen(p,b,srv=server){return new Promise((resolve,reject)=>{const fail=e=>{srv.off('listening',ok);reject(e);},ok=()=>{srv.off('error',fail);resolve(srv.address().port);};srv.once('error',fail);srv.once('listening',ok);srv.listen(p,b);});}
const listenSecure=b=>listen(port?port+1:0,b,secureServer).catch(()=>listen(0,b,secureServer)).catch(()=>0);
port=await listen(port,host);securePort=await listenSecure(host);
const api={get port(){return port;},get securePort(){return securePort;},get bind(){return host;},get roomCode(){return roomCode;},
 // The host's own passcode (4–12 letters or digits): new players must type it; players already in stay.
 async setCode(code){const c=String(code||'').trim().toUpperCase();if(!/^[A-Z0-9]{4,12}$/.test(c))throw Error('Passcode: 4–12 letters or digits');roomCode=c;await writeFile(roomFile,roomCode).catch(()=>{});return roomCode;},hostKey,world,addresses:lanAddresses,get players(){return players.size;},dataDir,mapsDir,assetsDir,
 // Switch between local-only (127.0.0.1) and LAN hosting (0.0.0.0) without losing the match. Connected
 // clients reconnect on their own (their SSE stream drops and the client rejoins).
 async rebind(bind,newPort=port){for(const p of players.values())p.stream?.end();await new Promise(r=>server.close(()=>r()));server.closeAllConnections?.();await new Promise(r=>secureServer.close(()=>r()));secureServer.closeAllConnections?.();host=bind;port=await listen(newPort,bind);securePort=await listenSecure(bind);return port;},
 async close(){clearInterval(tick);for(const p of players.values())p.stream?.end();await saveSkins(true);/* 1.9.13: every open connection closed right after close() is asked, not after it resolves — close() waits for them, so one request the page still held open kept the app from quitting (Windows smoke: Quit, still running after 20 s) */const shut=srv=>new Promise(r=>{srv.close(()=>r());srv.closeAllConnections?.();});await shut(server);await shut(secureServer);}};
return api;
}
