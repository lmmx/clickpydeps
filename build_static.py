import json
from pathlib import Path

import polars as pl


def build(out: Path = Path("site")):
    out.mkdir(exist_ok=True)

    df_20 = pl.read_csv("rank_change_2020_to_2026.csv")
    df_24 = pl.read_csv("rank_change_2024_to_2026.csv")

    # rename for sanity
    df_20 = df_20.rename(
        {
            "dependency_clean": "name",
            "rank_change_2020_to_2026": "delta_20_26",
        }
    )

    df_24 = df_24.rename(
        {
            "dependency_clean": "name",
            "rank_change_2024_to_2026": "delta_24_26",
        }
    )

    # join on name
    df = df_20.join(
        df_24.select(["name", "rank_2024", "delta_24_26"]),
        on="name",
        how="left",
    )

    # sort by current rank
    df = df.sort("rank_2026")

    rows = df.select(
        [
            "rank_2026",
            "name",
            "rank_2020",
            "rank_2024",
            "delta_20_26",
            "delta_24_26",
        ]
    ).to_dicts()

    (out / "data.json").write_text(json.dumps(rows, separators=(",", ":")))

    print(f"✓ wrote {len(rows)} rows → {out/'data.json'}")


if __name__ == "__main__":
    build()
