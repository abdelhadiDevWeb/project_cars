/**
 * After `next build` with output: "standalone", copies public assets and
 * .next/static into .next/standalone so `node .next/standalone/server.js` works on cPanel.
 */
const fs = require("node:fs");
const path = require("node:path");

const clientRoot = path.join(__dirname, "..");
const standaloneDir = path.join(clientRoot, ".next", "standalone");
const staticSrc = path.join(clientRoot, ".next", "static");
const staticDest = path.join(standaloneDir, ".next", "static");
const publicSrc = path.join(clientRoot, "public");
const publicDest = path.join(standaloneDir, "public");

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) {
    console.warn(`skip (missing): ${src}`);
    return;
  }
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(from, to);
    } else {
      fs.copyFileSync(from, to);
    }
  }
}

if (!fs.existsSync(standaloneDir)) {
  console.error(
    "Missing .next/standalone. Run `npm run build` first (output: standalone in next.config.ts)."
  );
  process.exit(1);
}

copyRecursive(staticSrc, staticDest);
copyRecursive(publicSrc, publicDest);

console.log("✅ cPanel standalone bundle ready:");
console.log(`   ${standaloneDir}`);
console.log("   Start with: npm run start:cpanel (PORT from cPanel Node.js app)");
