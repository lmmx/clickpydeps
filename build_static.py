import json
from pathlib import Path

import polars as pl


def build(out: Path = Path("site"), top_n: int = 5000):
    out.mkdir(exist_ok=True)

    df = pl.read_csv("pypi_package_deps_by_cohort.csv")
    df = df.with_columns(pl.col("dep_count").cast(pl.Int64))

    years = sorted(df["cohort_year"].unique().to_list())
    final_year = max(years)

    # Build per-package { year: count }
    pkg_counts: dict[str, dict[int, int]] = {}
    for row in df.iter_rows(named=True):
        pkg_counts.setdefault(row["dependency"], {})[row["cohort_year"]] = row[
            "dep_count"
        ]

    # Rank by final-year count, take top N
    ranked = sorted(
        pkg_counts.items(),
        key=lambda x: x[1].get(final_year, 0),
        reverse=True,
    )[:top_n]

    packages = []
    for name, by_year in ranked:
        counts = [by_year.get(y, 0) for y in years]
        packages.append([name, counts])

    data = {"years": years, "packages": packages}
    (out / "data.json").write_text(json.dumps(data, separators=(",", ":")))
    print(f"Wrote {len(packages)} packages across {years} → {out / 'data.json'}")


if __name__ == "__main__":
    build()
