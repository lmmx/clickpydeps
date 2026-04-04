import polars as pl

# Load CSVs
df_2020 = pl.read_csv("package_deps_since_2020/2_package_deps_since_2020.csv")
df_2024 = pl.read_csv("package_deps_since_2024/2_package_deps_since_2020.csv")
df_2026 = pl.read_csv("package_deps_since_2026/2_package_deps_since_2020.csv")


# Compute ranks based on package_count (descending)
def add_rank(df, year):
    return df.with_columns(
        [pl.col("package_count").rank("dense", descending=True).alias(f"rank_{year}")]
    )


df_2020 = add_rank(df_2020, 2020)
df_2024 = add_rank(df_2024, 2024)
df_2026 = add_rank(df_2026, 2026)

# Merge datasets (inner join to keep only packages present in both)
df_2020_2026 = df_2020.join(df_2026, on="dependency_clean", how="inner")
df_2024_2026 = df_2024.join(df_2026, on="dependency_clean", how="inner")

# Compute signed rank change
df_2020_2026 = df_2020_2026.with_columns(
    [
        (pl.col("rank_2020").cast(pl.Int32) - pl.col("rank_2026").cast(pl.Int32)).alias(
            "rank_change_2020_to_2026"
        )
    ]
)
df_2024_2026 = df_2024_2026.with_columns(
    [
        (pl.col("rank_2024").cast(pl.Int32) - pl.col("rank_2026").cast(pl.Int32)).alias(
            "rank_change_2024_to_2026"
        )
    ]
)

# Select relevant columns and sort by rank change (descending = biggest drop first)
df_2020_2026_result = df_2020_2026.select(
    ["dependency_clean", "rank_2020", "rank_2026", "rank_change_2020_to_2026"]
).sort("rank_change_2020_to_2026", descending=True)

df_2024_2026_result = df_2024_2026.select(
    ["dependency_clean", "rank_2024", "rank_2026", "rank_change_2024_to_2026"]
).sort("rank_change_2024_to_2026", descending=True)

# Write to CSV
df_2020_2026_result.write_csv("rank_change_2020_to_2026.csv")
df_2024_2026_result.write_csv("rank_change_2024_to_2026.csv")

print("CSV files written:")
print("- rank_change_2020_to_2026.csv")
print("- rank_change_2024_to_2026.csv")
