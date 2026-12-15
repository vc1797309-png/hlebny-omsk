import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.resolve(scriptDir, "..");
const distDir = path.join(siteDir, "dist");

await mkdir(distDir, { recursive: true });
await cp(path.join(siteDir, "api"), path.join(distDir, "api"), {
  recursive: true,
  filter: (source) => !source.endsWith(`${path.sep}config.php`) && !source.includes(`${path.sep}tests${path.sep}`),
});
await cp(path.join(siteDir, "database"), path.join(distDir, "database"), { recursive: true });
await cp(path.join(siteDir, "uploads"), path.join(distDir, "uploads"), { recursive: true });
await cp(path.join(siteDir, ".htaccess"), path.join(distDir, ".htaccess"));
await cp(path.join(siteDir, ".user.ini"), path.join(distDir, ".user.ini"));
await rm(path.join(distDir, "api", "config.php"), { force: true });
console.info("Собран dist/ для PHP/MySQL-хостинга: фронтенд, api/, database/ и uploads/.");
