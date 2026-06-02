// Hard-guard the Node version before install.
//
// Electron 33's bundled extract-zip silently fails to extract the binary
// under Node >= 23 (observed on Node 26): `install.js` exits 0 but only
// `node_modules/electron/dist/locales/` is written and `path.txt` is missing,
// producing the misleading "Electron uninstall" error from electron-vite.
//
// pnpm only *warns* on the root project's `engines` field (it doesn't fail),
// so this preinstall script enforces the supported range itself.
const major = Number(process.versions.node.split('.')[0]);
const MIN = 20;
const MAX = 22; // inclusive; matches package.json "engines": "20.x || 22.x"

if (major < MIN || major > MAX) {
  console.error(
    `\n\x1b[31m✖ Unsupported Node.js version: v${process.versions.node}\x1b[0m\n` +
      `  This project requires Node ${MIN}.x–${MAX}.x (LTS). Newer Node silently\n` +
      `  breaks Electron's binary extraction during install.\n\n` +
      `  Fix:\n` +
      `    • Arch:        sudo pacman -S nodejs-lts-jod   (Node 22)\n` +
      `    • nvm/fnm:     use the bundled .nvmrc  ->  nvm use   (or  fnm use)\n` +
      `    • Override (not recommended): pnpm install --config.<unset> / set FORCE_NODE=1\n`
  );
  if (process.env.FORCE_NODE !== '1') process.exit(1);
  console.error('  FORCE_NODE=1 set — continuing anyway.\n');
}
