/**
 * Builds tab icons from images/logo.png: trims padding, zooms the shield, exports sizes.
 */
const path = require("node:path");
const sharp = require("sharp");

const root = path.join(__dirname, "..");
const source = path.join(root, "images", "logo.png");

async function main() {
  const meta = await sharp(source).metadata();
  const w = meta.width || 512;
  const h = meta.height || 512;

  // Trim black padding, then zoom so the shield nearly fills the favicon square.
  const trimmed = await sharp(source)
    .trim({ threshold: 12 })
    .toBuffer();

  const zoomed = await sharp(trimmed)
    .resize(512, 512, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .extend({
      top: 8,
      bottom: 8,
      left: 8,
      right: 8,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .resize(512, 512, { fit: "cover", position: "centre" })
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
    const out = await sharp(zoomed).resize(size, size).png().toBuffer();
    await sharp(out).toFile(path.join(publicDir, name));
  }

  // Next.js file-based metadata
  await sharp(zoomed).resize(32, 32).png().toFile(path.join(appDir, "icon.png"));
  await sharp(zoomed).resize(180, 180).png().toFile(path.join(appDir, "apple-icon.png"));

  console.log("Favicon assets generated (cropped + zoomed).");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
