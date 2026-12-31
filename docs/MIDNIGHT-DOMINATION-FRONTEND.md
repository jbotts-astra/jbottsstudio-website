# Midnight Domination — Astra frontend handoff

Standalone static entrypoint: `public/party/index.html` → https://jbottsstudio.com/party/; no existing navbar, studio metrics, credentials or firmware changes. All styles are scoped to this single document. No indexing request is issued.

## Frontend/backend contract

`GET /state` reads public state with no credentials. `POST /state` accepts JSON patch including current numeric revision, with `Authorization: Bearer <private party key>`; conflict 409 means read latest and retry deliberately. The key only lives in page memory after the host types it; it is never in code, localStorage, URL or logs. Guests have no playback/admin controls. Use one unlocked host tab on the playback device.

State: `queue` as ordered {id (YouTube video ID), artist, title}; index; derived current and upcoming objects; playing; position (seconds); updatedAt/serverNow ISO UTC; eventAt (2027-01-01T05:00:00Z); rehearsalAt (ISO UTC/null); mode ('party'/'rehearsal'); armed; override; overrideFor (ISO target/null); latencyMs; tvDelayMs; celebration; revision; countdownMs; breakdownSeconds. Server and client use clock skew sampled on each read. Host polls every two seconds; display endpoint fetch can be separate. Playback reports every 15 seconds, not the video itself.

## Midnight math

`target = Date.parse(selected event) + tvDelayMs`  
`cue = target - 231000 - latencyMs`.

At zero offsets: **11:56:09 PM EST** December 31; expected user-confirmed breakdown at 12:00:00 AM EST January 1. Positive TV delay means televised midnight arrives later; positive playback latency sends the play command earlier. Only host player can start this cue; mark overrideFor once server acknowledges so refresh doesn't re-trigger. When a buffered start misses the deadline, a limited catch-up seek is attempted once in the opening seconds of actual playing state. Manual "Start Domination now" starts from zero, "Sync breakdown now" uses current time to seek to the expected position. No timing guarantee if ads insert, YouTube blocks autoplay/embedding, or the OS sleeps.

## UI and design constraints

Keep IDs used by the JS; style or reorganize freely. Text is set through textContent, not untrusted HTML. Keep host controls hidden until the API acknowledges authorization. The YouTube API loads only when the authenticated host activates the player. Use original video IDs, official supported IFrame API, never server-side video/audio fetching. The host enables player then presses Play to activate audio. Keep IFrame visible and playable rather than hiding it or trying to evade ads. Guest mode has read-only countdown, current/upcoming and queue. Add/remove/reorder/skip are revision-aware.

Rehearsal: host chooses 250–3600 seconds to simulated midnight, arms rehearsal and monitors one cue; controls support disarming and returning to real event. Keep host page awake and in foreground; responsive single-device lineup; use physical TV to confirm autoplay, audio latency and TV delay. The free Workers request cap may apply if left running beyond the party; turn off display/close host page afterwards.

Do not publish new credentials, add a studio analytics feed, or edit firmware. Visual polish can be isolated to CSS and markup in public/party/index.html.
