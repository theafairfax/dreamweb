import { connections, LABELS, DIMENSIONS } from "./engine.js";
const $ = (id) => document.getElementById(id);
function el(parent, tag, text = "", cls = "") {
  const n = document.createElement(tag);
  n.className = cls;
  n.textContent = text;
  parent.append(n);
  return n;
}
function svg(parent, tag, attrs) {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  parent.append(n);
  return n;
}
const percent = (v) => (v * 100).toFixed(1) + "%";
function evidence(c, w) {
  return DIMENSIONS.filter((k) => w[k]).flatMap((k) => {
    const { common, related } = c.dimensions[k];
    return [
      ...common.map((term) => ({ k, term, text: term + " · exact" })),
      ...related.map((r) => ({
        k,
        term: r.term,
        text: r.term + " ↔ " + r.target + " · " + r.group,
      })),
    ];
  });
}
export function atlas({
  entryId,
  dreams,
  current,
  pack,
  weights,
  moving,
  demo,
  responses,
  respond,
  center,
}) {
  const area = $("graph-area"),
    list = $("connection-list"),
    portrait = $("portrait");
  for (const n of [area, list, portrait]) n.replaceChildren();
  $("graph-stats").textContent = "";
  if (!current || !pack) {
    el(
      area,
      "p",
      !current
        ? "Add a dream or explore examples from Journal."
        : "Load a pack to explore.",
      "empty",
    );
    return () => {};
  }
  const matches = dreams.map((d) => connections([d], pack, weights));
  const rows = matches[dreams.indexOf(current)];
  $("graph-stats").textContent = rows.length + " matches";
  el(portrait, "div", demo ? "FICTIONAL EXAMPLES" : "YOUR JOURNAL", "eyebrow");
  const counts = new Map();
  matches.forEach((group) =>
    group.forEach((c) => {
      if (!counts.has(c.entryId))
        counts.set(c.entryId, {
          title: c.entryTitle,
          values: new Map(),
          sum: 0,
        });
      const r = counts.get(c.entryId);
      r.values.set(c.dreamId, c.score);
      r.sum += c.score;
    }),
  );
  const ranked = [...counts].sort(
    (a, b) => b[1].values.size - a[1].values.size || b[1].sum - a[1].sum,
  );
  if (ranked.length) {
    const [id, r] = ranked[0];
    const recurring = new Map();
    matches.forEach((group) => {
      const c = group.find((x) => x.entryId === id);
      if (c)
        for (const t of new Set(evidence(c, weights).map((e) => e.term)))
          recurring.set(t, (recurring.get(t) || 0) + 1);
    });
    const shared = [...recurring]
      .filter(([, n]) => n > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    el(
      portrait,
      "h2",
      r.title + " · " + r.values.size + " of " + dreams.length + " dreams",
    );
    el(
      portrait,
      "p",
      (shared.length
        ? "Repeated motifs include " +
          shared.map(([t, n]) => t + " (" + n + ")").join(", ") +
          ". How does their role change between dreams?"
        : "Compare the different details behind each match.") +
        " Rows rank stories by the number of matching dreams. Brighter cells mean more overlap. Select a cell to inspect it.",
      "muted",
    );
    const repeated = new Map();
    for (const d of dreams)
      for (const term of new Set(DIMENSIONS.flatMap((k) => d[k] || []))) {
        if (!repeated.has(term)) repeated.set(term, []);
        repeated.get(term).push(d);
      }
    const motifs = [...repeated]
      .filter(([, ds]) => ds.length > 1)
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 8);
    if (motifs.length) {
      const details = el(portrait, "details");
      el(details, "summary", "Recurring annotations across dreams");
      for (const [term, ds] of motifs) {
        el(details, "p", term + " · " + ds.length);
        for (const d of ds)
          el(details, "button", d.title, "icon-btn").onclick = () => {
            center(d.id);
            area.scrollIntoView({ block: "center" });
          };
      }
    }
    const scroll = el(portrait, "div", "", "matrix"),
      table = el(scroll, "table"),
      head = el(table, "tr");
    el(head, "th", pack.name);
    dreams.forEach((d, i) => {
      el(head, "th", String(i + 1)).title = d.title;
    });
    for (const [entryId, row] of ranked) {
      const tr = el(table, "tr");
      el(tr, "th", row.title);
      dreams.forEach((d, i) => {
        const v = row.values.get(d.id),
          cell = el(tr, "td");
        if (!v) return;
        const btn = el(cell, "button");
        btn.style.background =
          "rgba(217,175,107," + (0.14 + 0.86 * Math.sqrt(v)) + ")";
        btn.title =
          i + 1 + " · " + d.title + " / " + row.title + " / " + percent(v);
        btn.setAttribute("aria-label", btn.title);
        btn.onclick = () => {
          center(d.id);
          $("connection-list")
            .querySelectorAll(".connection")
            [matches[i].findIndex((c) => c.entryId === entryId)].click();
          area.scrollIntoView({ block: "center" });
        };
      });
    }
  } else
    el(
      portrait,
      "p",
      "No overlaps at these settings. Check the pack vocabulary and weights.",
    );
  el(
    area,
    "p",
    "Select a node to trace its neighbors. Wider dream–story links show stronger matches. Showing up to six stories and four motifs.",
    "small-note",
  );
  const detail = el(list, "div", "", "evidence");
  const buttons = rows.map((c, i) => {
    const b = el(list, "button", c.entryTitle, "connection");
    el(b, "span", percent(c.score), "score");
    b.onclick = () => select(i);
    return b;
  });
  function inspect(c) {
    detail.replaceChildren();
    list.parentElement.scrollTop = 0;
    el(detail, "div", demo ? "FICTIONAL EXAMPLE" : current.date, "eyebrow");
    el(detail, "h3", current.title);
    const excerpt = el(detail, "details");
    el(excerpt, "summary", "Read dream");
    el(excerpt, "p", current.body);
    if (!c) {
      el(
        detail,
        "p",
        "No overlap. Review the annotations or enable a weight in Packs.",
      );
      return;
    }
    el(detail, "h3", c.entryTitle + " · " + percent(c.score));
    el(detail, "p", c.entry.reading || c.entry.summary);
    for (const e of evidence(c, weights))
      el(detail, "div", LABELS[e.k] + " · " + e.text, "match");
    if (/^https?:\/\//i.test(c.entry.sourceUrl)) {
      const a = el(detail, "a", c.entry.sourceTitle || "Source ↗");
      a.href = c.entry.sourceUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    if (!demo) {
      const key = JSON.stringify([current.id, pack.id, c.entryId]);
      const input = el(detail, "select");
      input.setAttribute("aria-label", "Your response");
      for (const v of ["", "Resonates", "Coincidence", "Investigate"])
        input.add(new Option(v || "Your response…", v));
      input.value = responses[key] || "";
      input.onchange = () => {
        if (respond(key, input.value)) responses[key] = input.value;
        else input.value = responses[key] || "";
      };
    }
  }
  // A bounded neighborhood keeps labels legible. Selecting a lower-ranked
  // reading brings it into the graph without dropping it from the list.
  const chart = svg(area, "svg", {
    viewBox: "0 0 620 450",
    "aria-label": "Selected dream, matching stories and shared annotations",
  });
  area.prepend(chart);
  let frame,
    draw = () => {},
    chosen = 0,
    focused = "dream";
  function select(i, focus = "story" + i) {
    chosen = i;
    focused = focus;
    inspect(rows[i]);
    buttons.forEach((b, j) => b.classList.toggle("active", i === j));
    chart.replaceChildren();
    const nodes = [],
      edges = [];
    function node(id, title, x, y, color, r, click) {
      const n = { id, title, x, y, color, r, click };
      nodes.push(n);
      return n;
    }
    const root = node("dream", current.title, 310, 222, "#bca7ec", 20, () =>
      select(chosen, "dream"),
    );
    const visible = rows.slice(0, 6);
    if (i >= 6) visible[5] = rows[i];
    const motifs = new Map();
    visible.forEach((c, j) => {
      const idx = rows.indexOf(c),
        a = (j * 2 * Math.PI) / visible.length;
      const n = node(
        "story" + idx,
        c.entryTitle,
        310 + 200 * Math.cos(a),
        218 + 163 * Math.sin(a),
        "#dfba78",
        11,
        () => select(idx),
      );
      edges.push([root, n, c.score]);
      for (const e of evidence(c, weights)) {
        const key = e.term;
        if (!motifs.has(key)) motifs.set(key, { ...e, links: [] });
        if (!motifs.get(key).links.some((link) => link[0] === n))
          motifs.get(key).links.push([n, idx, c.score]);
      }
    });
    const priority = (m) =>
      Number(m.links.some((link) => link[1] === i)) * 10 + m.links.length;
    const top = [...motifs.values()]
      .sort((a, b) => priority(b) - priority(a))
      .slice(0, 4);
    top.forEach((m, j) => {
      const key = "motif:" + m.term;
      const n = node(
        key,
        m.term,
        310 + 107 * Math.cos(0.78 + j * 1.57),
        220 + 84 * Math.sin(0.78 + j * 1.57),
        "#90cbbc",
        7,
        () => {
          select(
            m.links.find((x) => x[1] === chosen)?.[1] ?? m.links[0][1],
            key,
          );
        },
      );
      edges.push([root, n, 0.1]);
      m.links.forEach(([story, , score]) => edges.push([n, story, score]));
    });
    const lit = new Set([focused]);
    for (const [a, b] of edges)
      if ([a.id, b.id].includes(focused)) {
        lit.add(a.id);
        lit.add(b.id);
      }
    for (let j = 0; j < 125; j++)
      svg(chart, "circle", {
        cx: (j * 173) % 620,
        cy: (j * j * 19) % 447,
        r: j % 4 === 0 ? 1 : 0.55,
        fill: "#cec3ff",
        opacity: 0.25,
      });
    for (const r of [105, 188])
      svg(chart, "circle", {
        cx: 310,
        cy: 220,
        r,
        stroke: "#ad9ad3",
        fill: "none",
        opacity: 0.14,
        "stroke-dasharray": "2 6",
      });
    const lines = edges.map(([a, b, s]) => {
      const on = a.id === focused || b.id === focused;
      return svg(chart, "line", {
        stroke: b.color,
        opacity: on ? 0.87 : 0.105,
        "stroke-width": on ? 1.25 + 6 * Math.sqrt(s) : 0.8,
        "stroke-linecap": "round",
      });
    });
    nodes.forEach((n) => {
      const g = (n.g = svg(chart, "g", {
        tabindex: 0,
        role: "button",
        "aria-label": n.title,
        class: "graph-node",
        opacity: lit.has(n.id) ? 1 : 0.33,
      }));
      svg(g, "title", {}).textContent = n.title;
      for (const [r, alpha] of [
        [n.r + 10, 0.07],
        [n.r + 4, 0.2],
        [n.r, 1],
      ])
        svg(g, "circle", {
          r,
          fill: n.color,
          opacity: alpha,
          stroke: focused === n.id ? "#fff" : "none",
        });
      const t = svg(g, "text", {
        y: n.r + 21,
        "text-anchor": "middle",
        fill: n.color,
        "font-size": 14,
        stroke: "#11121a",
        "stroke-width": 4,
        "paint-order": "stroke",
      });
      t.textContent =
        n.title.length > 21 ? n.title.slice(0, 19) + "…" : n.title;
      g.onclick = n.click;
      g.onkeydown = (e) => {
        if (["Enter", " "].includes(e.key)) {
          e.preventDefault();
          n.click();
          chart.querySelectorAll("g")[nodes.indexOf(n)]?.focus();
        }
      };
    });
    draw = (t) => {
      nodes.forEach((n, j) => {
        n.cx = n.x + (moving ? 6 * Math.sin(t / 2700 + j) : 0);
        n.cy = n.y + (moving ? 5 * Math.cos(t / 3300 + j * 3) : 0);
        n.g.setAttribute("transform", "translate(" + n.cx + " " + n.cy + ")");
      });
      edges.forEach(([a, b], j) => {
        const l = lines[j];
        l.setAttribute("x1", a.cx);
        l.setAttribute("y1", a.cy);
        l.setAttribute("x2", b.cx);
        l.setAttribute("y2", b.cy);
      });
    };
    draw(performance.now());
  }
  const target = rows.findIndex((c) => c.entryId === entryId);
  if (target >= 0) select(target);
  else select(0, "dream");
  let time = performance.now(),
    last = time;
  function tick(t) {
    if (!chart.matches(":hover,:focus-within")) {
      time += t - last;
      draw(time);
    }
    last = t;
    frame = requestAnimationFrame(tick);
  }
  if (moving) frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
