// Key parity between the interface languages (docs/spec/10-redesign-plan.md
// section 4.1): src/messages/ar.json has exactly the keys of
// src/messages/en.json, no more and no fewer. Code names keys that en.json
// has (the type check does that); this keeps Arabic complete. Run by
// `pnpm lint`, and so by the `static` check.
//
// Usage: node scripts/check-messages.mjs [reference.json translation.json]

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/**
 * Every leaf key, as a dotted path. A value that is neither text nor a
 * nested object is reported as a problem by the caller.
 * @param {unknown} value
 * @param {string} prefix
 * @returns {string[]}
 */
export function leafKeys(value, prefix = "") {
  if (typeof value === "string") return [prefix];
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return [`${prefix} (not text)`];
  }
  return Object.entries(value).flatMap(([key, child]) =>
    leafKeys(child, prefix === "" ? key : `${prefix}.${key}`),
  );
}

/**
 * @param {unknown} reference
 * @param {unknown} translation
 * @returns {{ missing: string[]; extra: string[]; invalid: string[] }}
 */
export function compareMessages(reference, translation) {
  const expected = leafKeys(reference);
  const actual = leafKeys(translation);
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  return {
    missing: expected.filter((key) => !actualSet.has(key)),
    extra: actual.filter((key) => !expectedSet.has(key)),
    invalid: [...expected, ...actual].filter((key) => key.endsWith(" (not text)")),
  };
}

function main() {
  const [referencePath = "src/messages/en.json", translationPath = "src/messages/ar.json"] =
    process.argv.slice(2);
  const read = (/** @type {string} */ path) => JSON.parse(readFileSync(path, "utf8"));
  const { missing, extra, invalid } = compareMessages(read(referencePath), read(translationPath));
  const lines = [
    ...missing.map((key) => `missing in ${translationPath}: ${key}`),
    ...extra.map((key) => `not in ${referencePath}: ${key}`),
    ...[...new Set(invalid)].map((key) => `not a text value: ${key}`),
  ];
  if (lines.length > 0) {
    for (const line of lines) console.error(line);
    console.error(`check-messages: ${String(lines.length)} problem(s).`);
    process.exit(1);
  }
  console.log(`check-messages: ${String(leafKeys(read(referencePath)).length)} keys match.`);
}

// As a command, not when a test imports it. `pathToFileURL` encodes the path
// as `import.meta.url` does, so a path with a space still runs the check.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
