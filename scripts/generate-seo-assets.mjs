import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const outputDir = path.resolve(scriptDir, "../dist/public");
const siteUrl = process.env.VITE_PUBLIC_SITE_URL?.trim();

if (!siteUrl) {
  console.info("SEO sitemap skipped: set VITE_PUBLIC_SITE_URL to the published site URL.");
  process.exit(0);
}

let normalizedSiteUrl;
try {
  const parsed = new URL(siteUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("VITE_PUBLIC_SITE_URL must use HTTPS.");
  }
  normalizedSiteUrl = parsed.toString().replace(/\/+$/, "");
} catch (error) {
  throw new Error(`Invalid VITE_PUBLIC_SITE_URL: ${error instanceof Error ? error.message : String(error)}`);
}

const publicRoutes = ["/", "/catalog", "/reserve"];
const urls = publicRoutes
  .map((route) => {
    const location = route === "/" ? `${normalizedSiteUrl}/` : `${normalizedSiteUrl}${route}`;
    return `  <url><loc>${location}</loc><changefreq>weekly</changefreq>${route === "/" ? "<priority>1.0</priority>" : ""}</url>`;
  })
  .join("\n");

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
const robots = `User-agent: *\nAllow: /\nSitemap: ${normalizedSiteUrl}/sitemap.xml\n`;

await mkdir(outputDir, { recursive: true });
await Promise.all([
  writeFile(path.join(outputDir, "sitemap.xml"), sitemap, "utf8"),
  writeFile(path.join(outputDir, "robots.txt"), robots, "utf8"),
]);
console.info(`Generated sitemap.xml and robots.txt for ${normalizedSiteUrl}`);
