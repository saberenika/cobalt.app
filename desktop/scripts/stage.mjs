import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const desktopDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const repoRoot = path.dirname(desktopDir);
const resourcesDir = path.join(desktopDir, "resources");

if (!existsSync(resourcesDir)) mkdirSync(resourcesDir, { recursive: true });

// web frontend (built by `pnpm --filter @imput/cobalt-web build`)
const webBuild = path.join(repoRoot, "web", "build");
const webOut = path.join(resourcesDir, "web");
if (!existsSync(path.join(webBuild, "index.html"))) {
    console.error("web/build is missing. run the web build first:");
    console.error("  WEB_DEFAULT_API=http://127.0.0.1:47100 pnpm --filter @imput/cobalt-web build");
    process.exit(1);
}
rmSync(webOut, { recursive: true, force: true });
cpSync(webBuild, webOut, { recursive: true });
console.log("staged web ->", webOut);

// app icon used by the linux window and runtime resources
const icon = path.join(desktopDir, "build", "icon.png");
if (existsSync(icon)) {
    cpSync(icon, path.join(resourcesDir, "icon.png"));
    console.log("staged icon ->", path.join(resourcesDir, "icon.png"));
}

// the api is staged separately with: pnpm --filter @imput/cobalt-api deploy --prod desktop/resources/api/app
console.log("done. remember to deploy the api into desktop/resources/api/app");
