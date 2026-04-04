async function init() {
  const data = await (await fetch("data.json")).json();

  const fmt = (v) => {
    if (v == null) return "";
    if (v === 0) return "–";
    if (Math.abs(v) > 100) {
      return `<strong class="${v > 0 ? "up big" : "down big"}">
        ${v > 0 ? "▲" : "▼"} ${Math.abs(v)}
      </strong>`;
    }
    return v > 0
      ? `<span class="up">▲ ${v}</span>`
      : `<span class="down">▼ ${Math.abs(v)}</span>`;
  };

  new gridjs.Grid({
    columns: [
      { name: "Rank (2026)", width: "110px" },
      {
        name: "Package",
        formatter: (_, row) => {
          const name = row.cells[1].data;
          return gridjs.html(
            `<a href="https://pypi.org/project/${name}" target="_blank">${name}</a>`
          );
        }
      },
      {
        name: "Δ 2020 → 2026",
        formatter: v => gridjs.html(fmt(v)),
      },
      {
        name: "Δ 2024 → 2026",
        formatter: v => gridjs.html(fmt(v)),
      },
    ],
    data: data.map(r => [
      r.rank_2026,
      r.name,
      r.delta_20_26,
      r.delta_24_26,
    ]),
    search: true,
    sort: true,
    pagination: { limit: 50 },
  }).render(document.getElementById("table"));
}

init();
