// Web package entry: `node lan/server.mjs` starts a Global Defensive LAN room on this computer (Node.js 22+).
// Environment: PORT (8090), BIND (0.0.0.0), GD_DATA_DIR (the room's files: gd-skins.json, room-code.txt, lan-tls.json;
// default lan/), ROOM_CODE, HOST_KEY, GD_MAPS_DIR (user-maps/), GD_ASSETS_DIR (user-assets/).
// CAMPAIGN_SAVE (a file path, as Infra Simulator's server took it, and the browser tests still pass) is an alias: its folder
// is the data folder.
import path from 'node:path';
import {startRoom} from './room.mjs';
const dataDir=process.env.GD_DATA_DIR||(process.env.CAMPAIGN_SAVE?path.dirname(process.env.CAMPAIGN_SAVE):undefined);
// The port taken (another room, another program): say so and how to pick another, instead of a stack trace.
const room=await startRoom({port:process.env.PORT??8090,bind:process.env.BIND||'0.0.0.0',dataDir,roomCode:process.env.ROOM_CODE,hostKey:process.env.HOST_KEY,mapsDir:process.env.GD_MAPS_DIR||undefined,assetsDir:process.env.GD_ASSETS_DIR||undefined}).catch(e=>{if(e.code==='EADDRINUSE'||e.code==='EACCES'){console.error(`Port ${process.env.PORT??8090} is ${e.code==='EACCES'?'not allowed':'already in use (another room or program)'}. Start on another one, e.g.:  PORT=8092 node lan/server.mjs   (Windows PowerShell: $env:PORT=8092; node lan/server.mjs)`);process.exit(1);}throw e;});
console.log(`Global Defensive LAN · max 12 players\nRoom code: ${room.roomCode}\nPrivate host key: ${room.hostKey}\nHost: http://localhost:${room.port}`);
for(const a of room.addresses())console.log(`Friends: http://${a}  ·  with team voice: https://${a.split(':')[0]}:${room.securePort} (accept the certificate once)`);
console.log('Everyone opens a server address, chooses Join and enters the room code. Ctrl+C stops the room.');
if(process.platform==='win32')console.log('Windows: when the firewall asks, allow Node.js on private networks, or friends can’t reach this computer.');
const stop=async()=>{setTimeout(()=>process.exit(0),3000).unref();await room.close();process.exit(0);};process.on('SIGINT',stop);process.on('SIGTERM',stop);   // (the skins saved, streams closed — 3 s at most)
