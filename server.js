'use strict';
require('dotenv').config();
const express = require('express');
const session = require('express-session');
const rateLimit = require('express-rate-limit');
const { google } = require('googleapis');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const APP_PASSWORD = process.env.APP_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;
const SHEET_ID = process.env.GOOGLE_SHEET_ID;
const SHEET_RANGE = process.env.GOOGLE_SHEET_RANGE || 'Sheet1!A:ZZ';

if (!APP_PASSWORD || !SESSION_SECRET || SESSION_SECRET.length < 32 || !SHEET_ID || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
  console.error('Missing configuration. Set APP_PASSWORD, SESSION_SECRET (32+ chars), GOOGLE_SHEET_ID and GOOGLE_SERVICE_ACCOUNT_JSON.');
  process.exit(1);
}

app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));
app.use(session({
  name: 'epic.sid', secret: SESSION_SECRET, resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 2 * 60 * 60 * 1000 }
}));
app.use('/api/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }));
app.use('/api/lookup', rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }));

const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
const auth = new google.auth.GoogleAuth({ credentials, scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'] });
const sheets = google.sheets({ version: 'v4', auth });
const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const EPIC_HEADERS = new Set(['epic', 'epicno', 'epicnumber', 'epiccardnumber', 'epicid', 'voterid', 'voteridno']);
let cachedRows = null;
let cacheAt = 0;

async function getRows() {
  if (cachedRows && Date.now() - cacheAt < 60_000) return cachedRows;
  const response = await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: SHEET_RANGE, valueRenderOption: 'FORMATTED_VALUE' });
  const rows = response.data.values || [];
  if (rows.length < 2) throw new Error('The configured sheet range has no data rows.');
  cachedRows = rows; cacheAt = Date.now();
  return rows;
}
function requireAuth(req, res, next) {
  if (req.session && req.session.authorized) return next();
  return res.status(401).json({ error: 'Please sign in to continue.' });
}

app.post('/api/login', (req, res) => {
  const supplied = String(req.body?.password || '');
  const a = Buffer.from(supplied); const b = Buffer.from(APP_PASSWORD);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Incorrect password.' });
  req.session.authorized = true;
  res.json({ ok: true });
});
app.post('/api/logout', requireAuth, (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get('/api/session', (req, res) => res.json({ authenticated: !!req.session?.authorized }));
app.get('/api/lookup', requireAuth, async (req, res) => {
  const epic = String(req.query.epic || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{5,25}$/.test(epic)) return res.status(400).json({ error: 'Enter a valid EPIC number (5–25 letters, numbers or hyphens).' });
  try {
    const rows = await getRows();
    const headers = rows[0].map((h, i) => String(h || `Column ${i + 1}`).trim());
    let epicIndex = headers.findIndex(h => EPIC_HEADERS.has(norm(h)));
    if (epicIndex < 0) epicIndex = headers.findIndex(h => norm(h).includes('epic'));
    if (epicIndex < 0) return res.status(500).json({ error: 'Could not identify the EPIC number column. Rename its header to EPIC Number or set the correct sheet range.' });
    const matches = rows.slice(1).filter(row => String(row[epicIndex] || '').trim().toUpperCase() === epic);
    if (!matches.length) return res.status(404).json({ error: 'No record found for that EPIC number.' });
    const records = matches.map(row => Object.fromEntries(headers.map((h, i) => [h, String(row[i] ?? '').trim()]).filter(([k, v]) => k && v)));
    res.set('Cache-Control', 'no-store');
    res.json({ count: records.length, records });
  } catch (err) {
    console.error('Sheet lookup failed:', err.message);
    res.status(502).json({ error: 'Unable to read the connected spreadsheet. Check the service-account sharing and sheet range configuration.' });
  }
});
app.use(express.static('public', { etag: true, maxAge: '1h' }));
app.get('*', (_req, res) => res.sendFile(require('path').join(__dirname, 'public', 'index.html')));
app.listen(PORT, () => console.log(`EPIC lookup app running on port ${PORT}`));
