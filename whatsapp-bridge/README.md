# UTL WhatsApp Live Bridge (Option 1)

Listens directly to the **100 Days of Reading** WhatsApp group via `@whiskeysockets/baileys`, parses incoming `Day N` check-ins with [challengeParser.js](../src/lib/challengeParser.js), merges them into existing history, and updates `challenge_snapshots` in Supabase in real time.

## 1. One-time Supabase Setup
Make sure `challenge_snapshots` exists in your Supabase project by running the SQL at the bottom of [schema.sql](../supabase/schema.sql) in the **Supabase SQL Editor**.

## 2. Install & Run Locally
```bash
cd whatsapp-bridge
npm install
npm start
```
On the first run, scan the terminal QR code from WhatsApp on your phone (**Settings → Linked Devices → Link a Device**). Session credentials are saved in `whatsapp-bridge/.auth/`.

## 3. Environment Variables (Optional)
Reads from `whatsapp-bridge/.env` or the root `.env`:
- `SUPABASE_URL` / `VITE_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (recommended for server bridge) or `VITE_SUPABASE_ANON_KEY`
- `WA_GROUP_NAME` — substring to match the group name (default: `100 Days of Reading`)
- `WA_GROUP_JID` — exact group JID (`...@g.us`) if you want to pin it explicitly
- `WA_TIMEZONE` — timezone for date headers (default: `Asia/Kolkata`)
- `SYNC_LOCAL_JSON` — set `true` if running locally and you also want `src/data/challengeData.json` updated on disk

## 4. Running 24/7
Deploy `whatsapp-bridge/` (with a persistent volume mounted at `/app/.auth` and `WA_AUTH_DIR=/app/.auth`) on Railway, Fly.io, Render, or an always-on machine/VPS.
