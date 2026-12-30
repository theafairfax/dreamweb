# DreamWeb

**An open instrument for exploring dreams through cultural lenses.**

DreamWeb is an experimental, local-first browser application by the Dream Interpretation Club of Alabama (DICoA). It invites people to journal dreams, annotate motifs, explore an interactive connection web, and compare their experiences with independently curated interpretive **packs**. Associations are invitations to reflection, **not objective psychological findings**.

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

Objects, characters, themes, narrative, and affect are treated as **distinct matching dimensions**. Dream annotations accept comma-separated terms. Matching is exact after lowercasing/whitespace normalization; consider shared vocabulary or a future synonym ontology. The source URLs are displayed as outbound links only if they use HTTPS/HTTP.

### Cloudflare Pages deployment

Connect this repository to Cloudflare Pages and choose **no build command** and **no framework preset**. The output directory is the repository root (`.`), since `index.html` lives there. GitHub Pages also works: Settings → Pages → Deploy from branch → main → / (root). Relative asset URLs make the app compatible with project subpaths.

### Future work

IndexedDB for larger collections, Cytoscape.js graph controls, automated motif extraction, cross-pack comparisons, provenance-rich ontology, plugin sandboxing, encrypted local storage, optional local embedding search, and a Blood/WebAssembly matching engine **only after feasibility tests**.

## Development

This is a working **alpha scaffold**, not a diagnostic tool, a validated dream interpreter, or a production-hardened privacy system. Feedback and experimental packs are welcome. No dream data is committed to the repository.

## License

MIT. See [LICENSE](LICENSE).
