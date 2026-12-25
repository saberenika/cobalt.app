/*
 * Convert the pnpm-deployed api `node_modules` into a flat, symlink-free tree.
 *
 * Why: electron-builder packages `extraResources` differently per platform. On
 * Windows the symlinked/junctioned pnpm virtual store does not survive copying,
 * so direct dependencies land at `node_modules/<pkg>` but their transitive
 * dependencies (for example youtubei.js -> fflate) are left behind in `.pnpm`
 * and the packaged api crashes on startup with ERR_MODULE_NOT_FOUND.
 *
 * This script copies every real package from `.pnpm` to the top level, nests a
 * copy only where a package needs a different version from the hoisted one,
 * verifies every dependency edge resolves to the exact version pnpm linked,
 * then swaps the flat tree in. Run it after `pnpm deploy`, before packaging:
 *
 *     node desktop/scripts/flatten-api.mjs desktop/resources/api/app
 */
import {
    cpSync,
    existsSync,
    lstatSync,
    mkdirSync,
    readFileSync,
    readdirSync,
    realpathSync,
    renameSync,
    rmSync,
    statSync,
} from "node:fs";
import path from "node:path";

const appDir = path.resolve(process.argv[2] ?? "desktop/resources/api/app");
const nm = path.join(appDir, "node_modules");
const store = path.join(nm, ".pnpm");

if (!existsSync(store)) {
    console.log(`[flatten-api] no pnpm virtual store at ${store}; nothing to do`);
    process.exit(0);
}

const readPkg = (dir) => {
    try {
        return JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
    } catch {
        return {};
    }
};

const instances = new Map(); // store-relative real path -> instance
const byName = new Map(); // package name -> instance[]

const register = (pkgDir, storeKey) => {
    const real = realpathSync(pkgDir);
    const id = path.relative(store, real);
    if (instances.has(id)) return instances.get(id);
    const meta = readPkg(real);
    if (!meta.name || !meta.version) return null;
    const inst = { id, dir: real, name: meta.name, version: meta.version, storeKey, meta };
    instances.set(id, inst);
    if (!byName.has(inst.name)) byName.set(inst.name, []);
    byName.get(inst.name).push(inst);
    return inst;
};

// collect real package directories from .pnpm/<entry>/node_modules/
for (const key of readdirSync(store)) {
    if (key === "node_modules" || key === "lock.yaml") continue;
    const base = path.join(store, key, "node_modules");
    if (!existsSync(base) || !statSync(base).isDirectory()) continue;
    for (const entry of readdirSync(base)) {
        if (entry === ".bin") continue;
        const full = path.join(base, entry);
        let st;
        try {
            st = lstatSync(full);
        } catch {
            continue;
        }
        if (entry.startsWith("@") && !st.isSymbolicLink() && st.isDirectory()) {
            for (const sub of readdirSync(full)) {
                const p = path.join(full, sub);
                try {
                    const s = lstatSync(p);
                    if (!s.isSymbolicLink() && s.isDirectory()) register(p, key);
                } catch {}
            }
        } else if (!st.isSymbolicLink() && st.isDirectory()) {
            register(full, key);
        }
    }
}

if (!instances.size) {
    console.error(`[flatten-api] could not find any package directories in ${store}`);
    process.exit(1);
}

const cmpVersion = (a, b) => {
    const pa = String(a).split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
    const pb = String(b).split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const d = (pa[i] ?? 0) - (pb[i] ?? 0);
        if (d !== 0) return d;
    }
    return 0;
};

// pick the version Node resolves at the app root: prefer the direct-dependency
// link that pnpm placed at node_modules/<name>, else the highest version.
const hoisted = new Map();
for (const [name, list] of byName) {
    let chosen = null;
    const top = path.join(nm, name);
    if (existsSync(top)) {
        try {
            chosen = instances.get(path.relative(store, realpathSync(top))) ?? null;
        } catch {}
    }
    if (!chosen) chosen = [...list].sort((a, b) => cmpVersion(b.version, a.version))[0];
    hoisted.set(name, chosen);
}

// the exact package pnpm linked for `depName` from `inst`
const depTarget = (inst, depName) => {
    const candidate = path.join(store, inst.storeKey, "node_modules", depName);
    if (!existsSync(candidate)) return null;
    try {
        return instances.get(path.relative(store, realpathSync(candidate))) ?? null;
    } catch {
        return null;
    }
};

const depNames = (inst) => {
    const m = inst.meta;
    return [
        ...new Set([
            ...Object.keys(m.dependencies ?? {}),
            ...Object.keys(m.optionalDependencies ?? {}),
            ...Object.keys(m.peerDependencies ?? {}),
        ]),
    ];
};

const flat = path.join(appDir, "node_modules.__flat__");
rmSync(flat, { recursive: true, force: true });
mkdirSync(flat, { recursive: true });

const checks = []; // { dest, inst, expected: [{ name, version }] }

const place = (inst, dest, visible, chain = new Set()) => {
    if (chain.has(inst.id)) return; // dependency cycle: an ancestor copy is already visible
    const nextChain = new Set(chain);
    nextChain.add(inst.id);

    cpSync(inst.dir, dest, { recursive: true, dereference: true });

    const env = new Map(visible); // what Node sees from this package's own directory
    const expected = [];
    const nested = [];

    for (const depName of depNames(inst)) {
        if (depName === inst.name) continue;
        const target = depTarget(inst, depName);
        if (!target) continue; // optional/platform dep pnpm did not install

        expected.push({ name: depName, version: target.version });

        const seen = env.get(depName);
        if (seen && seen.id === target.id) continue; // already resolvable with the right version

        if (nextChain.has(target.id)) continue; // cycle

        // Node would otherwise find a different version (or nothing): nest this one
        const nestedDest = path.join(dest, "node_modules", depName);
        env.set(depName, target);
        nested.push([target, nestedDest]);
    }

    checks.push({ dest, inst, expected });

    for (const [target, nestedDest] of nested) {
        place(target, nestedDest, env, nextChain);
    }
};

for (const [name, inst] of hoisted) place(inst, path.join(flat, name), hoisted);

// Node-style lookup, constrained to the future node_modules root (`flat`) so the
// validation never sees the host repo's own node_modules.
const resolvePkg = (startDir, depName) => {
    let dir = startDir;
    while (dir.startsWith(flat)) {
        const candidate = path.join(dir, "node_modules", depName);
        if (existsSync(path.join(candidate, "package.json"))) return readPkg(candidate);
        if (dir === flat) break;
        const parent = path.dirname(dir);
        if (parent === dir || !parent.startsWith(flat)) break;
        dir = parent;
    }
    const top = path.join(flat, depName);
    return existsSync(path.join(top, "package.json")) ? readPkg(top) : null;
};

const failures = [];
for (const { dest, inst, expected } of checks) {
    for (const { name, version } of expected) {
        const found = resolvePkg(dest, name);
        if (!found) failures.push(`${inst.name}@${inst.version} cannot resolve ${name} (expected ${version}) at ${path.relative(flat, dest)}`);
        else if (found.version !== version) {
            const local = existsSync(path.join(dest, "node_modules", name, "package.json"));
            failures.push(
                `${inst.name}@${inst.version} resolves ${name}@${found.version}, expected ${version} at ${path.relative(flat, dest)} (local copy: ${local})`,
            );
        }
    }
}

if (failures.length) {
    console.error(`[flatten-api] ${failures.length} dependency resolution failure(s):`);
    for (const line of failures.slice(0, 30)) console.error(`  - ${line}`);
    for (const probe of ["debug", "ms", "mime", "ipaddr.js"]) {
        const p = path.join(flat, probe, "package.json");
        console.error(`  [debug] top-level ${probe}: ${existsSync(p) ? readPkg(path.dirname(p)).version : "absent"}; hoisted=${hoisted.get(probe)?.version}`);
    }
    rmSync(flat, { recursive: true, force: true });
    process.exit(1);
}

// swap the flat tree in
const old = path.join(appDir, "node_modules.__pnpm__");
rmSync(old, { recursive: true, force: true });
renameSync(nm, old);
renameSync(flat, nm);
rmSync(old, { recursive: true, force: true });

const topLevel = readdirSync(nm).filter((n) => n !== ".bin");
console.log(
    `[flatten-api] flattened ${instances.size} package instances into ${topLevel.length} top-level entries; ${checks.length} resolution checks passed`,
);
for (const must of ["fflate", "youtubei.js"]) {
    if (!existsSync(path.join(nm, must))) {
        console.error(`[flatten-api] warning: expected top-level package "${must}" is missing`);
        process.exit(1);
    }
}
