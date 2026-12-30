# DreamWeb

**An open instrument for exploring dreams through cultural lenses.**

DreamWeb v0.3 is an experimental, local-first browser application by the Dream Interpretation Club of Alabama (DICoA). It invites people to journal dreams, annotate motifs, explore an interactive connection web, and compare their experiences with independently curated interpretive **packs**. Associations are invitations to reflection, **not objective psychological findings**.

## Run it

No dependencies, framework, or build required:

```bash
git clone https://github.com/theafairfax/dreamweb.git
cd dreamweb
python -m http.server 8000
```

Open http://localhost:8000. Opening `index.html` directly may prevent loading the built-in pack because browsers restrict local file fetches.

## The four tabs

- **Journal:** Create, edit and delete dream entries; describe objects, characters, themes, narrative elements and emotions. Export/import your journal as JSON.
- **The Web:** Explore relationships between dreams and pack narratives in an interactive, SVG-based graph. Click nodes and ranked connections to inspect the evidence.
- **Packs:** Activate interpretive frameworks, adjust five independent similarity weights, and import your own JSON packs.
- **Library:** Browse cultural stories, source references and their manually curated annotations.

## Try the atlas

Choose **Explore examples** for three fictional dreams in an isolated view. Switch between Hellenic Mythology and Thresholds, a pack of four original fictional scenes. Select a story or motif to highlight its neighbors. Motion pauses on hover or keyboard focus and defaults off with reduced motion. Select a heat map cell to trace a score to its annotations. Personal responses stay in browser storage and do not change the scoring.

### Importing journals

Choose PDF (selectable text), DOCX or UTF-8 TXT up to 20 MB. Place dates on their own lines. Supported examples include 2026-12-30, Dec 30 2026, 31/03/2016 and 9-17-2026. Ambiguous numeric dates default to day first. Review the text before rebuilding drafts, which resets draft edits. Check dates, titles, tags and boundaries before adding entries. Scans need OCR elsewhere. Layouts, fonts and embedded objects can interfere with extraction. Keep your original documents. Document imports assign new IDs, so repeating an import can create duplicates.

The journal JSON download includes dreams and their annotations only. Browser storage quotas can be much smaller than the input file limit. Download selected JSON from the preview if the archive won't fit.

### How the scores work

A local phrase list suggests tags from the active pack, simple English word forms and a small shared vocabulary. Review suggestions before saving to edit them. Switching packs keeps existing annotations. For each dimension, exact shared tags count as 1. Remaining terms in a shared category (such as bus and ship under conveyance) count as 0.45, each term at most once. Divide this sum by the two set sizes added together minus the sum. Average scores using enabled weights across dimensions annotated in the dream. Older scores can change. Scores describe tag overlap only. Motif links indicate evidence, while dream-to-story line width encodes the overall score. The heat map covers every positive match, with columns in archive order. The diagram shows a subset for legibility.

Run `node tests.mjs` with Node 22+ for parser and engine checks. Third-party files in vendor are PDF.js 5.6.205 (Apache 2.0) and fflate 0.8.2 (MIT), loaded locally on demand. Their own license files apply.

The included **Hellenic Myths** starter pack has 10 short original summaries, thematic labels, and source links. No copyrighted primary texts are bundled.

## Design decisions

- **Local-first:** Dreams and user-imported packs stay in your browser's localStorage; there are no accounts, trackers, AI calls, or DreamWeb servers collecting entries.
- **Portable:** Export data regularly. Browser storage can be cleared and is **not encrypted**; use a device/browser profile you trust. Do not enter highly sensitive dreams on shared computers.
- **Inspectable:** Plain HTML, CSS and JavaScript, with no install step.
- **Modular:** Matching is implemented in `src/engine.js`; the example pack in `packs/hellenic.json` is an editable, documented JSON file.
- **Interpretively humble:** Similarity is simple deterministic tag overlap and should not be confused with therapeutic insight, statistical probability or scientific validation.

### Pack format

```json
{
  "id": "my-pack",
  "name": "My Interpretive Lens",
  "version": "0.1.0",
  "description": "A curated set of narratives",
  "entries": [{
    "id": "story-1",
    "title": "A story",
    "summary": "Short curator-written overview.",
    "reading": "A possible motif, not a definitive meaning.",
    "objects": ["key", "door"],
    "characters": ["stranger"],
    "themes": ["threshold"],
    "narrative": ["journey", "prohibition"],
    "affect": ["wonder"],
    "sourceTitle": "Citation title",
    "sourceUrl": "https://example.org/source"
  }]
}
```

Objects, characters, themes, narrative, and affect are treated as **distinct matching dimensions**. Dream annotations accept comma-separated terms. Matching uses normalized tags and the categories in src/engine.js. The source URLs are displayed as outbound links only if they use HTTPS/HTTP.

### Cloudflare Pages deployment

Connect this repository to Cloudflare Pages and choose **no build command** and **no framework preset**. The output directory is the repository root (`.`), since `index.html` lives there. GitHub Pages also works: Settings → Pages → Deploy from branch → main → / (root). Relative asset URLs make the app compatible with project subpaths.

### Future work

IndexedDB for larger collections, Cytoscape.js graph controls, expanded language support, cross-pack comparisons, provenance-rich ontology, plugin sandboxing, encrypted local storage, optional local embedding search, and a Blood/WebAssembly matching engine **only after feasibility tests**.

## Development

This is a working **alpha scaffold**, not a diagnostic tool, a validated dream interpreter, or a production-hardened privacy system. Feedback and experimental packs are welcome. No dream data is committed to the repository.

## License

MIT. See [LICENSE](LICENSE).

## Whole journal (v0.3)

Go to **The Web → Whole journal**. Every dream has a violet point, clockwise in date order, including dreams without matches. Select a point or use the numbered directory to open it. Inner nodes count distinct dreams. The graph shows up to six patterns at once. Select any other recurring pattern from the side panel to bring it into view.

- **Recurring tags** groups exact normalized annotations by category. A tag must appear in at least two dreams in the same category. Repetition within one entry counts once. This view works independently of story packs.
- **Pack stories** counts positive matches using the selected pack and current weights. Even a weak partial overlap can count. Select a linked dream to inspect the evidence for that story.
- **Recurrence over time** shows matching dreams divided by all recorded dreams in each year, or month for a single year. Unrecorded periods are omitted. This describes the journal, and recording habits can affect the results.

Tag indexing avoids comparing every pair of dreams. Story mode scores each dream against each story. Large custom packs can take longer. The overview stays still to preserve chronology.
