"""Export visitor locations from Google Analytics 4 to data/visitors.json.

Runs daily from .github/workflows/visitor-globe.yml. GA4 reports city and
country but not coordinates, so each city is placed using the GeoNames
cities15000 gazetteer (CC BY 4.0, https://www.geonames.org/).

Environment:
  GA_PROPERTY_ID   numeric GA4 property ID (Admin > Property details), not the G-... measurement ID
  GOOGLE_APPLICATION_CREDENTIALS  path to a service-account JSON key with Viewer access to the property
  GEONAMES_FILE    optional path to an already downloaded cities15000.txt
"""

import datetime as dt
import io
import json
import os
import sys
import unicodedata
import urllib.request
import zipfile

GEONAMES_URL = "https://download.geonames.org/export/dump/cities15000.zip"
OUT_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "visitors.json")
# Earliest date the GA4 Data API accepts; returns everything the property has.
START_DATE = "2015-08-14"


def norm(name):
    name = unicodedata.normalize("NFKD", name)
    name = "".join(c for c in name if not unicodedata.combining(c))
    return " ".join(name.lower().replace("-", " ").replace("'", "").split())


def load_gazetteer(path=None):
    """Return {(normalized city name, ISO2 country): (lat, lon, population)}, keeping the most populous match."""
    if path:
        text = open(path, encoding="utf-8").read()
    else:
        with urllib.request.urlopen(GEONAMES_URL, timeout=120) as resp:
            data = resp.read()
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            text = zf.read("cities15000.txt").decode("utf-8")

    places = {}
    for line in text.splitlines():
        f = line.split("\t")
        if len(f) < 15:
            continue
        name, ascii_name, alt_names = f[1], f[2], f[3]
        lat, lon, cc, pop = float(f[4]), float(f[5]), f[8], int(f[14] or 0)
        names = {name, ascii_name, *[a for a in alt_names.split(",") if a]}
        for n in names:
            key = (norm(n), cc)
            # Primary names win over alternate names, then larger population wins.
            primary = n in (name, ascii_name)
            rank = (primary, pop)
            if key not in places or rank > places[key][3]:
                places[key] = (lat, lon, pop, rank)
    return places


def fetch_ga_rows(property_id):
    from google.analytics.data_v1beta import BetaAnalyticsDataClient
    from google.analytics.data_v1beta.types import DateRange, Dimension, Metric, RunReportRequest

    client = BetaAnalyticsDataClient()
    rows, offset, limit = [], 0, 10000
    while True:
        resp = client.run_report(
            RunReportRequest(
                property=f"properties/{property_id}",
                dimensions=[Dimension(name="city"), Dimension(name="country"), Dimension(name="countryId")],
                metrics=[Metric(name="sessions")],
                date_ranges=[DateRange(start_date=START_DATE, end_date="today")],
                limit=limit,
                offset=offset,
            )
        )
        for r in resp.rows:
            city, country, cc = (d.value for d in r.dimension_values)
            rows.append((city, country, cc, int(r.metric_values[0].value)))
        offset += limit
        if offset >= resp.row_count:
            return rows


def build(rows, places):
    points, unplaced = {}, 0
    countries = set()
    total = 0
    for city, country, cc, visits in rows:
        total += visits
        if country and country != "(not set)":
            countries.add(country)
        hit = None if city in ("", "(not set)") else places.get((norm(city), cc))
        if not hit:
            unplaced += visits
            continue
        key = (city, cc)
        if key in points:
            points[key]["visits"] += visits
        else:
            points[key] = {
                "city": city,
                "country": country,
                "lat": round(hit[0], 3),
                "lng": round(hit[1], 3),
                "visits": visits,
            }
    return {
        "updated": dt.date.today().isoformat(),
        "since": START_DATE,
        "total_visits": total,
        "countries": len(countries),
        "unplaced_visits": unplaced,
        "points": sorted(points.values(), key=lambda p: -p["visits"]),
    }


def main():
    property_id = os.environ.get("GA_PROPERTY_ID", "").strip()
    if not property_id.isdigit():
        sys.exit("GA_PROPERTY_ID must be the numeric GA4 property ID (not the G-... measurement ID).")
    places = load_gazetteer(os.environ.get("GEONAMES_FILE"))
    result = build(fetch_ga_rows(property_id), places)
    try:
        with open(OUT_PATH, encoding="utf-8") as fh:
            previous = json.load(fh)
    except (OSError, ValueError):
        previous = {}
    if {**previous, "updated": None} == {**result, "updated": None}:
        print("Visitor data unchanged.")
        return
    with open(OUT_PATH, "w", encoding="utf-8") as fh:
        json.dump(result, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print(
        f"{result['total_visits']} visits, {len(result['points'])} cities, "
        f"{result['countries']} countries, {result['unplaced_visits']} visits without a city"
    )


if __name__ == "__main__":
    main()
