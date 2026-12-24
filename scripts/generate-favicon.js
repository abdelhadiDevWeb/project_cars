/**
 * Builds tab icons from images/logo-website.png (transparent website logo).
 */
const path = require("node:path");
const sharp = require("sharp");

const root = path.join(__dirname, "..");
const source = path.join(root, "images", "logo-website.png");

async function main() {
  const square = await sharp(source)
    .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  const sizes = [
    { name: "favicon-16.png", size: 16 },
    { name: "favicon-32.png", size: 32 },
    { name: "favicon-48.png", size: 48 },
    { name: "favicon-192.png", size: 192 },
    { name: "logo.png", size: 512 },
    { name: "apple-touch-icon.png", size: 180 },
  ];

  const publicDir = path.join(root, "public");
  const appDir = path.join(root, "app");

  for (const { name, size } of sizes) {
    await sharp(square).resize(size, size).png().toFile(path.join(publicDir, name));
  }

  // favicon.ico (PNG-encoded, 48x48 — accepted by all modern browsers)
  await sharp(square).resize(48, 48).png().toFile(path.join(publicDir, "favicon.ico"));

  // Next.js file-based metadata
  await sharp(square).resize(32, 32).png().toFile(path.join(appDir, "icon.png"));
  await sharp(square).resize(180, 180).png().toFile(path.join(appDir, "apple-icon.png"));

  console.log("Favicon assets generated from images/logo-website.jpeg.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
