// Electron Forge: macOS DMG (built on macOS), Windows Squirrel Setup.exe (built on Windows), plus zips.
// The game (../dist) and the room server (../lan) are copied into ./game before packaging, so the
// desktop build ships exactly the same client and server code as the web package.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

function copyGame() {
  const out = path.join(__dirname, 'game');
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(path.join(root, 'dist'), path.join(out, 'dist'), { recursive: true });
  fs.mkdirSync(path.join(out, 'lan'), { recursive: true });
  // Every room module (room.mjs imports its neighbours: selfsigned.mjs, zip.mjs) — never saves, keys or a room code.
  for (const f of fs.readdirSync(path.join(root, 'lan')).filter(f => f.endsWith('.mjs'))) fs.copyFileSync(path.join(root, 'lan', f), path.join(out, 'lan', f));
  // room.mjs's asset-pack install imports these from <project>/tools (path.join(project, 'tools', …)): tools/cs2-skins/manifest.mjs
  // (installSkins, the back-up rule) for a pack's skins-pack/ and tools/cs2-gloves/manifest.mjs (installGloves, the same rule; it
  // imports cs2-skins' imageSize) for its gloves-pack/. Pure node logic, no Valve data — without them an asset pack with CS2
  // finishes failed to install in the desktop app. A new tools/ import in room.mjs must be added here too.
  const tool = (...f) => { fs.mkdirSync(path.join(out, 'tools', ...f.slice(0, -1)), { recursive: true }); fs.copyFileSync(path.join(root, 'tools', ...f), path.join(out, 'tools', ...f)); };
  tool('cs2-skins', 'manifest.mjs');
  tool('cs2-gloves', 'manifest.mjs');
  fs.writeFileSync(path.join(out, 'package.json'), JSON.stringify({ type: 'module', private: true }));
}

module.exports = {
  packagerConfig: {
    name: 'Global Defensive',
    executableName: 'global-defensive',
    appBundleId: 'com.globaldefensive.game',   // (not Infra Simulator's: both games install side by side)
    appCategoryType: 'public.app-category.action-games',
    icon: path.join(__dirname, 'assets', 'icon'),
    asar: false, // ES modules of the game and room are imported from disk
    // Windows file metadata: the Start menu folder and Apps list show "Global Defensive" (Darja is credited in-game and in About).
    win32metadata: { CompanyName: 'Global Defensive', ProductName: 'Global Defensive', FileDescription: 'Global Defensive' },
    ignore: [/^\/out($|\/)/, /^\/tools($|\/)/, /^\/README/],
    // macOS: an app must say why it reaches devices on the local network, or macOS never asks and quietly blocks every
    // connection to them — joining a LAN game said "Can't reach" a host the network reached fine (Local Network privacy).
    extendInfo: { NSLocalNetworkUsageDescription: 'Global Defensive connects to LAN games hosted by friends on your network, and lets them join yours.' },
    // Signing / notarization only when credentials are provided (CI secrets); otherwise unsigned.
    ...(process.env.APPLE_ID ? { osxSign: {}, osxNotarize: { appleId: process.env.APPLE_ID, appleIdPassword: process.env.APPLE_APP_PASSWORD, teamId: process.env.APPLE_TEAM_ID } } : {})
  },
  hooks: {
    generateAssets: async () => copyGame(),
    // Unsigned macOS builds: renaming Electron.app breaks its ad-hoc signature, and a downloaded app with a
    // broken signature is reported as "damaged" with no way to open it. Re-seal the whole bundle ad hoc so
    // Gatekeeper shows the normal "unidentified developer" prompt (right-click → Open) instead.
    postPackage: async (_config, { platform, outputPaths }) => {
      if (platform !== 'darwin' || process.env.APPLE_ID) return;
      const { execFileSync } = require('node:child_process');
      for (const dir of outputPaths) for (const app of fs.readdirSync(dir).filter(f => f.endsWith('.app'))) {
        const target = path.join(dir, app);
        execFileSync('codesign', ['--force', '--deep', '--sign', '-', target], { stdio: 'inherit' });
        execFileSync('codesign', ['--verify', '--deep', '--strict', target], { stdio: 'inherit' });
      }
    }
  },
  makers: [
    { name: '@electron-forge/maker-dmg', platforms: ['darwin'], config: { name: 'Global Defensive', icon: path.join(__dirname, 'assets', 'icon.icns'), format: 'ULFO' } },
    { name: '@electron-forge/maker-squirrel', platforms: ['win32'], config: { name: 'global_defensive', setupExe: 'GlobalDefensive-Setup.exe', setupIcon: path.join(__dirname, 'assets', 'icon.ico'), ...(process.env.WINDOWS_CERTIFICATE_FILE ? { certificateFile: process.env.WINDOWS_CERTIFICATE_FILE, certificatePassword: process.env.WINDOWS_CERTIFICATE_PASSWORD } : {}) } },
    { name: '@electron-forge/maker-zip', platforms: ['darwin', 'win32'] }
  ]
};
