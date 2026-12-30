// DreamWeb's deliberately simple, deterministic, inspectable similarity engine.
// No AI, diagnosis, inference about a user's mind, or network requests.
// Dimension scores are set overlap normalized by union (Jaccard similarity).
export const DIMENSIONS = ["objects", "characters", "themes", "narrative", "affect"];
export const DEFAULT_WEIGHTS = { objects: 30, characters: 50, themes: 80, narrative: 90, affect: 60 };
export const LABELS = {objects:"Objects / places",characters:"Characters",themes:"Themes",narrative:"Narrative actions",affect:"Emotional tone"};

export function terms(value) {
  const arr = Array.isArray(value) ? value : String(value ?? "").split(",");
  return [...new Set(arr.map(x => String(x).trim().toLocaleLowerCase()).filter(Boolean))].slice(0, 60);
}
export function overlap(a, b) {
  const first = new Set(terms(a)), second = new Set(terms(b));
  if (!first.size || !second.size) return { score: 0, common: [] };
  const common = [...first].filter(x => second.has(x));
  return { score: common.length / (first.size + second.size - common.length), common };
}
export function similarity(dream, entry, weights = DEFAULT_WEIGHTS) {
  const dimensions = {}, common = [];
  let weightedSum = 0, weightSum = 0;
  for (const dim of DIMENSIONS) {
    const result = overlap(dream[dim], entry[dim]);
    dimensions[dim] = result;
    if (result.common.length) common.push(...result.common.map(term => ({dimension:dim,term})));
    const weight = Number(weights[dim]) || 0;
    weightedSum += result.score * weight;
    weightSum += weight;
  }
  return { score: weightSum ? weightedSum / weightSum : 0, dimensions, common };
}
export function connections(dreams, pack, weights = DEFAULT_WEIGHTS) {
  if (!pack?.entries) return [];
  return dreams.flatMap(d => pack.entries.map(e => ({
    dreamId:d.id, dreamTitle:d.title, entryId:e.id, entryTitle:e.title, entry:e,
    ...similarity(d,e,weights)
  }))).filter(c => c.score > 0).sort((a,b) => b.score - a.score);
}
export function validatePack(input) {
  if (!input || typeof input !== "object" || typeof input.id !== "string" || !/^[a-z0-9-]{1,64}$/.test(input.id) || typeof input.name !== "string" || input.name.length > 120 || !Array.isArray(input.entries) || input.entries.length > 500) throw new Error("Invalid pack: expected id, name and up to 500 entries.");
  const entries = input.entries.map((entry,index) => {
    if (!entry || typeof entry.id !== "string" || typeof entry.title !== "string" || !entry.id || !entry.title || entry.title.length > 180) throw new Error("Invalid pack entry at index " + index);
    const safe = {id:entry.id.slice(0,100),title:entry.title,summary:String(entry.summary || "").slice(0,2500),reading:String(entry.reading || "").slice(0,2500),sourceTitle:String(entry.sourceTitle || "").slice(0,250),sourceUrl:String(entry.sourceUrl || "").slice(0,1000)};
    for (const dim of DIMENSIONS) safe[dim] = terms(entry[dim]);
    return safe;
  });
  if (new Set(entries.map(e=>e.id)).size !== entries.length) throw new Error("Pack entry IDs must be unique.");
  return {id:input.id,name:input.name,version:String(input.version||"0.1.0").slice(0,40),description:String(input.description||"").slice(0,1000),entries};
}
