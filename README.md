# matnay.github.io
Personal Website

## Visitor globe

The globe at the bottom of the homepage (`js/visitor-globe.js`) draws `data/visitors.json`,
which the **Update visitor globe** GitHub Action (`.github/workflows/visitor-globe.yml`)
regenerates daily from Google Analytics. City coordinates come from
[GeoNames](https://www.geonames.org/) (CC BY 4.0).

One-time setup:

1. In [Google Cloud Console](https://console.cloud.google.com/), create (or pick) a project,
   enable the **Google Analytics Data API**, then create a **service account** and download a
   JSON key for it.
2. In Google Analytics, open **Admin → Property access management** and add the service
   account's email (`...@....iam.gserviceaccount.com`) with the **Viewer** role.
3. Note the numeric **Property ID** from **Admin → Property details** (not the `G-...` ID).
4. In this repo on GitHub, open **Settings → Secrets and variables → Actions** and add:
   - secret `GA_CREDENTIALS`: the full contents of the JSON key file
   - variable `GA_PROPERTY_ID`: the numeric property ID
5. Run the workflow once from the **Actions** tab (**Run workflow**) to fill in the globe.
