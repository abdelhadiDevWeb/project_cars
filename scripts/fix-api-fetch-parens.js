/** Fix fetch(getApiUrl(url); -> fetch(getApiUrl(url)); */
const fs = require("node:fs");
const path = require("node:path");

const clientRoot = path.join(__dirname, "..");

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "scripts") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.tsx?$/.test(entry.name)) files.push(full);
  }
  return files;
}

function fix(content) {
  return content.replace(/fetch\(getApiUrl\(([^)]+(?:\$\{[^}]+\}[^)]*)?)\);/g, "fetch(getApiUrl($1));");
}

let n = 0;
for (const file of walk(clientRoot)) {
  const orig = fs.readFileSync(file, "utf8");
  const next = fix(orig);
  if (next !== orig) {
    fs.writeFileSync(file, next);
    n++;
    console.log("fixed:", path.relative(clientRoot, file));
  }
}

// SponsorSection Promise.all second fetch
const sponsorPath = path.join(clientRoot, "app/dashboard-seller/my-cars/SponsorSection.tsx");
let s = fs.readFileSync(sponsorPath, "utf8");
const sponsorFix = s.replace(
  "fetch(getApiUrl('/api/sponsor/plans'),\n      ]);",
  "fetch(getApiUrl('/api/sponsor/plans')),\n      ]);"
);
if (sponsorFix !== s) {
  fs.writeFileSync(sponsorPath, sponsorFix);
  console.log("fixed: SponsorSection Promise.all");
}

console.log(`Fixed ${n} files.`);
