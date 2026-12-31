# Midnight Domination — Worker handoff

## Isolated architecture
- `public/party/index.html` is the standalone website player on https://jbottsstudio.com/party/. Frontend integration is documented in `docs/MIDNIGHT-DOMINATION-FRONTEND.md`.
- `workers/midnight-domination/worker.mjs` contains the source deployed as the isolated Cloudflare Worker `midnight-domination` (not imported into the website build).
- HTTPS base: https://midnight-domination.jbottsstudio.workers.dev
- D1 database `midnight-domination` is dedicated to this party. Bind it as `PARTY_DB`; SQL schema: `CREATE TABLE IF NOT EXISTS party (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL)`. A single row id=1 contains shared state; optimistic revision compare protects against stale writes.
- Secret environment variable `PARTY_ADMIN` is mandatory for all writes. Use Cloudflare Worker Settings → Variables and Secrets to set/rotate this value; do not add the value to the repository, browser URL, or public source code. The party player's password field holds the bearer in tab memory.
- No dependency on studio stats, existing Workers, Glance firmware, or audio/video downloads. The host's standard YouTube IFrame player owns playback. No music is streamed through this Worker.

## Endpoints
- GET `/display.png`: public, binary RGB PNG 64 x 32, non-interlaced, no-store. It displays artist/title, countdown, and upcoming title, with scrolling where needed; celebration becomes HAPPY NEW YEAR. Configure Glance custom image URL to the complete HTTPS endpoint. The display image is recomputed on each request; one-second refresh target depends on device/network.
- GET `/state`: public, JSON, no-store. Returns queue [{id,artist,title}], index, playing, position (seconds), updatedAt, eventAt, breakdownSeconds, latencyMs, tvDelayMs, rehearsalAt, celebration, mode, armed, override, overrideFor, revision, current, upcoming, countdownMs and serverNow. Dates are ISO UTC. Public state never contains any admin key.
- POST `/state`: requires Authorization: Bearer <owner-entered key>, JSON revision field matching current revision, optional patch fields queue/index/playing/position/latencyMs/tvDelayMs/rehearsalAt/celebration/mode/armed/override/overrideFor. Empty patch containing revision alone verifies authentication without mutation. Stale revision returns 409 plus current state; invalid patch 400; unauthorized 401. Queue max 200, artist/title length limits, video IDs exactly 11 permitted characters, timing offsets within +/- 120000ms. Successful patch writes D1 and increments revision; GET returns latest. CORS allows the production studio origins.
- POST body never includes the credential; use the Authorization header. Do not add public admin routes or public key in JavaScript.

## Midnight controls
NYE target is 2027-01-01 05:00:00 UTC, equivalent to Jan 1 at 00:00:00 EST. Locked override YouTube video nTJHkUze9lc, breakdown position 231 seconds. Playback trigger = target + TV delay - playback latency - 231000 milliseconds. Default zero offsets yields Dec 31 11:56:09 PM EST. Rehearsal substitutes rehearsalAt while preserving the real midnight target. The host tab coordinates scheduling and reports state; the Worker does not play music. A server-time offset and revision conflict handling in the frontend mitigate clock drift and concurrent writes. A positive TV delay delays the target to match the visible broadcast.

## Initial seed and verification
35 ordinary tracks were inserted into D1 from the curated NYE playlist; the override video is held separately. Ordinary queue begins Thunderstruck (AC/DC) and ends Mouth for War (Pantera). No autoplay at deploy: playing=false and armed=false. YouTube IDs were verified using oEmbed metadata only. Actual playback/ads/physical TV synchronization and physical Glance rendering remain user-side rehearsal checks.

Verified live HTTP 200 image/png, decoded by Pillow as RGB and file reported non-interlaced, dimensions exactly 64×32; public state showed 35 queue entries and the proper first/upcoming tracks, and password-gated live frontend confirmed guest-to-host transition and an authenticated timing update incrementing revision. Tested 1234 ms latency and its corresponding earlier cue; restore test offset to 0 before calibration. D1 and secret are independently bound in production. Deploy via Cloudflare dashboard Worker editor, only this dedicated worker; do not redeploy unrelated services.

## Important constraints
- One LED client requesting every second consumes 86,400 Worker requests in 24 hours before any player or other worker traffic. Current account has free 100,000 requests/day aggregate, so configure one-second refresh for the party only and switch it off afterward. No plan upgrade or payment authorized.
- Keep one authenticated host tab, foreground and device awake, speakers/TV checked. Browser throttling, autoplay restrictions, buffering, ads, display refresh and broadcast latency prevent a guarantee of frame-exact sync; use rehearsal and manual control.
- Don't modify firmware or put any account token in the display URL. No credential committed to this repository.
- Source is a snapshot of the deployed Worker implementation; live D1 queue/state and secret are preserved separately, and are never overwritten by website builds.
