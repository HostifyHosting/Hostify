'use strict';
// Builds projects with a package.json (React, Vite, Vue, Svelte, Astro, Next export, Angular…):
// npm install → npm run build → find the output folder → delete node_modules.
// Build commands are the repo owner's code, so they run in the proot sandbox (see sandbox.js) and cannot see
// Hostify's code, .env, database or other sites. Without the sandbox only allowed accounts can build (BUILD_FOR).
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const config = require('../config');
const { HttpError } = require('../validate');
const sandbox = require('./sandbox');

const npmCache = path.join(config.dataRoot, 'npm-cache');
fs.mkdirSync(npmCache, { recursive: true });

// One build at a time, so the server's RAM/CPU is not exhausted.
let lock = Promise.resolve();
function exclusive(fn) {
  const run = lock.then(fn, fn);
  lock = run.catch(() => {});
  return run;
}

/**
 * Framework → default output folder and whether it is an SPA (index.html for every path).
 * Order matters: Astro/Nuxt/SvelteKit… use Vite internally, so they must be checked before Vite.
 */
const FRAMEWORKS = [
  { id: 'next', name: 'Next.js (static export)', dep: 'next', out: ['out'] },
  { id: 'nuxt', name: 'Nuxt', dep: 'nuxt', out: ['.output/public', 'dist'], build: 'generate' },
  { id: 'astro', name: 'Astro', dep: 'astro', out: ['dist'] },
  { id: 'sveltekit', name: 'SvelteKit', dep: '@sveltejs/kit', out: ['build'] },
  { id: 'gatsby', name: 'Gatsby', dep: 'gatsby', out: ['public'] },
  { id: 'docusaurus', name: 'Docusaurus', dep: '@docusaurus/core', out: ['build'] },
  { id: 'vitepress', name: 'VitePress', dep: 'vitepress', out: ['docs/.vitepress/dist', '.vitepress/dist'] },
  { id: 'angular', name: 'Angular', dep: '@angular/core', out: [], spa: true },
  { id: 'cra', name: 'Create React App', dep: 'react-scripts', out: ['build'], spa: true },
  { id: 'vue-cli', name: 'Vue CLI', dep: '@vue/cli-service', out: ['dist'], spa: true },
  { id: 'vite', name: 'Vite', dep: 'vite', out: ['dist'], spa: true },
  { id: 'parcel', name: 'Parcel', dep: 'parcel', out: ['dist'], spa: true },
  { id: 'webpack', name: 'Webpack', dep: 'webpack', out: ['dist', 'build'] },
];

function readPkg(dir) {
  const f = path.join(dir, 'package.json');
  if (!fs.existsSync(f)) return null;
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new HttpError(400, 'package.json is not valid JSON: ' + e.message); }
}

function detect(pkg) {
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  return FRAMEWORKS.find((f) => deps[f.dep]) || null;
}

/** Does this need a build? Returns a plan, or null (plain static site). */
function plan(dir, cfg) {
  const pkg = readPkg(dir);
  if (!pkg) return null;
  const scripts = pkg.scripts || {};
  const fw = detect(pkg);
  let buildCommand = cfg.buildCommand;
  if (buildCommand === undefined) {
    if (fw && fw.build && scripts[fw.build]) buildCommand = `npm run ${fw.build}`;
    else if (scripts.build) buildCommand = 'npm run build';
  }
  if (!buildCommand) return null; // package.json without a build step
  let installCommand = cfg.installCommand;
  if (installCommand === undefined) {
    installCommand = fs.existsSync(path.join(dir, 'package-lock.json')) || fs.existsSync(path.join(dir, 'npm-shrinkwrap.json'))
      ? 'npm ci --include=dev'
      : 'npm install --include=dev';
    installCommand += ' --no-audit --no-fund --loglevel=error';
  }
  return { framework: fw, installCommand, buildCommand, lockfile: ['yarn.lock', 'pnpm-lock.yaml', 'bun.lockb'].find((f) => fs.existsSync(path.join(dir, f))) };
}

const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;

/** Run a shell command (spec = { file, args, env }) in the build folder, streaming log lines. */
function exec(cmd, spec, { cwd, log, timeoutMs }) {
  return new Promise((resolve, reject) => {
    log(`$ ${cmd}`);
    const child = spawn(spec.file, spec.args, { cwd, env: spec.env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '';
    let lines = 0;
    const flush = (all) => {
      const parts = buf.split(/\r?\n|\r/);
      buf = all ? '' : parts.pop();
      for (const l of parts) {
        const t = l.replace(ANSI, '').trimEnd();
        if (!t) continue;
        if (++lines <= 400) log('  ' + t.slice(0, 400));
        else if (lines === 401) log('  … (log truncated)');
      }
    };
    const onData = (d) => { buf += d.toString('utf8'); if (buf.length > 4096 || buf.includes('\n')) flush(false); };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    const kill = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); } };
    const timer = setTimeout(() => { kill(); reject(new HttpError(400, `Command exceeded ${Math.round(timeoutMs / 60000)} minutes and was stopped.`)); }, timeoutMs);
    child.on('error', (e) => { clearTimeout(timer); reject(new HttpError(400, `Could not run the command: ${e.message}`)); });
    child.on('close', (code) => {
      clearTimeout(timer);
      flush(true);
      if (code === 0) resolve();
      else reject(new HttpError(400, `Command "${cmd}" failed (exit code ${code}). See the log above.`));
    });
  });
}

function hasIndex(dir) {
  return fs.existsSync(path.join(dir, 'index.html'));
}

/** Find the output folder after the build. */
function findOutput(dir, fw, cfgOut) {
  if (cfgOut) {
    if (!fs.existsSync(path.join(dir, cfgOut))) throw new HttpError(400, `Build finished but folder "${cfgOut}" does not exist (outputDirectory in hostify.json).`);
    return cfgOut;
  }
  const candidates = [...(fw ? fw.out : []), 'dist', 'build', 'out', 'public', '.output/public'];
  if (fw && fw.id === 'angular') {
    // Angular: dist/<name>/browser (v17+) or dist/<name>
    const dist = path.join(dir, 'dist');
    if (fs.existsSync(dist)) {
      for (const name of fs.readdirSync(dist)) candidates.unshift(`dist/${name}`, `dist/${name}/browser`);
    }
  }
  const found = candidates.find((c) => hasIndex(path.join(dir, c)));
  if (found) return found;
  if (fw && fw.id === 'next') throw new HttpError(400, 'Next.js needs a static export: add output: "export" to next.config.js. Hostify cannot run a Next.js server.');
  const any = candidates.find((c) => fs.existsSync(path.join(dir, c)));
  if (any) return any;
  throw new HttpError(400, 'Build finished but no output folder was found (dist, build, out…). Set "outputDirectory" in hostify.json.');
}

/**
 * Build if needed. Returns { outputDirectory, spa, framework }, or null when there is nothing to build.
 * @param opts { dir, cfg, env (project environment variables), log, allowed }
 */
async function maybeBuild({ dir, cfg, env, log, allowed }) {
  const p = plan(dir, cfg);
  if (!p) return null;
  if (!allowed) {
    log('Found a package.json build script, but builds are not enabled for this account.');
    log('Ask an admin to allow builds, or build with GitHub Actions (see the docs). Deploying the files as they are.');
    return null;
  }
  return exclusive(async () => {
    const started = Date.now();
    const boxed = sandbox.ready();
    log(`Detected ${p.framework ? p.framework.name : 'Node project'}${p.lockfile ? ` (${p.lockfile} found, installing with npm)` : ''}. Building${boxed ? ' in the sandbox' : ''}…`);
    const common = {
      LANG: 'C.UTF-8',
      TERM: 'dumb',
      NO_COLOR: '1',
      CI: '1',
      npm_config_update_notifier: 'false',
      npm_config_fund: 'false',
      npm_config_audit: 'false',
      NEXT_TELEMETRY_DISABLED: '1',
      ASTRO_TELEMETRY_DISABLED: '1',
      GATSBY_TELEMETRY_DISABLED: '1',
      NODE_OPTIONS: `--max-old-space-size=${config.buildMemoryMb}`,
      HOSTIFY: '1',
    };
    const s = sandbox.scratch();
    // Project environment variables (e.g. VITE_API_URL) are available during the build.
    const specFor = (cmd, extra) => {
      if (boxed) return sandbox.wrap(cmd, { dir, home: s.home, tmp: s.tmp, proc: s.proc, env: { ...common, ...env, ...extra } });
      const nodeDir = path.dirname(process.execPath);
      return {
        file: 'sh',
        args: ['-c', cmd],
        env: {
          PATH: `${path.join(dir, 'node_modules', '.bin')}:${nodeDir}:${process.env.PATH || '/usr/local/bin:/usr/bin:/bin'}`,
          HOME: s.home,
          TMPDIR: s.tmp,
          npm_config_cache: npmCache,
          ...common, ...env, ...extra,
        },
      };
    };
    const timeoutMs = config.buildTimeoutMs;
    const deadline = started + timeoutMs;
    const left = () => Math.max(1000, deadline - Date.now());
    try {
      if (p.installCommand) await exec(p.installCommand, specFor(p.installCommand, {}), { cwd: dir, log, timeoutMs: left() });
      await exec(p.buildCommand, specFor(p.buildCommand, { NODE_ENV: 'production' }), { cwd: dir, log, timeoutMs: left() });
      // node_modules is only needed for the build; delete it to save disk. Remove symlinks the build created too
      // (so a link pointing outside, e.g. at a server file, can never be served as a static file).
      cleanup(dir);
      const outputDirectory = findOutput(dir, p.framework, cfg.outputDirectory);
      log(`Build finished in ${((Date.now() - started) / 1000).toFixed(0)} s. Output folder: ${outputDirectory}/`);
      return { outputDirectory, spa: Boolean(p.framework && p.framework.spa), framework: p.framework ? p.framework.id : 'node' };
    } finally {
      cleanup(dir);
      s.cleanup();
    }
  });
}

/** Delete node_modules and every symlink in the build folder. */
function cleanup(dir) {
  fs.rmSync(path.join(dir, 'node_modules'), { recursive: true, force: true });
  const walk = (d) => {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isSymbolicLink()) fs.rmSync(p, { force: true });
      else if (e.isDirectory()) walk(p);
      else if (!e.isFile()) fs.rmSync(p, { force: true }); // fifo, socket…
    }
  };
  walk(dir);
}

/** Count files + bytes in a folder (after the build). */
function measure(dir) {
  let files = 0;
  let bytes = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) { files++; bytes += fs.statSync(p).size; }
    }
  };
  walk(dir);
  return { files, bytes };
}

module.exports = { maybeBuild, plan, detect, measure, cleanup, FRAMEWORKS };
