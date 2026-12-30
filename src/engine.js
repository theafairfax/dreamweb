// DreamWeb's deliberately simple, deterministic, inspectable similarity engine.
// No AI, diagnosis, inference about a user's mind, or network requests.
// Dimension scores are set overlap with discounted functional matches.
export const DIMENSIONS = [
  "objects",
  "characters",
  "themes",
  "narrative",
  "affect",
];
export const DEFAULT_WEIGHTS = {
  objects: 30,
  characters: 50,
  themes: 80,
  narrative: 90,
  affect: 60,
};
export const LABELS = {
  objects: "Objects / places",
  characters: "Characters",
  themes: "Themes",
  narrative: "Narrative actions",
  affect: "Emotional tone",
};

export function terms(value) {
  const arr = Array.isArray(value) ? value : String(value ?? "").split(",");
  return [
    ...new Set(
      arr
        .map((x) => String(x).trim().toLowerCase().replace(/\s+/g, " "))
        .filter(Boolean),
    ),
  ];
}
export function connections(dreams, pack, weights = DEFAULT_WEIGHTS) {
  if (!pack?.entries) return [];
  return dreams
    .flatMap((d) =>
      pack.entries.map((e) => ({
        dreamId: d.id,
        dreamTitle: d.title,
        entryId: e.id,
        entryTitle: e.title,
        entry: e,
        ...similarity(d, e, weights),
      })),
    )
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score);
}
export function validatePack(input) {
  if (
    !input ||
    typeof input !== "object" ||
    typeof input.id !== "string" ||
    !/^[a-z0-9-]{1,64}$/.test(input.id) ||
    typeof input.name !== "string" ||
    input.name.length > 120 ||
    !Array.isArray(input.entries) ||
    input.entries.length > 500
  )
    throw new Error("Invalid pack: expected id, name and up to 500 entries.");
  const entries = input.entries.map((entry, index) => {
    if (
      !entry ||
      typeof entry.id !== "string" ||
      typeof entry.title !== "string" ||
      !entry.id ||
      !entry.title ||
      entry.title.length > 180
    )
      throw new Error("Invalid pack entry at index " + index);
    const safe = {
      id: entry.id.slice(0, 100),
      title: entry.title,
      summary: String(entry.summary || "").slice(0, 2500),
      reading: String(entry.reading || "").slice(0, 2500),
      sourceTitle: String(entry.sourceTitle || "").slice(0, 250),
      sourceUrl: String(entry.sourceUrl || "").slice(0, 1000),
    };
    for (const dim of DIMENSIONS) safe[dim] = terms(entry[dim]);
    return safe;
  });
  if (new Set(entries.map((e) => e.id)).size !== entries.length)
    throw new Error("Pack entry IDs must be unique.");
  return {
    id: input.id,
    name: input.name,
    version: String(input.version || "0.1.0").slice(0, 40),
    description: String(input.description || "").slice(0, 1000),
    entries,
  };
}

// Category boundaries are explicit so a curator can dispute or revise them.
const groups = {
  objects: {
    conveyance:
      "bus|ship|car|train|truck|boat|vessel|ferry|bike|airplane|bicycle",
    waterway: "ocean|sea|lake|pond|river|pool|water",
    dwelling: "house|cabin|apartment|home|mansion",
    confinement: "labyrinth|maze|prison|cage",
    threshold: "door|gate|bridge|portal",
    elevation: "mountain|hill|cliff",
  },
  characters: {
    beast:
      "monster|minotaur|beast|sea creature|sea monster|dragon|giant catfish",
    authority:
      "authority|police|officer|government agents|fbi agents|king|queen",
    kin: "mother|father|parent|daughter|son|brother|sister",
    companion: "friend|ally|guide|helper",
  },
  themes: {
    change: "transformation|metamorphosis|change",
    absence: "separation|loss|grief",
    resistance: "defiance|rebellion|freedom",
  },
  narrative: {
    passage: "journey|travel|driving|crossing|navigation",
    struggle: "battle|fight|confrontation|contest",
    departure: "escape|fleeing|hiding",
    recovery: "return|reunion|homecoming|recovery",
  },
  affect: {
    alarm: "fear|dread|anxiety|panic|terror",
    sorrow: "grief|sadness|regret|despair",
    awe: "wonder|surprise|awe",
  },
};
const cues = {
  objects: { buses: "bus", wolves: "wolf" },
  characters: { mom: "mother", dad: "father" },
  narrative: {
    fled: "escape",
    escaped: "escape",
    "ran away": "escape",
    chased: "escape",
    drove: "driving",
    descended: "descent",
    fell: "fall",
    flew: "flight",
    returned: "return",
    fought: "fight",
    climbed: "ascent",
    "looked back": "looking back",
    opened: "opening",
  },
  affect: {
    afraid: "fear",
    terrified: "fear",
    scared: "fear",
    sad: "sadness",
    angry: "anger",
    anxious: "anxiety",
  },
};
const category = Object.fromEntries(
  DIMENSIONS.map((k) => [
    k,
    new Map(
      Object.entries(groups[k]).flatMap(([name, s]) =>
        s.split("|").map((t) => [t, name]),
      ),
    ),
  ]),
);
export function suggest(body, pack) {
  const text = " " + body.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ") + " ";
  return Object.fromEntries(
    DIMENSIONS.map((k) => {
      const map = new Map(
        [
          ...category[k].keys(),
          ...(pack?.entries || []).flatMap((e) => e[k] || []),
        ].map((t) => [t, t]),
      );
      for (const [word, value] of Object.entries(cues[k] || {}))
        map.set(word, value);
      return [
        k,
        terms(
          [...map]
            .filter(
              ([word]) =>
                text.includes(" " + word + " ") ||
                text.includes(" " + word + "s "),
            )
            .map(([, v]) => v),
        ),
      ];
    }),
  );
}
export function overlap(a, b, k) {
  const A = terms(a),
    B = terms(b);
  const common = A.filter((t) => B.includes(t));
  const remaining = B.filter((t) => !common.includes(t)),
    related = [];
  for (const term of A) {
    const group = category[k]?.get(term);
    if (!group || common.includes(term)) continue;
    const i = remaining.findIndex((t) => category[k].get(t) === group);
    if (i >= 0)
      related.push({ term, target: remaining.splice(i, 1)[0], group });
  }
  const hits = common.length + 0.45 * related.length;
  return { score: hits / (A.length + B.length - hits || 1), common, related };
}
export function similarity(d, e, weights = DEFAULT_WEIGHTS) {
  let sum = 0,
    total = 0;
  const dimensions = {};
  for (const k of DIMENSIONS) {
    const row = (dimensions[k] = overlap(d[k], e[k], k));
    const weight = Number(weights[k]) || 0;
    if (terms(d[k]).length) {
      total += weight;
      sum += weight * row.score;
    }
  }
  return { dimensions, score: total ? sum / total : 0 };
}
