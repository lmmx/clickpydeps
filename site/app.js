import {
  prepareWithSegments,
  layoutWithLines,
  walkLineRanges,
} from "https://esm.sh/@chenglou/pretext";

let data = null;
let ranks = {};
let state = { baseYearIdx: 0, sortMode: "rank", sortAsc: true, dispMode: "cells", displayCount: 500 };

// ── Color ──────────────────────────────────────
//
// Negative delta traverses hue 52 → 8 (lemon → peach → coral).
// Positive delta traverses hue 168 → 138 (mint → teal → green).
// Intensity rises with |delta|. Fills stay pastel (high L), text
// colors stay readable (low L). Zero delta is white / light grey.

function deltaHSL(delta, maxDelta, target) {
  if (delta === null) {
    return target === "fill" ? "hsl(35,40%,94%)" : "hsl(35,30%,62%)";
  }
  if (delta === 0) {
    return target === "fill" ? "hsl(40,100%,98%)" : "hsl(35,25%,55%)";
  }

  const t = Math.min(Math.abs(delta) / Math.max(maxDelta, 1), 1);
  const e = Math.pow(t, 0.38);
  let h, s, l;

  if (delta < 0) {
    // Warm peach (35) → hot coral (8) → cherry red (352)
    h = 35 - e * 43;
    if (h < 0) h += 360;
    s = 90 + e * 5;
    l = target === "fill" ? 90 - e * 12 : 52 - e * 14;
  } else {
    // Pale lime (140) → vivid emerald (155)
    h = 140 + e * 15;
    s = 55 + e * 35;
    l = target === "fill" ? 89 - e * 17 : 42 - e * 10;
  }

  return `hsl(${Math.round(h)},${Math.round(s)}%,${Math.round(l)}%)`;
}

function deltaBorder(delta, maxDelta) {
  if (delta === null) return "hsl(35,30%,86%)";
  if (delta === 0) return "hsl(40,50%,90%)";

  const t = Math.min(Math.abs(delta) / Math.max(maxDelta, 1), 1);
  const e = Math.pow(t, 0.38);

  if (delta < 0) {
    let h = 35 - e * 43;
    if (h < 0) h += 360;
    return `hsl(${Math.round(h)},${Math.round(75 + e * 12)}%,${Math.round(80 - e * 16)}%)`;
  }
  const h = 140 + e * 15;
  return `hsl(${Math.round(h)},${Math.round(45 + e * 25)}%,${Math.round(76 - e * 16)}%)`;
}

// ── Font size for text mode ────────────────────
// Top packages get bigger text — visual hierarchy via rank.

function rankFontSize(rank, total) {
  if (rank <= 5) return 26;
  if (rank <= 15) return 21;
  if (rank <= 40) return 17;
  if (rank <= 80) return 14;
  if (rank <= 150) return 12.5;
  return 11;
}

// ── Pretext measurement cache ──────────────────
//
// In text mode each package name is measured through Pretext so the
// inline spans carry a pixel-accurate intrinsic width. This is where
// Pretext earns its keep in a DOM context: cross-browser-consistent
// widths (7680/7680 accuracy) let the inline flow land identically
// on Chrome, Safari, and Firefox.

const measured = new Map();

function measureName(name, fontSize) {
  const key = `${name}@${fontSize}`;
  if (measured.has(key)) return measured.get(key);

  const font = `600 ${fontSize}px Inter`;
  const prepared = prepareWithSegments(name, font);
  let naturalWidth = 0;
  walkLineRanges(prepared, 99999, (line) => {
    if (line.width > naturalWidth) naturalWidth = line.width;
  });

  // For long hyphenated names, also measure broken at hyphens to see
  // if a compact two-line block would be tighter than the full slug.
  let brokenLines = null;
  if (name.includes("-") && naturalWidth > 110) {
    const brokenText = name.replace(/-/g, "-\n");
    const brokenPrep = prepareWithSegments(brokenText, font, {
      whiteSpace: "pre-wrap",
    });
    const { lines } = layoutWithLines(brokenPrep, 200, fontSize * 1.3);
    brokenLines = lines;
  }

  const result = { naturalWidth, brokenLines, font };
  measured.set(key, result);
  return result;
}

// ── Data ───────────────────────────────────────

async function init() {
  const resp = await fetch("data.json");
  data = await resp.json();
  computeRanks();
  drawLegend();
  bindControls();
  render();
}

function computeRanks() {
  for (let yi = 0; yi < data.years.length; yi++) {
    const year = data.years[yi];
    const sorted = data.packages
      .map(([name, counts]) => ({ name, count: counts[yi] }))
      .filter((p) => p.count > 0)
      .sort((a, b) => b.count - a.count);
    ranks[year] = {};
    sorted.forEach((p, i) => { ranks[year][p.name] = i + 1; });
  }
}

function baseYear() { return data.years[state.baseYearIdx]; }
function finalYear() { return data.years[data.years.length - 1]; }

function getDelta(name) {
  const from = ranks[baseYear()]?.[name];
  const to = ranks[finalYear()]?.[name];
  if (!from || !to) return null;
  return from - to;
}

// ── Render ─────────────────────────────────────

function render() {
  const viz = document.getElementById("viz");
  const fy = finalYear();
  const displayPkgs = data.packages.slice(0, state.displayCount);

  const items = displayPkgs
    .filter(([name]) => ranks[fy]?.[name])
    .map(([name, counts]) => ({
      name,
      rank: ranks[fy][name],
      delta: getDelta(name),
      count: counts[counts.length - 1],
    }));

  let maxDelta = 0;
  for (const p of items) {
    if (p.delta !== null) maxDelta = Math.max(maxDelta, Math.abs(p.delta));
  }

  sortItems(items, maxDelta);
  viz.innerHTML = "";

  if (state.dispMode === "cells") {
    viz.className = "mode-cells";
    renderCells(viz, items, maxDelta);
  } else {
    viz.className = "mode-text";
    renderText(viz, items, maxDelta);
  }
}

function sortItems(items) {
  items.sort((a, b) => {
    let cmp = 0;
    if (state.sortMode === "rank") {
      cmp = a.rank - b.rank;
    } else if (state.sortMode === "alpha") {
      cmp = a.name.localeCompare(b.name);
    } else {
      const da = a.delta ?? (state.sortAsc ? -Infinity : Infinity);
      const db = b.delta ?? (state.sortAsc ? -Infinity : Infinity);
      cmp = db - da;
    }
    return state.sortAsc ? cmp : -cmp;
  });
}

// ── Cell mode ──────────────────────────────────

function renderCells(container, items, maxDelta) {
  for (const item of items) {
    const el = document.createElement("div");
    el.className = "cell";
    el.textContent = item.name;
    el.style.backgroundColor = deltaHSL(item.delta, maxDelta, "fill");
    el.style.borderColor = deltaBorder(item.delta, maxDelta);
    el.style.color = deltaHSL(item.delta, maxDelta, "text");
    attachTooltip(el, item);
    container.appendChild(el);
  }
}

// ── Text mode ──────────────────────────────────
//
// Names flow as inline text — like prose — with font size encoding
// rank and color encoding delta. Each name takes exactly the space
// it needs, measured by Pretext. Long hyphenated names that exceed
// ~110px break at hyphens into a compact inline-block.

function renderText(container, items, maxDelta) {
  const total = items.length;

  for (const item of items) {
    const fontSize = rankFontSize(item.rank, total);
    const color = deltaHSL(item.delta, maxDelta, "text");
    const m = measureName(item.name, fontSize);

    const el = document.createElement("span");
    el.style.color = color;
    el.style.fontSize = fontSize + "px";

    if (m.brokenLines && m.brokenLines.length > 1) {
      // Compact multi-line block for long hyphenated names
      el.className = "tname tname-block";
      el.style.display = "inline-block";
      el.style.verticalAlign = "top";
      el.style.lineHeight = "1.25";
      el.innerHTML = m.brokenLines.map((l) => l.text).join("<br>");
    } else {
      el.className = "tname";
      el.textContent = item.name;
    }

    attachTooltip(el, item);
    container.appendChild(el);
  }
}

// ── Tooltip ────────────────────────────────────

function attachTooltip(el, item) {
  let tip = null;
  el.addEventListener("mouseenter", () => {
    const fromRank = ranks[baseYear()]?.[item.name];
    const d = item.delta;
    tip = document.createElement("div");
    tip.className = "tip";

    let inner = `<span class="tip-name">${item.name}</span><br>`;
    if (fromRank && d !== null) {
      const cls = d > 0 ? "tip-delta-up" : d < 0 ? "tip-delta-down" : "";
      const sign = d > 0 ? "+" : "";
      inner += `#${fromRank} → #${item.rank} `;
      inner += `<span class="${cls}">(${sign}${d})</span><br>`;
    } else {
      inner += `new in ${finalYear()} cohort → #${item.rank}<br>`;
    }
    inner += `${item.count.toLocaleString()} dependents`;
    tip.innerHTML = inner;
    document.body.appendChild(tip);

    const rect = el.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    tip.style.left = rect.left + rect.width / 2 - tipRect.width / 2 + "px";
    tip.style.top = rect.top - tipRect.height - 8 + window.scrollY + "px";
  });
  el.addEventListener("mouseleave", () => {
    if (tip) { tip.remove(); tip = null; }
  });
}

// ── Legend ──────────────────────────────────────

function drawLegend() {
  const canvas = document.getElementById("legendCanvas");
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const maxFake = 100;

  for (let x = 0; x < w; x++) {
    const t = x / (w - 1);
    const fakeDelta = (t - 0.5) * 2 * maxFake;
    ctx.fillStyle = deltaHSL(fakeDelta, maxFake, "fill");
    ctx.fillRect(x, 0, 1, h);
  }
}

// ── Controls ───────────────────────────────────

function bindControls() {
  const slider = document.getElementById("yearSlider");
  slider.max = data.years.length - 2;
  state.baseYearIdx = parseInt(slider.value);

  function updateYearLabel() {
    document.getElementById("yrDisplay").textContent =
      `${baseYear()} → ${finalYear()}`;
  }
  updateYearLabel();

  slider.addEventListener("input", () => {
    state.baseYearIdx = parseInt(slider.value);
    updateYearLabel();
    render();
  });

  document.querySelectorAll("[data-sort]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.sort;
      if (state.sortMode === mode) {
        state.sortAsc = !state.sortAsc;
      } else {
        state.sortMode = mode;
        state.sortAsc = true;
      }
      updateSortLabels();
      render();
    });
  });

  document.querySelectorAll("[data-disp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-disp]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.dispMode = btn.dataset.disp;
      render();
    });
  });

  const countInput = document.getElementById("displayCount");
  const countLabel = document.getElementById("countDisplay");
  countInput.max = data.packages.length;
  countLabel.textContent = state.displayCount.toLocaleString();

  countInput.addEventListener("input", () => {
    state.displayCount = parseInt(countInput.value);
    countLabel.textContent = state.displayCount.toLocaleString();
    render();
  });

  document.getElementById("countTotal").textContent = `of ${data.packages.length.toLocaleString()}`;
}

function updateSortLabels() {
  document.querySelectorAll("[data-sort]").forEach((btn) => {
    const mode = btn.dataset.sort;
    const active = state.sortMode === mode;
    btn.classList.toggle("active", active);

    if (mode === "alpha") {
      btn.textContent = active ? (state.sortAsc ? "A–Z" : "Z–A") : "A–Z";
    } else {
      const label = mode === "rank" ? "Rank (2026)" : "Delta";
      btn.textContent = active
        ? `${label} ${state.sortAsc ? "↑" : "↓"}`
        : `${label} ↑`;
    }
  });
}

init();
