const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
export function splitJournal(raw, order = "DMY") {
  const rows = [];
  let body = [];
  function flush() {
    const text = body.join("\n").trim();
    if (text)
      rows.push({ date, body: text, title: text.split("\n")[0].slice(0, 65) });
    body = [];
  }
  let date = "";
  for (const line of raw.replace(/\r\n?/g, "\n").split("\n")) {
    const s = line.replace(/\u200b/g, "").trim();
    const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    const us = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    const words = s.match(/^([a-z]+)\s+(\d{1,2}),?\s+(\d{4})$/i);
    let y, m, d;
    if (iso) [, y, m, d] = iso;
    else if (us) {
      [, d, m, y] = us;
      if (+m > 12 || (+d <= 12 && order === "MDY")) [d, m] = [m, d];
    } else if (words && months.includes(words[1].slice(0, 3).toLowerCase())) {
      y = words[3];
      m = months.indexOf(words[1].slice(0, 3).toLowerCase()) + 1;
      d = words[2];
    } else {
      body.push(line);
      continue;
    }
    const next = [
      y,
      String(m).padStart(2, "0"),
      String(d).padStart(2, "0"),
    ].join("-");
    if (!validDate(next)) {
      body.push(line);
      continue;
    }
    if (!rows.length && !date && /^dream journal$/i.test(body.join(" ").trim()))
      body = [];
    flush();
    date = next;
  }
  flush();
  return rows;
}
export function validDate(s) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
  );
}
export async function extract(file) {
  if (!file || file.size > 20e6) throw Error("Choose a file under 20 MB.");
  if (/\.txt$/i.test(file.name)) return file.text();
  const data = new Uint8Array(await file.arrayBuffer());
  if (/\.docx$/i.test(file.name)) {
    const { unzipSync } = await import("../vendor/fflate.js");
    const path = "word/document.xml";
    const xml = unzipSync(data, {
      filter: (f) => f.name === path && f.originalSize < 12e6,
    })[path];
    if (!xml) throw Error("Cannot read this DOCX. Try a text export.");
    const doc = new DOMParser().parseFromString(
      new TextDecoder().decode(xml),
      "application/xml",
    );
    return Array.from(doc.getElementsByTagNameNS("*", "p"), (p) =>
      Array.from(p.getElementsByTagNameNS("*", "*"), (n) =>
        n.localName === "t"
          ? n.textContent
          : n.localName === "br"
            ? "\n"
            : n.localName === "tab"
              ? " "
              : "",
      ).join(""),
    ).join("\n");
  }
  if (!/\.pdf$/i.test(file.name)) throw Error("Choose PDF, DOCX or TXT.");
  const pdf = await import("../vendor/pdf.min.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "../vendor/pdf.worker.min.mjs",
    import.meta.url,
  ).href;
  const job = pdf.getDocument({
    data,
    isEvalSupported: false,
    useSystemFonts: true,
  });
  try {
    const doc = await job.promise,
      pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      const text = items
        .map((t) => (t.str || "") + (t.hasEOL ? "\n" : ""))
        .join("");
      if (!text.trim())
        throw Error(
          "No text on PDF page " + i + ". Remove blank pages or run OCR first.",
        );
      pages.push(text);
      page.cleanup();
    }
    return pages.join("\n");
  } finally {
    await job.destroy();
  }
}
