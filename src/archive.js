import { DIMENSIONS, LABELS, terms, connections } from "./engine.js";

// Index each tag once per dream. No dream-by-dream pairwise comparison.
export function patterns(dreams, mode, pack, weights) {
  const ordered = [...dreams].sort((a, b) =>
    (a.date || "").localeCompare(b.date || ""),
  );
  const index = new Map();
  function add(id, name, kind, i, score) {
    if (!index.has(id))
      index.set(id, { id, name, kind, hits: new Map(), sum: 0 });
    const p = index.get(id);
    p.hits.set(i, score);
    p.sum += score;
  }
  ordered.forEach((d, i) => {
    if (mode === "stories") {
      for (const c of connections([d], pack, weights))
        add(c.entryId, c.entryTitle, pack.name, i, c.score);
    } else {
      for (const k of mode === "all" ? DIMENSIONS : [mode]) {
        for (const tag of terms(d[k])) add(k + "|" + tag, tag, LABELS[k], i, 1);
      }
    }
  });
  const rows = [...index.values()]
    .filter((r) => r.hits.size >= 2)
    .sort(
      (a, b) =>
        b.hits.size - a.hits.size ||
        b.sum - a.sum ||
        a.name.localeCompare(b.name),
    );
  return { ordered, rows };
}

const $ = (id) => document.getElementById(id);
function el(parent, tag, text = "", cls = "") {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  parent.append(e);
  return e;
}
function svg(parent, tag, props, text = "") {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, val] of Object.entries(props)) e.setAttribute(key, val);
  e.textContent = text;
  parent.append(e);
  return e;
}
function clickable(g, name, fn) {
  g.setAttribute("aria-label", name);
  svg(g, "title", {}, name);
  g.onclick = fn;
  g.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fn();
    }
  };
}
const pct = (x) => Math.round(100 * x) + "%";
const short = (s) => (s.length > 17 ? s.slice(0, 16) + "…" : s);

export function archive({ dreams, mode, pack, weights, demo, open }) {
  const { ordered, rows } = patterns(dreams, mode, pack, weights);
  const n = ordered.length,
    stories = mode === "stories",
    color = stories ? "#e6bd78" : "#92d3bb";
  const area = $("graph-area"),
    list = $("connection-list"),
    portrait = $("portrait");
  for (const host of [area, list, portrait]) host.replaceChildren();
  list.parentElement.scrollTop = 0;
  $("graph-stats").textContent = n + " dreams";
  if (!n) {
    el(area, "p", "Add dreams or explore the examples in Journal.", "empty");
    return;
  }
  const chart = svg(area, "svg", {
    viewBox: "0 0 620 540",
    class: "archive-chart",
    "aria-label":
      "All dreams in order, linked to repeated " +
      (stories ? "stories" : "tags"),
  });
  const hint = el(
    area,
    "p",
    (demo
      ? "Fictional examples in sample order. "
      : "Oldest dream at the top, then clockwise. ") +
      "Each violet dot opens a dream. Select an inner node to trace its connections. " +
      (stories
        ? "Thicker links indicate higher scores."
        : "Links indicate exact saved tags, independent of pack weights."),
    "small-note",
  );
  const summary = el(list, "div", "", "evidence");
  const controls = el(list, "div");
  const directory = el(area, "details", "", "directory");
  el(directory, "summary", "All dreams · " + n);
  const name = (i) =>
    i + 1 + " · " + (ordered[i].date || "Example") + " · " + ordered[i].title;
  const directoryButtons = ordered.map((d, i) => {
    const btn = el(directory, "button", name(i), "icon-btn");
    btn.onclick = () => open(d.id);
    return btn;
  });
  const polar = (angle, r) => [
    310 + Math.sin(angle) * r,
    270 - Math.cos(angle) * r,
  ];
  const points = ordered.map((_, i) => polar((i * 2 * Math.PI) / n, 224));
  const buttons = rows.map((p, j) => {
    const btn = el(controls, "button", p.name, "connection");
    el(btn, "span", p.hits.size + " / " + n, "score");
    el(btn, "small", p.kind);
    btn.onclick = () => {
      select(j);
      list.parentElement.scrollTop = 0;
    };
    return btn;
  });
  function select(j) {
    const active = rows[j];
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === j)));
    directoryButtons.forEach((b, i) =>
      b.classList.toggle("linked", !!active?.hits.has(i)),
    );
    summary.replaceChildren();
    portrait.replaceChildren();
    chart.replaceChildren();
    if (!active) {
      const reason =
        n < 2
          ? "Add a second dream to compare entries."
          : "Nothing repeats in this view. Try another category or review your tags.";
      el(summary, "p", reason);
      el(portrait, "p", reason);
    } else {
      el(summary, "div", active.kind, "eyebrow");
      el(summary, "h3", active.name);
      el(
        summary,
        "p",
        active.hits.size +
          " of " +
          n +
          " dreams · " +
          pct(active.hits.size / n),
      );
      const links = el(summary, "div", "", "linked-dreams");
      for (const [i, v] of active.hits) {
        const b = el(
          links,
          "button",
          name(i) + (stories ? " · " + (v * 100).toFixed(1) + "%" : ""),
          "icon-btn",
        );
        b.onclick = () =>
          open(
            ordered[i].id,
            stories && active?.hits.has(i) ? active.id : undefined,
          );
      }
      timeline(portrait, active, ordered, demo);
    }
    const top = rows.slice(0, 6);
    if (j >= 6) top[5] = active;
    const hubs = top.map((p, k) =>
      polar((2 * Math.PI * k) / top.length, top.length === 1 ? 0 : 125),
    );
    for (const r of [125, 224])
      svg(chart, "circle", {
        cx: 310,
        cy: 270,
        r,
        stroke: "#514960",
        fill: "none",
        "stroke-dasharray": r === 125 ? "2 6" : "none",
      });
    // Combine edges into paths by strength, keeping DOM size independent of link count.
    for (const selected of [false, true]) {
      const paths = new Map();
      top.forEach((p, k) => {
        if ((p === active) !== selected) return;
        for (const [i, v] of p.hits) {
          const weight = stories ? 1 + Math.round(5 * Math.sqrt(v)) : 2;
          paths.set(
            weight,
            (paths.get(weight) || "") +
              "M" +
              points[i].join(" ") +
              "L" +
              hubs[k].join(" "),
          );
        }
      });
      for (const [w, d] of paths)
        svg(chart, "path", {
          d,
          stroke: color,
          fill: "none",
          "stroke-width": w,
          opacity: selected ? Math.min(0.8, 12 / Math.sqrt(n)) : 0.13,
        });
    }
    points.forEach(([x, y], i) => {
      const hit = active?.hits.has(i),
        r = Math.max(1, Math.min(11, 560 / n));
      const g = svg(chart, "g", {
        class: "graph-node",
        role: "button",
        tabindex: 0,
      });
      svg(g, "circle", {
        cx: x,
        cy: y,
        r,
        fill: hit ? "#decfff" : "#8777a5",
        stroke: hit ? "white" : "none",
      });
      if (n <= 42) {
        const [tx, ty] = polar((i * 2 * Math.PI) / n, 249);
        svg(
          g,
          "text",
          {
            x: tx,
            y: ty + 5,
            fill: "#d8cee9",
            "text-anchor": "middle",
            "font-size": 14,
          },
          i + 1,
        );
      }
      clickable(g, name(i), () =>
        open(
          ordered[i].id,
          stories && active?.hits.has(i) ? active.id : undefined,
        ),
      );
    });
    top.forEach((p, k) => {
      const [x, y] = hubs[k],
        idx = rows.indexOf(p);
      const g = svg(chart, "g", {
        class: "graph-node",
        role: "button",
        tabindex: 0,
      });
      const r = 12 + 11 * Math.sqrt(p.hits.size / n);
      svg(g, "circle", {
        cx: x,
        cy: y,
        r: r + 6,
        fill: color,
        opacity: p === active ? 0.25 : 0.06,
      });
      svg(g, "circle", {
        cx: x,
        cy: y,
        r,
        fill: "#171620",
        stroke: color,
        "stroke-width": p === active ? 3 : 1,
      });
      svg(
        g,
        "text",
        { x, y: y + 5, fill: color, "text-anchor": "middle", "font-size": 15 },
        p.hits.size,
      );
      svg(
        g,
        "text",
        {
          x,
          y: y + r + 20,
          fill: "#f5ecdf",
          stroke: "#15141d",
          "stroke-width": 5,
          "paint-order": "stroke",
          "text-anchor": "middle",
          "font-size": 14,
        },
        short(p.name),
      );
      clickable(g, p.kind + " · " + p.name, () => {
        select(idx);
        list.parentElement.scrollTop = 0;
        chart.querySelectorAll("g")[n + k].focus({ preventScroll: true });
      });
    });
    if (!top.length)
      svg(
        chart,
        "text",
        { x: 310, y: 275, "text-anchor": "middle", fill: "#d8cee9" },
        n + " recorded " + (n === 1 ? "dream" : "dreams"),
      );
  }
  hint.textContent +=
    " Showing up to six of " +
    rows.length +
    " recurring patterns. Choose another from the list to bring it into view.";
  select(0);
}

function timeline(host, row, ordered, demo) {
  el(host, "h2", row.name);
  const groups = new Map();
  const years = new Set(ordered.map((d) => d.date?.slice(0, 4)));
  ordered.forEach((d, i) => {
    const period = demo
      ? "Example " + (i + 1)
      : d.date?.slice(0, years.size > 1 ? 4 : 7) || "Undated";
    if (!groups.has(period)) groups.set(period, { count: 0, hits: 0 });
    const g = groups.get(period);
    g.count++;
    if (row.hits.has(i)) g.hits++;
  });
  el(
    host,
    "p",
    demo
      ? "Presence in each fictional example."
      : "Share of recorded dreams containing this pattern by " +
          (years.size > 1 ? "year" : "month") +
          ". Missing periods have no entries. Small samples can produce large swings.",
    "muted",
  );
  for (const [label, g] of groups) {
    const line = el(host, "div", "", "period-row");
    el(line, "span", label);
    const bar = el(line, "div", "", "period-track");
    el(bar, "div").style.width = pct(g.hits / g.count);
    el(line, "span", g.hits + " / " + g.count + " · " + pct(g.hits / g.count));
  }
}
