# Midnight Domination — retro UI + The Mosh Pit

Entry point remains /party/ in public/party/index.html; original party music state remains on midnight-domination.jbottsstudio.workers.dev. No homepage, firmware, playlist, host-key, existing studio or music-source changes.

Retro visual design is CSS and original inline SVG art: twin flaming skulls, pixel favicon, red/black metal windows, beveled chrome borders, retro green countdown, moving marquee honoring reduced motion, JUKEBOX.EXE readout. Mobile and desktop share the same vertical document order: countdown, jukebox, chat, host, queue. The player container is never reparented during polls or scrolling. Guest page never initializes the external YouTube IFrame API without host enabling player. No fabricated counters: online displays only server count, visitor counter omitted.

## Mosh Pit API

Separate free Worker: https://midnight-mosh-pit.jbottsstudio.workers.dev

GET /chat — public read-only state: enabled, expired, messages, requests, online, serverNow. Poll 9 seconds. Guests do not count as online without joining. Chat disabled initially.

POST /join body {nick}; returns opaque token, nick, sessionId. Keep token in page memory only; send Authorization: Bearer token for POST /heartbeat (30 s cadence), /message {text}, /request {videoId,title}. Leave clears client token, presence expires through Worker. Message/request text is always rendered with textContent; no user HTML injection.

POST /admin Authorization: Bearer existing private party key. Actions enable, disable, delete {id}, mute/ban {sessionId,nick}, approve/reject {id}. Approve first performs an explicit revision-checked addition to the original party queue (skip duplicate video ID), then marks the request approved. On a conflict or failed write the request remains pending. Moderation does not require any new credentials or storage of host key.

## Tests and limitations

- Browser tests via local headless Chromium with mocked Worker responses at 360×800, 390×844, 1280×900. No overflow, correct stack order, chat disabled by default, correct host unlock, enable/disable, guest nickname join, escaped message content, song request and approve+queue, unchanged mocked iframe element when scrolling. Verified screenshots.
- Original timing VM regression tests passed (231 s cue, latency and TV delay, override once, rehearsal and manual controls, host auth, queue preservation).
- No real media playback was tested or fetched. Physical TV timing/autoplay/buffering require rehearsal on the host device.
- Do not use mock data in production, preserve actual Worker state, don't expose credentials, and leave chat disabled until host explicitly opens it.
