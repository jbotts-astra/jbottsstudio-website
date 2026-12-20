export const url = (path = "") =>
  import.meta.env.BASE_URL.replace(/\/$/, "") + "/" + path;
export const art = (name: string) => url("art/" + name + ".webp");
export const trailer = "https://www.youtube.com/shorts/EauwovAzSP0";
export const game = "games/tap-them-rocks/";
export const acreLogs = "games/the-last-acre/dev-logs/";
export const heliarch = "games/heliarch/";
export const historyPath = game + "updates/";
export const channel = "https://www.youtube.com/@jbotts";
export const title = "Tap Them Rocks! Mine & Smelt!";
export const notes = Object.values(
  import.meta.glob<{
    frontmatter: {
      title: string;
      description: string;
      slug: string;
      order: number;
      game: string;
      channel: string;
      date: string | null;
      status?: "in-review";
      versions: string[];
      builds: number[];
    };
    Content: import("astro/runtime/server/index.js").AstroComponentFactory;
  }>("./content/updates/*.md", { eager: true }),
)
  .map(({ frontmatter, Content }) => ({ ...frontmatter, Content }))
  .filter((n) => n.game === "tap-them-rocks")
  .sort((a, b) => b.order - a.order);
export const stamp = (n: (typeof notes)[number]) => {
  const date = n.date
    ? new Date(n.date + "T12:00Z").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : null;
  if (n.status === "in-review") return date ? "· Submitted " + date + " · In review" : "· In review";
  return date ?? "Early prototype";
};
export const label = (n: (typeof notes)[number]) =>
  n.channel === "closed-beta"
    ? "Closed beta"
    : n.channel === "development"
      ? "Development"
      : "Release";
