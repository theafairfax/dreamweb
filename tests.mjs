import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { splitJournal } from "./src/documents.js";
import { validatePack, connections, overlap, suggest } from "./src/engine.js";
for (const name of ["hellenic", "thresholds"]) {
  const pack = validatePack(
    JSON.parse(readFileSync("packs/" + name + ".json")),
  );
  const tags = suggest(
    "A bus crossed the sea. A sea creature chased me.",
    pack,
  );
  assert(tags.objects.includes("bus"));
  assert(tags.characters.includes("sea creature"));
  assert(connections([tags], pack).length);
  assert.equal(connections([tags], pack, {}).length, 0);
}
for (const [a, b, k] of [
  ["bus", "ship", "objects"],
  ["sea creature", "minotaur", "characters"],
]) {
  const partial = overlap([a], [b], k);
  assert(partial.score > 0 && partial.score < 1);
  assert.equal(overlap([a], [a], k).score, 1);
  assert.equal(overlap([a], [b], "themes").score, 0);
}
const rows = splitJournal(
  "Dream Journal\n11/02/2016\nA\n31/03/2016\nB\nMay 1, 2025\nC\n9-17-2026\nD",
);
assert.deepEqual(
  rows.map((r) => r.date),
  ["2016-02-11", "2016-03-31", "2025-05-01", "2026-09-17"],
);
assert.equal(splitJournal("11/02/2016\nHello", "MDY")[0].date, "2016-11-02");
assert.equal(splitJournal("Undated")[0].date, "");
console.log("Pack, scoring, suggestion and date checks passed.");
