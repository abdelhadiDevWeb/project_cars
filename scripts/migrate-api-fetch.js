/**
 * One-time migration: use direct backend API URLs + safe JSON parsing.
 * Run: node scripts/migrate-api-fetch.js
 */
const fs = require("node:fs");
const path = require("node:path");

const clientRoot = path.join(__dirname, "..");
const skipDirs = new Set(["node_modules", ".next", "scripts"]);

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(tsx?|jsx?)$/.test(entry.name)) files.push(full);
  }
  return files;
}

function importPath(file) {
  let rel = path.relative(path.dirname(file), path.join(clientRoot, "utils", "api"));
  rel = rel.replace(/\\/g, "/");
  if (!rel.startsWith(".")) rel = `./${rel}`;
  return rel;
}

function migrate(content) {
  let c = content;

  c = c.replace(/fetch\((['"`])(\/api\/)/g, "fetch(getApiUrl($1$2");
  c = c.replace(/fetch\(`(\/api\/[^`]+)`\)/g, "fetch(getApiUrl(`$1`))");

  c = c.replace(
    /await (\w+)\.json\(\)\.catch\(\(\) => \(\{\}\)\)/g,
    "(await safeJsonResponse($1)) ?? {}"
  );
  c = c.replace(
    /await (\w+)\.json\(\)\.catch\(\(\) => null\)/g,
    "await safeJsonResponse($1)"
  );
  c = c.replace(/\(\s*await (\w+)\.json\(\)\s*\)/g, "(await safeJsonResponse($1))");
  c = c.replace(/await (\w+)\.json\(\)/g, "await safeJsonResponse($1)");

  return c;
}

function addImport(content, file) {
  if (content.includes("from '../utils/api") || content.includes('from "../utils/api')) {
    if (!content.includes("safeJsonResponse") && content.includes("getApiUrl")) {
      return content.replace(
        /import \{([^}]+)\} from ['"](\.\.\/)+utils\/api['"];/,
        (m, names) => {
          if (names.includes("safeJsonResponse")) return m;
          return `import {${names.trim()}, safeJsonResponse } from '${m.match(/from ['"]([^'"]+)['"]/)[1]}';`;
        }
      );
    }
    return content;
  }

  const imp = `import { getApiUrl, safeJsonResponse } from "${importPath(file)}";\n`;
  if (content.startsWith("'use client'")) {
    return content.replace(/^('use client';\s*\n)/, `$1${imp}`);
  }
  if (content.startsWith('"use client"')) {
    return content.replace(/^("use client";\s*\n)/, `$1${imp}`);
  }
  return imp + content;
}

let updated = 0;
for (const file of walk(clientRoot)) {
  if (file.endsWith("utils\\api.ts") || file.endsWith("utils/api.ts")) continue;

  const original = fs.readFileSync(file, "utf8");
  if (!/\/api\//.test(original)) continue;

  let next = migrate(original);
  if (next === original) continue;

  if (!next.includes("getApiUrl")) continue;

  next = addImport(next, file);
  fs.writeFileSync(file, next, "utf8");
  updated++;
  console.log("updated:", path.relative(clientRoot, file));
}

console.log(`Done. ${updated} file(s) updated.`);
