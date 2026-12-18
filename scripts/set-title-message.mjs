import { readFileSync, writeFileSync } from "node:fs";

const message = (process.env.TITLE_MESSAGE ?? "").trim();
const days = process.env.TITLE_EXPIRY_DAYS ?? "";

if (!message || [...message].length > 80 || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(message)) {
  throw new Error("Enter one line of title text, up to 80 characters.");
}
if (!/^(?:[1-9]|[12][0-9]|30)$/.test(days)) {
  throw new Error("Expiry must be a whole number of days from 1 to 30.");
}

const expiresAt = new Date(Date.now() + Number(days) * 86_400_000).toISOString();
const path = new URL("../public/title-message.json", import.meta.url);
const next = JSON.stringify({ message, expiresAt }, null, 2) + "\n";
if (readFileSync(path, "utf8") !== next) writeFileSync(path, next);
