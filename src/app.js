import { archive } from "./archive.js";
import { splitJournal, extract, validDate } from "./documents.js";
import { suggest } from "./engine.js";
import { atlas } from "./atlas.js";
import {
  DIMENSIONS,
  DEFAULT_WEIGHTS,
  LABELS,
  terms,
  connections,
  validatePack,
} from "./engine.js";

const KEY = "dreamweb-alpha-v1";
const $ = (selector) => document.querySelector(selector);
const escapeHTML = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const safeUrl = (value) => {
  try {
    const u = new URL(value);
    return ["http:", "https:"].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
};
const initial = {
  dreams: [],
  packs: [],
  activePack: "hellenic",
  weights: { ...DEFAULT_WEIGHTS },
};
function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY));
    if (!stored || typeof stored !== "object") return structuredClone(initial);
    return {
      responses: stored.responses || {},
      dreams: Array.isArray(stored.dreams)
        ? stored.dreams.filter((d) => d && typeof d.id === "string")
        : [],
      packs: Array.isArray(stored.packs)
        ? stored.packs
            .map((p) => {
              try {
                return validatePack(p);
              } catch {
                return null;
              }
            })
            .filter(Boolean)
            .slice(0, 20)
        : [],
      activePack:
        typeof stored.activePack === "string" ? stored.activePack : "hellenic",
      weights: Object.fromEntries(
        DIMENSIONS.map((d) => [
          d,
          Number.isFinite(Number(stored.weights?.[d]))
            ? Math.min(100, Math.max(0, Number(stored.weights[d])))
            : DEFAULT_WEIGHTS[d],
        ]),
      ),
    };
  } catch {
    return structuredClone(initial);
  }
}
let state = loadState();
let demo = false,
  focusId,
  stop = () => {};
let toastTimer;
function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("visible"), 3500);
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    toast("Browser storage is unavailable or full. Export your journal.");
    return false;
  }
}
function activePack() {
  return (
    state.packs.find((p) => p.id === state.activePack) || state.packs[0] || null
  );
}
function tagsMarkup(values) {
  return terms(values)
    .slice(0, 8)
    .map((t) => '<span class="tag">' + escapeHTML(t) + "</span>")
    .join("");
}
function resetForm() {
  $("#dream-form").reset();
  $("#dream-id").value = "";
  $("#dream-date").value = new Date(
    Date.now() - new Date().getTimezoneOffset() * 60000,
  )
    .toISOString()
    .slice(0, 10);
  $("#save-dream").innerHTML = "Save dream <span>↗</span>";
}
function switchTab(name) {
  document.querySelectorAll(".tab").forEach((button) => {
    const on = button.dataset.tab === name;
    button.classList.toggle("active", on);
    button.setAttribute("aria-selected", String(on));
  });
  document.querySelectorAll(".screen").forEach((screen) => {
    const on = screen.id === "tab-" + name;
    screen.classList.toggle("active", on);
    screen.hidden = !on;
  });
  stop();
  if (name !== "web") {
    demo = false;
    $("#graph-area").replaceChildren();
    $("#portrait").replaceChildren();
    $("#connection-list").replaceChildren();
  } else renderWeb();
  if (name === "library") renderLibrary();
}
document
  .querySelectorAll(".tab")
  .forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));

function renderJournal() {
  $("#dream-count").textContent = state.dreams.length + " ENTRIES";
  const host = $("#dream-list");
  host.replaceChildren();
  if (!state.dreams.length) {
    host.innerHTML =
      '<div class="empty">Your personal mythology begins with a single recollection.</div>';
    return;
  }
  state.dreams
    .slice()
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .forEach((d) => {
      const div = document.createElement("article");
      div.className = "entry";
      div.innerHTML =
        '<div class="entry-top"><div><h3>' +
        escapeHTML(d.title) +
        "</h3><time>" +
        escapeHTML(d.date) +
        '</time></div><div class="entry-buttons"><button class="icon-btn edit" type="button">Edit</button><button class="icon-btn remove" type="button">Delete</button></div></div><p>' +
        escapeHTML(d.body) +
        '</p><div class="tags">' +
        tagsMarkup([...DIMENSIONS.flatMap((k) => terms(d[k]))]) +
        "</div>";
      div.querySelector(".edit").addEventListener("click", () => {
        $("#auto").checked = false;
        $("#dream-id").value = d.id;
        ["title", "date", "body"].forEach(
          (k) => ($("#dream-" + k).value = d[k] || ""),
        );
        DIMENSIONS.forEach(
          (k) => ($("#dream-" + k).value = terms(d[k]).join(", ")),
        );
        $("#save-dream").textContent = "Update dream ↗";
        switchTab("journal");
        $("#dream-title").focus();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      div.querySelector(".remove").addEventListener("click", () => {
        if (
          !confirm(
            "Delete this dream from your local archive? This cannot be undone.",
          )
        )
          return;
        if (!commit({ dreams: state.dreams.filter((x) => x.id !== d.id) }))
          return;
        if ($("#dream-id").value === d.id) resetForm();
        renderAll();
        toast("Entry deleted.");
      });
      host.append(div);
    });
}
$("#dream-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const id =
    $("#dream-id").value || crypto.randomUUID?.() || "dream-" + Date.now();
  const dream = {
    id,
    title: $("#dream-title").value.trim(),
    date: $("#dream-date").value,
    body: $("#dream-body").value.trim(),
  };
  DIMENSIONS.forEach((k) => (dream[k] = terms($("#dream-" + k).value)));
  if (!dream.title || !dream.body || !dream.date)
    return toast("Please add a title, date and dream.");
  const ix = state.dreams.findIndex((d) => d.id === id);
  if ($("#auto").checked) fillMissing(dream);
  const dreams = [...state.dreams];
  if (ix >= 0) dreams[ix] = dream;
  else dreams.push(dream);
  if (!commit({ dreams })) return;
  focusId = id;
  resetForm();
  renderAll();
  toast(ix >= 0 ? "Dream updated." : "Dream added to your private archive.");
});
$("#reset-dream").addEventListener("click", resetForm);
function download(filename, data) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$("#export-dreams").addEventListener("click", () =>
  download("dreamweb-journal.json", {
    format: "dreamweb-journal",
    version: 1,
    exported: new Date().toISOString(),
    dreams: state.dreams,
  }),
);
async function readJson(file) {
  if (!file || file.size > 20_000_000)
    throw Error("JSON file must be under 20 MB.");
  return JSON.parse(await file.text());
}
$("#import-dreams").addEventListener("change", async (event) => {
  try {
    const data = await readJson(event.target.files[0]);
    if (!Array.isArray(data.dreams)) throw Error("Invalid DreamWeb journal.");
    const validated = data.dreams.map((d, i) => {
      if (
        !d ||
        typeof d.title !== "string" ||
        typeof d.body !== "string" ||
        !validDate(d.date) ||
        d.title.length > 120 ||
        d.body.length > 12000
      )
        throw Error("Invalid dream at " + i);
      const item = {
        id:
          typeof d.id === "string" && d.id.length < 120
            ? d.id
            : crypto.randomUUID?.() || "import-" + i + "-" + Date.now(),
        title: d.title.slice(0, 120),
        date: d.date.slice(0, 10),
        body: d.body.slice(0, 12000),
      };
      if (!DIMENSIONS.some((k) => k in d)) return fillMissing(item);
      DIMENSIONS.forEach((k) => (item[k] = terms(d[k])));
      return item;
    });
    if (
      !confirm(
        "Import " +
          validated.length +
          " dreams? Entries with matching IDs will be replaced.",
      )
    )
      return;
    const merged = new Map(state.dreams.map((d) => [d.id, d]));
    validated.forEach((d) => merged.set(d.id, d));
    if (!commit({ dreams: [...merged.values()] })) return;
    renderAll();
    toast("Journal imported.");
  } catch (e) {
    toast("Import failed: " + e.message);
  } finally {
    event.target.value = "";
  }
});
function renderPacks() {
  const host = $("#pack-list");
  host.replaceChildren();
  if (!state.packs.length)
    host.innerHTML =
      '<div class="empty">No packs loaded yet. Import a JSON pack.</div>';
  state.packs.forEach((p) => {
    const item = document.createElement("div");
    item.className = "pack-card";
    item.innerHTML =
      '<div class="pack-card-top"><div><h3>' +
      escapeHTML(p.name) +
      "</h3><p>" +
      escapeHTML(p.description) +
      '</p></div><button class="button ' +
      (p.id === state.activePack ? "primary" : "secondary") +
      '" type="button">' +
      (p.id === state.activePack ? "Active" : "Activate") +
      '</button></div><div class="pack-meta">' +
      p.entries.length +
      " STORIES · VERSION " +
      escapeHTML(p.version) +
      "</div>";
    item.querySelector("button").addEventListener("click", () => {
      if (!commit({ activePack: p.id })) return;
      renderAll();
      toast("Activated " + p.name);
    });
    host.append(item);
  });
  const sliders = $("#weight-controls");
  sliders.replaceChildren();
  DIMENSIONS.forEach((k) => {
    const row = document.createElement("div");
    row.className = "weight-row";
    const top = document.createElement("div");
    const name = document.createElement("span");
    name.textContent = LABELS[k];
    const output = document.createElement("output");
    output.textContent = state.weights[k];
    top.append(name, output);
    const input = document.createElement("input");
    input.type = "range";
    input.min = "0";
    input.max = "100";
    input.step = "5";
    input.value = state.weights[k];
    input.setAttribute("aria-label", LABELS[k]);
    input.addEventListener("input", () => {
      state.weights[k] = Number(input.value);
      output.textContent = input.value;
      save();
    });
    row.append(top, input);
    sliders.append(row);
  });
}
$("#reset-weights").addEventListener("click", () => {
  state.weights = { ...DEFAULT_WEIGHTS };
  save();
  renderAll();
  toast("Default weights restored.");
});
$("#import-pack").addEventListener("change", async (event) => {
  try {
    const input = await readJson(event.target.files[0]);
    const pack = validatePack(input);
    if (!pack.entries.length) throw Error("Empty pack");
    const existing = state.packs.findIndex((p) => p.id === pack.id);
    if (existing >= 0) {
      if (!confirm("Replace the installed " + pack.name + " pack?")) return;
    } else {
      if (state.packs.length >= 20) throw Error("Maximum of 20 packs.");
    }
    if (
      !commit({
        activePack: pack.id,
        packs: [...state.packs.filter((p) => p.id !== pack.id), pack],
      })
    )
      return;
    renderAll();
    toast("Pack imported: " + pack.name);
  } catch (e) {
    toast("Pack import failed: " + e.message);
  } finally {
    event.target.value = "";
  }
});
function renderLibrary() {
  const pack = activePack();
  const q = $("#library-search").value.trim().toLowerCase();
  const host = $("#library-list");
  host.replaceChildren();
  if (!pack) {
    host.innerHTML =
      '<div class="empty">Import a pack to begin exploring cultural texts.</div>';
    return;
  }
  const entries = pack.entries.filter((e) =>
    [
      e.title,
      e.summary,
      e.reading,
      e.sourceTitle,
      ...DIMENSIONS.flatMap((k) => e[k]),
    ]
      .join(" ")
      .toLowerCase()
      .includes(q),
  );
  if (!entries.length) {
    host.innerHTML = '<div class="empty">No matching entries.</div>';
    return;
  }
  entries.forEach((e) => {
    const item = document.createElement("article");
    item.className = "library-item";
    item.innerHTML =
      '<div class="eyebrow">' +
      escapeHTML(pack.name) +
      "</div><h3>" +
      escapeHTML(e.title) +
      "</h3><p>" +
      escapeHTML(e.summary) +
      '</p><p class="reading">' +
      escapeHTML(e.reading) +
      '</p><div class="tags">' +
      DIMENSIONS.map(
        (k) => "<p>" + LABELS[k] + " · " + escapeHTML(e[k].join(", ")) + "</p>",
      ).join("") +
      "</div>";
    const source = document.createElement("div");
    source.className = "source";
    const u = safeUrl(e.sourceUrl);
    if (u) {
      const a = document.createElement("a");
      a.href = u;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = e.sourceTitle || "Read source ↗";
      source.append(a);
    } else source.textContent = e.sourceTitle || "Curated entry";
    item.append(source);
    host.append(item);
  });
}
$("#library-search").addEventListener("input", renderLibrary);

function commit(patch) {
  const previous = state;
  state = { ...state, ...patch };
  if (save()) return true;
  state = previous;
  return false;
}
function fillMissing(d) {
  const tags = suggest(d.body, activePack());
  for (const k of DIMENSIONS) if (!d[k]?.length) d[k] = tags[k];
  return d;
}
$("#suggest").onclick = () => {
  const tags = suggest($("#dream-body").value, activePack());
  for (const k of DIMENSIONS) {
    const field = $("#dream-" + k);
    field.value = terms([...terms(field.value), ...tags[k]]).join(", ");
  }
  $("#auto").checked = false;
};
const modal = $("#preview"),
  raw = $("#raw"),
  notice = $("#notice");
let drafts = [];
function split() {
  drafts = splitJournal(raw.value, $("#order").value).map((d) =>
    fillMissing({ ...d, id: crypto.randomUUID() }),
  );
  notice.textContent =
    drafts.length +
    " drafts · Suggested annotations are editable. Rebuilding replaces draft edits.";
  const host = $("#drafts");
  host.replaceChildren();
  drafts.forEach((d, i) => {
    const box = document.createElement("fieldset");
    box.innerHTML =
      '<label><input type="checkbox" checked> Include entry ' +
      (i + 1) +
      "</label>";
    for (const key of ["date", "title", "body", ...DIMENSIONS]) {
      const label = document.createElement("label");
      label.textContent = LABELS[key] || key;
      const field = document.createElement(
        key === "body" ? "textarea" : "input",
      );
      if (key === "date") field.type = "date";
      field.value = Array.isArray(d[key]) ? d[key].join(", ") : d[key];
      field.oninput = () =>
        (d[key] = DIMENSIONS.includes(key) ? terms(field.value) : field.value);
      label.append(field);
      box.append(label);
    }
    box.querySelector("input").onchange = (e) => (d.skip = !e.target.checked);
    host.append(box);
  });
  for (const id of ["#draft-export", "#review .primary"])
    $(id).disabled = !drafts.length;
}
$("#upload").onclick = () => $("#document").click();
$("#document").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  $("#upload").disabled = true;
  try {
    raw.value = await extract(file);
    if (!raw.value.trim())
      throw Error("No text found. Try a plain text export.");
    split();
    modal.showModal();
  } catch (err) {
    toast(err.message);
  } finally {
    $("#upload").disabled = false;
  }
};
$("#split").onclick = split;
$("#cancel").onclick = () => modal.close();
modal.onclose = () => {
  raw.value = "";
  drafts = [];
  $("#drafts").replaceChildren();
};
for (const event of [raw, $("#order")])
  event.oninput = () => {
    notice.textContent = "Rebuild drafts to apply changes above.";
    $("#draft-export").disabled = $("#review .primary").disabled = true;
  };
function applyDrafts(exportOnly) {
  const items = drafts.filter((d) => !d.skip);
  if (
    !items.length ||
    items.some(
      (d) =>
        !validDate(d.date) ||
        !d.body.trim() ||
        !d.title.trim() ||
        d.title.length > 120 ||
        d.body.length > 12000,
    )
  ) {
    alert(
      "Select entries and check dates, titles (120 characters) and bodies (12,000 characters).",
    );
    return;
  }
  if (exportOnly)
    return download("dreamweb-import.json", {
      format: "dreamweb-journal",
      version: 1,
      dreams: items,
    });
  if (!commit({ dreams: [...state.dreams, ...items] }))
    return alert("Storage unavailable. Download selected JSON instead.");
  modal.close();
  focusId = items[0].id;
  renderAll();
  toast("Added " + items.length + " dreams.");
}
$("#review").onsubmit = (e) => {
  e.preventDefault();
  applyDrafts(false);
};
$("#draft-export").onclick = () => applyDrafts(true);
const examples = [
  [
    "The night ferry",
    "A bus crossed the ocean in darkness. A stranger guided me back to my house. I felt longing.",
  ],
  [
    "The thread",
    "I followed a thread through a maze. A sea creature chased me. I escaped through a door, afraid.",
  ],
  [
    "The flooded staircase",
    "I descended a staircase into darkness. My beloved stood beside a ship. I looked back and felt grief and longing.",
  ],
];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let moving = !reduced.matches;
reduced.onchange = () => {
  moving = !reduced.matches;
  renderWeb();
};
$("#demo").onclick = () => {
  demo = true;
  switchTab("web");
  window.scrollTo(0, 0);
};
$("#exit").onclick = () => {
  demo = false;
  renderWeb();
};
$("#drift").onclick = () => {
  moving = !moving;
  renderWeb();
};
$("#focus").onchange = (e) => {
  focusId = e.target.value;
  renderWeb();
};
$("#lens").onchange = (e) => {
  if (commit({ activePack: e.target.value })) renderAll();
};
let whole = false;
$("#whole").onclick = () => {
  whole = true;
  renderWeb();
};
$("#single").onclick = () => {
  whole = false;
  renderWeb();
};
$("#pattern").onchange = () => renderWeb();
function renderWeb(entryId) {
  stop();
  if ($("#tab-web").hidden) return;
  const pack = activePack();
  const dreams = demo
    ? examples.map(([title, body], i) => ({
        id: "sample-" + i,
        title,
        body,
        ...suggest(body, pack),
      }))
    : state.dreams;
  const current = dreams.find((d) => d.id === focusId) || dreams.at(-1);
  $("#focus").replaceChildren(
    ...dreams.map(
      (d) =>
        new Option(
          (demo ? "Example · " : d.date + " · ") + d.title,
          d.id,
          false,
          d === current,
        ),
    ),
  );
  $("#lens").replaceChildren(
    ...state.packs.map((p) => new Option(p.name, p.id, false, p === pack)),
  );
  $("#exit").hidden = !demo;
  $("#drift").textContent = moving ? "Pause motion" : "Enable motion";
  $("#whole").setAttribute("aria-pressed", String(whole));
  $("#single").setAttribute("aria-pressed", String(!whole));
  $("#focus").hidden = $("#drift").hidden = whole;
  $("#pattern").hidden = !whole;
  $("#lens").hidden = whole && $("#pattern").value !== "stories";
  $(".graph-legend").hidden = whole;
  $("#readings").textContent = whole ? "PATTERNS" : "READINGS";
  $("#caption").textContent = whole
    ? "RECURRENCE OVER TIME"
    : "PERSONAL MYTHOLOGY / ARCHIVE PORTRAIT";
  if (whole) {
    stop = () => {};
    archive({
      dreams,
      pack,
      weights: state.weights,
      demo,
      mode: $("#pattern").value,
      open: (id, story) => {
        whole = false;
        focusId = id;
        renderWeb(story);
        $("#tab-web .launch").scrollIntoView();
      },
    });
    return;
  }
  stop = atlas({
    entryId,
    dreams,
    current,
    pack,
    weights: state.weights,
    moving,
    demo,
    responses: state.responses || {},
    respond: (key, value) =>
      commit({ responses: { ...state.responses, [key]: value } }),
    center: (id) => {
      focusId = id;
      renderWeb();
    },
  });
}
function renderAll() {
  renderJournal();
  renderPacks();
  renderLibrary();
  renderWeb();
}
resetForm();
Promise.all(
  ["hellenic", "thresholds"].map(async (id) => {
    try {
      return validatePack(
        await (await fetch("./packs/" + id + ".json")).json(),
      );
    } catch {
      toast("Could not load " + id);
      return null;
    }
  }),
).then((packs) => {
  for (const p of packs)
    if (p && !state.packs.some((x) => x.id === p.id)) state.packs.push(p);
  renderAll();
});
