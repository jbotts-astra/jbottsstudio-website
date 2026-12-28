# Creator application intake

A separate, privacy-minimal free-tier Cloudflare Worker and D1 database. This service collects applications only. It cannot create, enable, or redeem a game creator code, send email, or expose a list publicly. Only authorized Cloudflare account members with D1 access can manage applications.

## Preview and local test

1. From the website repository root, run `npm ci`, then `npm run check` and `npm run build`.
2. Run `node --test creator-intake/test/worker.test.mjs` (Node 24; uses an in-memory SQLite-backed D1 adapter and native Web APIs, no external services or real submissions).
3. In a separate terminal, enter `creator-intake` and install/use the official Wrangler CLI on the existing free Cloudflare account. For a local Worker, replace the template database UUID in a local copy of `wrangler.toml` with a test UUID, set `APPLICATIONS_ENABLED = "true"`, and append `http://localhost:4321` to the allowed origins in that **local config only**. Create `.dev.vars` locally (never commit it) with `RATE_SECRET` set to a random 32+ character test value. Run `npx wrangler d1 migrations apply DB --local`, then `npx wrangler dev`.
4. Start Astro with `PUBLIC_CREATOR_APPLICATIONS_URL=http://localhost:8787/v1/applications npm run dev`. Open http://localhost:4321/jbottsstudio-website/creators/ and submit a clearly fictional test application. Check the local D1 table via Wrangler. The Worker needs CF-Connecting-IP; in local curl tests supply that header explicitly if Wrangler does not inject it. No production application is created.

## Production deployment (owner approval required)

Do not deploy from this feature branch before approval. Use the existing JBottsStudio Cloudflare account and its Workers Free plan. No paid APIs/services are needed; monitor the free quotas. An authenticated account operator should:

- Create D1 database `jbotts-creator-applications`, set its UUID in the configuration (not a secret), apply the migration remotely, and set a random 32-byte or longer `RATE_SECRET` using Wrangler's secret command or Cloudflare dashboard. Never commit a secret.
- Deploy the Worker with `APPLICATIONS_ENABLED = "false"` initially. Confirm HTTPS endpoint and exact account service hostname; update the website's **public** environment variable `PUBLIC_CREATOR_APPLICATIONS_URL` if the returned hostname differs from the default. Do not include credentials.
- Verify OPTIONS permits only the configured studio domains and the legacy GitHub Pages origin; POST receives 503 for disabled intake and GET/unknown paths provide no application list. Only authorized owner review can access the database.
- Enable intake explicitly by changing `APPLICATIONS_ENABLED` to `"true"` for this Worker. Use an HTTPS test request with the intended origin and fictional data before publishing the website branch. After owner approval and publication of the website, submit a fictional smoke test through the actual form and delete only those test records after verifying the database. No automated email or code switch occurs. If either endpoint isn't ready, leave intake disabled and hold the page publication.
- The frontend uses an HTTPS JSON POST, rejects invalid fields locally, and has pending, success, throttling and temporary failure states. Duplicate submissions return the same generic receipt, but don't add duplicate records. IP daily HMAC markers require a server secret; no raw IP is stored. Six valid submissions per IP per UTC day and 200 globally per UTC day are allowed.

## Private application review

In Cloudflare → Workers & Pages → D1 → jbotts-creator-applications → Console, run:

```sql
SELECT id, creator, platform, channel_url, contact_email, reason, submitted_at, review_status
FROM creator_applications
ORDER BY submitted_at DESC LIMIT 100;
```

This is private account-level data. No export should be public. Review contacts and channel fit individually. After owner approval of each external message, use the studio mailbox. Do not contact an applicant from the personal address. Mark only the actual reviewed application `contacted`, `accepted` or `declined` in D1 (using its exact ID). Accepting an application is not a code activation; use the game code administration process separately **only after the creator confirms participation**. Do not ask for positive reviews, Play Store ratings, ad watches, or other mandatory promotional behavior. If material benefits are given, creators should disclose them in their coverage.

Daily scheduled cleanup removes applications older than 90 days and rate markers older than the preceding UTC day. For earlier deletion requests from a verified applicant, use the D1 console after confirming the matching record. Disable intake without modifying the site by setting `APPLICATIONS_ENABLED` to `false`.

## Limitations

This program is voluntary, with no guarantee of selection or cash compensation and no signup required. The application is not a verified identity check; a human should validate submitted public channels and business contact details before any outreach. IP connection markers are for basic abuse prevention, not identity. CORS is not authentication; the only public endpoint accepts applications, with validation and quotas. The service has no public administrative endpoint. The Worker does not fetch applicant URLs, store payment credentials, or send messages to applicants. A Cloudflare account admin must deploy, validate retention cleanup, and review applications.
