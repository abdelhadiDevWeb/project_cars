/**
 * Ensures utils/i18n.ts has no duplicate keys per locale (fr/en/ar).
 * TypeScript fails the build when the same object literal repeats a key.
 * Usage: node scripts/check-i18n-duplicates.js
 */
const fs = require("fs");
const path = require("path");

const filePath = path.join(__dirname, "..", "utils", "i18n.ts");
const source = fs.readFileSync(filePath, "utf8");

function extractLocaleBody(locale) {
  const assignRe = new RegExp(`\\n  ${locale}: Object\\.assign\\(\\s*\\{\\s*\\},`, "m");
  const plainRe = new RegExp(`\\n  ${locale}: \\{`, "m");
  const assignMatch = assignRe.exec(source);
  const plainMatch = plainRe.exec(source);

  let start;
  if (assignMatch) {
    start = assignMatch.index + assignMatch[0].length;
  } else if (plainMatch) {
    start = plainMatch.index + plainMatch[0].length;
  } else {
    throw new Error(`Locale "${locale}" block not found`);
  }

  let depth = 0;
  let i = start;
  for (; i < source.length; i++) {
    const c = source[i];
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        return source.slice(start, i);
      }
    }
  }
  throw new Error(`Could not parse end of locale "${locale}"`);
}

function findDuplicatesInBody(body) {
  const keyRe = /^\s*(?:'((?:\\'|[^'])*)'|"((?:\\"|[^"]*)?)")\s*:/gm;
  const counts = new Map();
  let m;
  while ((m = keyRe.exec(body))) {
    const k = (m[1] ?? m[2]).replace(/\\'/g, "'").replace(/\\"/g, '"');
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return [...counts.entries()].filter(([, c]) => c > 1);
}

let failed = false;
for (const locale of ["fr", "en", "ar"]) {
  const dups = findDuplicatesInBody(extractLocaleBody(locale));
  if (dups.length > 0) {
    failed = true;
    console.error(`\n❌ ${locale}: ${dups.length} duplicate key(s):`);
    for (const [k, c] of dups.sort((a, b) => b[1] - a[1]).slice(0, 40)) {
      console.error(`   ${c}x  ${JSON.stringify(k)}`);
    }
    if (dups.length > 40) console.error(`   ... and ${dups.length - 40} more`);
  } else {
    console.log(`✅ ${locale}: no duplicate keys`);
  }
}

if (failed) {
  console.error("\nRemove the later duplicate entries in utils/i18n.ts for each key listed.");
  process.exit(1);
}

console.log("\nAll locale dictionaries are valid.");
