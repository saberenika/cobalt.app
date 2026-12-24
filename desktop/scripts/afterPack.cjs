const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

// macOS refuses to launch arm64 apps that are not signed at all.
// we don't have a Developer ID, so ad-hoc sign the .app before it is
// packaged into the dmg / zip.
exports.default = async function afterPack(context) {
    if (context.electronPlatformName !== "darwin") return;

    const appName = `${context.packager.appInfo.productFilename}.app`;
    const appPath = path.join(context.appOutDir, appName);
    if (!fs.existsSync(appPath)) return;

    console.log(`ad-hoc signing ${appPath}`);
    execFileSync("codesign", ["--force", "--deep", "--sign", "-", appPath], {
        stdio: "inherit",
    });
};
