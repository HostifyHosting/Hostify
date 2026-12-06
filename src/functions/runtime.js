'use strict';
// Runs user serverless functions in a QuickJS (WebAssembly) sandbox.
// User code does NOT run in Node: no fs, no real process, no require('child_process')…
// Every call gets a fresh runtime with memory, stack and time limits.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { newQuickJSWASMModule } = require('quickjs-emscripten');
const config = require('../config');
const PRELUDE = require('./prelude');
const hostApi = require('./host');

let modulePromise = null;
function qjs() {
  if (!modulePromise) modulePromise = newQuickJSWASMModule();
  return modulePromise;
}
// If a runtime leaks handles on dispose, load a fresh WASM module for the next call.
function resetModule() { modulePromise = null; }

const isESM = (src, file) => file.endsWith('.mjs') || (!file.endsWith('.cjs') && /(^|\n)\s*(import\s*[\w{*'"]|export\s+(default|async|function|const|let|var|class|\{|\*))/.test(src));

/**
 * Syntax + import check at deploy time (files are already written to root).
 * Returns an error message or null.
 */
async function checkSyntax(root, file) {
  const Q = await qjs();
  const rt = Q.newRuntime();
  rt.setMemoryLimit(32 * 1024 * 1024);
  setLoader(rt, root);
  const vm = rt.newContext();
  try {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    const esm = isESM(source, file);
    const code = esm ? source : `(function(module, exports, require){${source}\n})`;
    const r = vm.evalCode(code, file, { type: esm ? 'module' : 'global', compileOnly: true });
    if (r.error) {
      const e = vm.dump(r.error);
      r.error.dispose();
      // quickjs-emscripten reports an empty (undefined) "error" for modules that compile fine.
      if (e === undefined || e === null) return null;
      return (e && (e.message || String(e))) + (e && e.stack ? ' ' + String(e.stack).split('\n')[0].trim() : '');
    }
    r.value.dispose();
    return null;
  } finally {
    try { vm.dispose(); rt.dispose(); } catch { resetModule(); }
  }
}

/** A safe relative path inside the deployment folder, or null. */
function resolveInside(root, fromFile, spec) {
  if (!spec.startsWith('./') && !spec.startsWith('../') && !spec.startsWith('/')) return null;
  const baseDir = spec.startsWith('/') ? '' : path.posix.dirname(fromFile);
  const joined = path.posix.normalize(path.posix.join(baseDir, spec)).replace(/^\/+/, '');
  if (joined.startsWith('..')) return null;
  const candidates = [joined, joined + '.js', joined + '.mjs', joined + '.cjs', joined + '.json', joined + '/index.js', joined + '/index.mjs'];
  for (const c of candidates) {
    const abs = path.join(root, c);
    if (!abs.startsWith(root + path.sep)) continue;
    try {
      const st = fs.lstatSync(abs);
      if (st.isFile() && st.size <= 2 * 1024 * 1024) return c;
    } catch { /* try next */ }
  }
  return null;
}

function setLoader(rt, root) {
  rt.setModuleLoader(
    (name) => { try {
      if (name === 'hostify' || name === '@hostify/kv') return HOSTIFY_MODULE;
      const abs = path.join(root, name);
      if (!abs.startsWith(root + path.sep)) return { error: new Error('Imports outside the project are not allowed: ' + name) };
      const src = fs.readFileSync(abs, 'utf8');
      if (name.endsWith('.json')) return `export default ${JSON.stringify(JSON.parse(src))};`;
      if (isESM(src, name)) return src;
      // CommonJS file imported from ESM.
      return `const m = globalThis.__makeRequire('')('/${name}'); export default m;`;
    } catch (e) { return { error: e }; } },
    (base, spec) => {
      if (spec === 'hostify' || spec === '@hostify/kv') return spec;
      const r = resolveInside(root, base.replace(/^\/+/, ''), spec);
      if (!r) return { error: new Error(spec.startsWith('.') || spec.startsWith('/') ? `Module "${spec}" not found` : `Package "${spec}" is not supported (only project files and "hostify" can be imported).`) };
      return r;
    },
  );
}

const HOSTIFY_MODULE = `const H = globalThis.Hostify; export const kv = H.kv; export const env = H.env; export default H;`;

/**
 * @param o.root        deployment folder on disk
 * @param o.file        function file, e.g. "api/hello.js"
 * @param o.request     {method, url, headers:[[k,v]], body:string|null, bin:boolean}
 * @param o.params      dynamic route params
 * @param o.env         environment variables (object)
 * @param o.timeoutMs
 * @param o.projectId
 * @returns {Promise<{status, headers, body:Buffer|null, logs:string[], error?:string}>}
 */
async function invoke(o) {
  const Q = await qjs();
  const started = Date.now();
  const deadline = started + o.timeoutMs;
  const logs = [];
  let logBytes = 0;
  const pushLog = (level, msg) => {
    if (logBytes > 64 * 1024) return;
    const line = (level === 'log' || level === 'info' ? '' : level.toUpperCase() + ' ') + String(msg).slice(0, 8000);
    logBytes += line.length;
    logs.push(logBytes > 64 * 1024 ? '… (log truncated)' : line);
  };

  const rt = Q.newRuntime();
  rt.setMemoryLimit(config.fnMemoryMb * 1024 * 1024);
  rt.setMaxStackSize(1024 * 1024);
  rt.setInterruptHandler(() => Date.now() > deadline);
  setLoader(rt, o.root);
  const vm = rt.newContext();
  const deferreds = new Set();
  let alive = true;
  const host = hostApi.create({ projectId: o.projectId, deadline, root: o.root, resolveInside, depth: o.depth || 0 });

  function drain() {
    if (!alive) return;
    const r = rt.executePendingJobs();
    if (r.error) {
      const e = vm.dump(r.error);
      r.error.dispose();
      pushLog('error', 'Uncaught error: ' + (e && e.message ? e.message : String(e)));
    }
  }

  try {
    const fLog = vm.newFunction('__host_log', (lvl, msg) => { pushLog(vm.getString(lvl), vm.getString(msg)); });
    const fSync = vm.newFunction('__host_sync', (opH, argH) => {
      const s = host.sync(vm.getString(opH), JSON.parse(vm.getString(argH)));
      return vm.newString(s);
    });
    const fCall = vm.newFunction('__host_call', (opH, argH) => {
      const op = vm.getString(opH);
      const args = JSON.parse(vm.getString(argH));
      const d = vm.newPromise();
      deferreds.add(d);
      host.call(op, args).then((res) => {
        if (!alive) return;
        deferreds.delete(d);
        const s = vm.newString(JSON.stringify(res));
        d.resolve(s);
        s.dispose();
        d.dispose();
        drain();
      });
      return d.handle;
    });
    vm.setProp(vm.global, '__host_log', fLog); fLog.dispose();
    vm.setProp(vm.global, '__host_sync', fSync); fSync.dispose();
    vm.setProp(vm.global, '__host_call', fCall); fCall.dispose();
    const envH = vm.newString(JSON.stringify(o.env || {}));
    const parse = vm.evalCode('(s) => { globalThis.__env = JSON.parse(s); }');
    const set = vm.unwrapResult(parse);
    vm.unwrapResult(vm.callFunction(set, vm.undefined, envH)).dispose();
    set.dispose(); envH.dispose();

    vm.unwrapResult(vm.evalCode(PRELUDE, 'hostify:prelude')).dispose();

    // Load the function file.
    const src = fs.readFileSync(path.join(o.root, o.file), 'utf8');
    if (isESM(src, o.file)) {
      const r = vm.evalCode(`import * as m from '/${o.file}'; globalThis.__entry = m;`, 'hostify:entry', { type: 'module' });
      if (r.error) throw dumpErr(vm, r.error);
      r.value.dispose();
      drain();
    } else {
      const r = vm.evalCode(`(function(){ const e = globalThis.__makeRequire('')('/${o.file}'); globalThis.__entry = (typeof e === 'function') ? { default: e } : (e && typeof e === 'object' ? e : {}); })()`, 'hostify:entry');
      if (r.error) throw dumpErr(vm, r.error);
      r.value.dispose();
    }
    const hasEntry = vm.getProp(vm.global, '__entry');
    const entryOk = vm.typeof(hasEntry) === 'object';
    hasEntry.dispose();
    if (!entryOk) throw new Error('Could not load the module (possibly a top-level await or import error).');

    // Call the handler.
    const dispatch = vm.getProp(vm.global, '__dispatch');
    const inputH = vm.newString(JSON.stringify({ ...o.request, params: o.params || {} }));
    const parseInput = vm.unwrapResult(vm.evalCode('(s) => JSON.parse(s)'));
    const inputObj = vm.unwrapResult(vm.callFunction(parseInput, vm.undefined, inputH));
    parseInput.dispose(); inputH.dispose();
    const called = vm.callFunction(dispatch, vm.undefined, inputObj);
    dispatch.dispose(); inputObj.dispose();
    if (called.error) throw dumpErr(vm, called.error);
    const native = vm.resolvePromise(called.value);
    called.value.dispose();
    drain();

    let timer;
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve('timeout'), Math.max(0, deadline - Date.now())); });
    const outcome = await Promise.race([native, timeout]);
    clearTimeout(timer);
    if (outcome === 'timeout') {
      native.then((r) => { try { (r.value || r.error).dispose(); } catch { /* vm already closed */ } });
      throw Object.assign(new Error(`Function exceeded ${Math.round(o.timeoutMs / 1000)} s and was stopped.`), { code: 'TIMEOUT' });
    }
    if (outcome.error) throw dumpErr(vm, outcome.error);
    const json = vm.getString(outcome.value);
    outcome.value.dispose();
    const out = JSON.parse(json);
    const body = out.body == null ? null : Buffer.from(out.body, out.bin ? 'latin1' : 'utf8');
    return { status: out.status, headers: out.headers, body, logs, duration: Date.now() - started };
  } catch (e) {
    const timedOut = e.code === 'TIMEOUT' || /interrupted/.test(e.message || '');
    const msg = timedOut ? `Function exceeded ${Math.round(o.timeoutMs / 1000)} s and was stopped.`
      : /out of memory/i.test(e.message || '') ? `Function exceeded ${config.fnMemoryMb} MB of memory.`
        : (e.userError ? e.message : 'Error: ' + (e.message || String(e)));
    pushLog('error', msg + (e.userStack ? '\n' + e.userStack : ''));
    return { status: timedOut ? 504 : 500, headers: [], body: null, logs, error: msg, duration: Date.now() - started };
  } finally {
    alive = false;
    host.close();
    for (const d of deferreds) { try { d.dispose(); } catch { /* ignore */ } }
    try { vm.dispose(); rt.dispose(); } catch (err) {
      resetModule();
      if (!/interrupted/.test(String(err))) console.warn('[functions] dispose failed, reloading QuickJS:', err.message);
    }
  }
}

function dumpErr(vm, h) {
  const e = vm.dump(h);
  h.dispose();
  const err = new Error(e && e.message ? `${e.name || 'Error'}: ${e.message}` : String(e));
  err.userError = true;
  if (e && e.stack) err.userStack = String(e.stack).split('\n').filter((l) => !l.includes('hostify:prelude')).join('\n').trim();
  if (e && /interrupted/.test(e.message || '')) err.code = 'TIMEOUT';
  if (e && /out of memory/i.test(e.message || '')) err.message = 'out of memory';
  return err;
}

module.exports = { invoke, checkSyntax, isESM, randomId: () => crypto.randomUUID() };
