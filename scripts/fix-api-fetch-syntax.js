/**
 * Fix broken fetch(getApiUrl(url, { opts }) -> fetch(getApiUrl(url), { opts })
 */
const fs = require("node:fs");
const path = require("node:path");

const clientRoot = path.join(__dirname, "..");

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(tsx?)$/.test(entry.name)) files.push(full);
  }
  return files;
}

function fix(content) {
  let c = content;
  c = c.replace(/getApiUrl\('([^']*)',\s*\{/g, "getApiUrl('$1'), {");
  c = c.replace(/getApiUrl\("([^"]*)",\s*\{/g, 'getApiUrl("$1"), {');
  c = c.replace(/getApiUrl\(`([^`]+)`,\s*\{/g, "getApiUrl(`$1`), {");
  return c;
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
console.log(`Fixed ${n} files.`);
