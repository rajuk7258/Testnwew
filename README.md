# EPIC Desk — secure spreadsheet lookup

A responsive web app for looking up an EPIC card number and displaying **all non-empty columns** from the matching Google Sheets row.

## Privacy and deployment model

This project intentionally does **not** publish the spreadsheet or query it directly from the browser. EPIC numbers and voter details can be personal information. The browser talks to a small authenticated server; Google credentials remain on that server. Do not deploy a public, unauthenticated lookup page or commit the sheet export/service-account key to GitHub.

## 1. Prepare Google Sheets access

1. In Google Cloud Console, create a project and enable **Google Sheets API**.
2. Create a service account and download its JSON key.
3. Share the spreadsheet with the service account's `client_email` as **Viewer**. Keep the spreadsheet private; do not enable public link access just for this app.
4. Confirm the worksheet tab name and the header row. The EPIC column header should be named `EPIC Number`, `EPIC No`, `EPIC`, `EPIC Card Number`, or another header containing `EPIC`.

## 2. Configure and run locally

Requires Node.js 20 or newer.

```bash
npm install
cp .env.example .env
```

Edit `.env`:

- `APP_PASSWORD`: a long password shared only with authorized users.
- `SESSION_SECRET`: at least 32 random characters.
- `GOOGLE_SHEET_ID`: already set to the supplied spreadsheet ID.
- `GOOGLE_SHEET_RANGE`: set the actual tab/range, for example `Electoral Roll!A:ZZ`.
- `GOOGLE_SERVICE_ACCOUNT_JSON`: paste the entire service-account JSON as a single line. Never commit `.env` or the JSON key.

Then run:

```bash
npm start
```

Open `http://localhost:3000`.

## 3. Deploy

Deploy the repository to a Node.js host such as Render, Railway, or another HTTPS-capable service. Add the environment variables from `.env` in the host's secret/environment settings. Set `NODE_ENV=production` so session cookies are marked secure. Use HTTPS. For a multi-instance deployment, replace Express's in-memory session store with a persistent store such as Redis. Restrict access at the hosting/network layer where possible.

GitHub Pages alone cannot run this backend. You can keep the source in GitHub, but deploy the Node server separately. Do not put service-account credentials or a shared password in frontend JavaScript, GitHub Actions logs, or repository files.

## Behavior

- Password-protected sign-in; session cookie is HttpOnly and SameSite=Strict.
- Rate-limited login and lookup endpoints.
- EPIC search is case-insensitive and matches the full cell value.
- Displays every non-empty field from the matching row; duplicate matches are shown too.
- Sheet values are cached server-side for 60 seconds.
- No voter records are copied into the repository or browser bundle.

## Troubleshooting

- **Could not identify EPIC column:** make the first row of the configured range the column headings and include `EPIC` in the EPIC-number heading.
- **Unable to read spreadsheet:** verify the service account's `client_email` has Viewer access and that `GOOGLE_SHEET_RANGE` uses the correct worksheet tab name.
- **No record found:** verify the EPIC number is stored in the sheet as the same text value (without extra spaces).
