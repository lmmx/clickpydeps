WITH serious_packages AS (
    -- 3+ published versions = not a throwaway
    SELECT name
    FROM pypi.projects
    GROUP BY name
    HAVING count() >= 3
),
earliest_releases AS (
    SELECT *
    FROM (
        SELECT *,
               toYear(upload_time) AS cohort_year,
               row_number() OVER (PARTITION BY name ORDER BY upload_time ASC) AS rn
        FROM pypi.projects
        WHERE name IN (SELECT name FROM serious_packages)
    )
    WHERE rn = 1
      AND cohort_year BETWEEN 2019 AND 2026
)
SELECT
    cohort_year,
    lower(
        splitByChar('~', splitByChar('=', splitByChar(';', splitByChar(' ', splitByChar('!', splitByChar('>', splitByChar('<', splitByChar('[', arrayJoin(requires_dist))[1])[1])[1])[1])[1])[1])[1])[1]
    ) AS dependency,
    count(*) AS dep_count
FROM earliest_releases
GROUP BY cohort_year, dependency
HAVING dep_count >= 5
ORDER BY cohort_year, dep_count DESC
