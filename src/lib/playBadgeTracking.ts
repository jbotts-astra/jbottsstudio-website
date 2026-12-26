// Do not delay or cancel navigation. A blocked/unavailable counter cannot break downloads.
const ENDPOINT = "https://ttr-clicks.jbottsstudio.workers.dev/click";

export function trackBadgeClick(event: MouseEvent) {
  if (!event.isTrusted || (event.type === "auxclick" && event.button !== 1)) return;
  const badge = event.currentTarget as HTMLAnchorElement;
  const placement = badge.dataset.playBadge;
  if (placement !== "homepage" && placement !== "game") return;
  try {
    const body = new URLSearchParams({ id: crypto.randomUUID(), placement });
    // Studio verification sessions are counted separately, never as real clicks.
    if (new URL(location.href).searchParams.get("ttr_click_test") === "1") body.set("test", "1");
    if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon(ENDPOINT, body)) return;
    void fetch(ENDPOINT, { method: "POST", body, keepalive: true, credentials: "omit", referrerPolicy: "no-referrer" }).catch(() => {});
  } catch { /* Browser privacy controls or JS failure must never interrupt navigation. */ }
}
