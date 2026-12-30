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
import { patterns } from "./src/archive.js";
const journal = [
  { id: "2", date: "2026-01-02", themes: ["Loss", "loss"], objects: ["bus"] },
  { id: "1", date: "2026-01-01", themes: ["loss"], objects: ["ship"] },
  { id: "3", date: "2026-01-03", characters: ["loss"] },
];
const summary = patterns(journal, "all");
assert.deepEqual(
  summary.ordered.map((d) => d.id),
  ["1", "2", "3"],
);
assert.equal(journal[0].id, "2");
assert.deepEqual(
  summary.rows.map((r) => [r.name, r.hits.size]),
  [["loss", 2]],
);
assert.equal(patterns(journal, "characters").rows.length, 0);
const lens = {
  name: "Travel",
  entries: [{ id: "crossing", title: "Crossing", objects: ["ship"] }],
};
const [story] = patterns(journal, "stories", lens, { objects: 100 }).rows;
assert.equal(story.hits.size, 2);
assert(story.hits.get(0) > story.hits.get(1));
assert.equal(patterns(journal, "stories", lens, {}).rows.length, 0);
assert.equal(patterns([], "all").rows.length, 0);
console.log("Archive checks passed.");
