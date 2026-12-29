import { getQuickJS, shouldInterruptAfterDeadline } from 'quickjs-emscripten';
import { isValidSandboxFilename } from './sandboxCatalog';

export interface SandboxLogEntry {
  level: 'log' | 'warn' | 'error' | 'info';
  text: string;
}

export interface SandboxRunResult {
  ok: boolean;
  runtime: 'quickjs' | 'python';
  logs: SandboxLogEntry[];
  returnValue: string;
  error?: string;
  durationMs: number;
  files: Record<string, string>;
  changedFiles: string[];
  truncatedLogs: boolean;
}

export interface QuickJsOptions {
  timeoutMs?: number;
  memoryLimitMb?: number;
  files?: Record<string, string>;
}

const MAX_CODE_CHARS = 100_000;
const MAX_LOG_LINES = 250;
const MAX_LOG_CHARS = 32_000;
const MAX_FILE_COUNT = 32;
const MAX_FILE_BYTES = 256_000;

export function clampTimeoutMs(value: number | undefined): number {
  if (!Number.isFinite(value)) return 2500;
  return Math.min(10_000, Math.max(150, Math.round(value as number)));
}

export function clampMemoryLimitMb(value: number | undefined): number {
  if (!Number.isFinite(value)) return 32;
  return Math.min(128, Math.max(4, Math.round(value as number)));
}

function formatQuickJsError(raw: unknown): string {
  if (raw && typeof raw === 'object') {
    const obj = raw as { name?: string; message?: string; stack?: string };
    const msg = obj.message || JSON.stringify(raw);
    return obj.name ? `${obj.name}: ${msg}` : msg;
  }
  return String(raw ?? 'Unknown sandbox error');
}

function sanitizeFilesMap(input: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input) return out;
  let count = 0;
  for (const [k, v] of Object.entries(input)) {
    if (count >= MAX_FILE_COUNT) break;
    if (!isValidSandboxFilename(k)) continue;
    out[k] = String(v ?? '').slice(0, MAX_FILE_BYTES);
    count++;
  }
  return out;
}

function stringifyVal(val: unknown): string {
  if (val === undefined) return 'undefined';
  if (val === null) return 'null';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

export async function runQuickJsSandbox(
  code: string,
  options: QuickJsOptions = {}
): Promise<SandboxRunResult> {
  const start = performance.now();
  const safeFiles = sanitizeFilesMap(options.files);
  const initialSnapshot = { ...safeFiles };
  const logs: SandboxLogEntry[] = [];
  let totalLogChars = 0;
  let truncatedLogs = false;

  if (code.length > MAX_CODE_CHARS) {
    return {
      ok: false,
      runtime: 'quickjs',
      logs: [],
      returnValue: 'undefined',
      error: `Code exceeds maximum sandbox size (${MAX_CODE_CHARS.toLocaleString()} characters).`,
      durationMs: Math.round(performance.now() - start),
      files: safeFiles,
      changedFiles: [],
      truncatedLogs: false,
    };
  }

  const timeoutMs = clampTimeoutMs(options.timeoutMs);
  const memoryLimitMb = clampMemoryLimitMb(options.memoryLimitMb);

  const pushLog = (level: SandboxLogEntry['level'], args: unknown[]) => {
    if (logs.length >= MAX_LOG_LINES || totalLogChars >= MAX_LOG_CHARS) {
      truncatedLogs = true;
      return;
    }
    const text = args.map(stringifyVal).join(' ').slice(0, 2000);
    logs.push({ level, text });
    totalLogChars += text.length;
  };

  const QuickJS = await getQuickJS();
  const runtime = QuickJS.newRuntime();
  runtime.setMemoryLimit(memoryLimitMb * 1024 * 1024);
  runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + timeoutMs));
  const vm = runtime.newContext();

  try {
    // 1. Safe console implementation
    const consoleObj = vm.newObject();
    for (const level of ['log', 'warn', 'error', 'info'] as const) {
      const fn = vm.newFunction(level, (...handles) => {
        const values = handles.map((h) => vm.dump(h));
        pushLog(level, values);
      });
      vm.setProp(consoleObj, level, fn);
      fn.dispose();
    }
    vm.setProp(vm.global, 'console', consoleObj);
    consoleObj.dispose();

    // 2. Isolated in-memory virtual filesystem (no host disk access)
    const fsObj = vm.newObject();
    const readFileFn = vm.newFunction('readFile', (nameHandle) => {
      const filename = String(vm.dump(nameHandle) ?? '');
      if (!isValidSandboxFilename(filename) || !(filename in safeFiles)) {
        throw new Error(`File not found in virtual FS: ${filename}`);
      }
      return vm.newString(safeFiles[filename]);
    });
    const writeFileFn = vm.newFunction('writeFile', (nameHandle, contentHandle) => {
      const filename = String(vm.dump(nameHandle) ?? '');
      if (!isValidSandboxFilename(filename)) {
        throw new Error(`Invalid filename: ${filename}`);
      }
      if (!(filename in safeFiles) && Object.keys(safeFiles).length >= MAX_FILE_COUNT) {
        throw new Error(`Virtual FS file limit reached (${MAX_FILE_COUNT}).`);
      }
      const text = String(vm.dump(contentHandle) ?? '');
      if (text.length > MAX_FILE_BYTES) {
        throw new Error(`File too large (max ${MAX_FILE_BYTES.toLocaleString()} bytes).`);
      }
      safeFiles[filename] = text;
      return vm.undefined;
    });
    const existsFn = vm.newFunction('exists', (nameHandle) => {
      const filename = String(vm.dump(nameHandle) ?? '');
      return filename in safeFiles ? vm.true : vm.false;
    });
    const listFilesFn = vm.newFunction('listFiles', () => {
      const arr = vm.newArray();
      Object.keys(safeFiles).forEach((name, idx) => {
        const str = vm.newString(name);
        vm.setProp(arr, idx, str);
        str.dispose();
      });
      return arr;
    });
    vm.setProp(fsObj, 'readFile', readFileFn);
    vm.setProp(fsObj, 'writeFile', writeFileFn);
    vm.setProp(fsObj, 'exists', existsFn);
    vm.setProp(fsObj, 'listFiles', listFilesFn);
    readFileFn.dispose();
    writeFileFn.dispose();
    existsFn.dispose();
    listFilesFn.dispose();
    vm.setProp(vm.global, 'sandboxFS', fsObj);
    fsObj.dispose();

    // 3. Execute code with hard timeout & memory limit
    const result = vm.evalCode(code, 'sandbox-main.js');
    if (result.error) {
      const dumped = vm.dump(result.error);
      result.error.dispose();
      const rawMsg = formatQuickJsError(dumped);
      const isInterrupted = /interrupted/i.test(rawMsg);
      const changedFiles = Object.keys(safeFiles).filter((k) => safeFiles[k] !== initialSnapshot[k]);
      return {
        ok: false,
        runtime: 'quickjs',
        logs,
        returnValue: 'undefined',
        error: isInterrupted
          ? `Execution stopped after ${timeoutMs} ms timeout (infinite loop or slow script blocked).`
          : rawMsg,
        durationMs: Math.round(performance.now() - start),
        files: safeFiles,
        changedFiles,
        truncatedLogs,
      };
    }

    const dumpedReturn = vm.dump(result.value);
    result.value.dispose();
    const changedFiles = Object.keys(safeFiles).filter((k) => safeFiles[k] !== initialSnapshot[k]);

    return {
      ok: true,
      runtime: 'quickjs',
      logs,
      returnValue: stringifyVal(dumpedReturn),
      durationMs: Math.round(performance.now() - start),
      files: safeFiles,
      changedFiles,
      truncatedLogs,
    };
  } finally {
    vm.dispose();
    runtime.dispose();
  }
}

// ---------------------------------------------------------------------------
// Lazy Browser-Only Pyodide (CPython 3 in WebAssembly)
// ---------------------------------------------------------------------------
interface PyodideInstance {
  FS: {
    writeFile: (path: string, data: string) => void;
    readFile: (path: string, opts: { encoding: 'utf8' }) => string;
    readdir: (path: string) => string[];
    analyzePath: (path: string) => { exists: boolean };
    mkdirTree: (path: string) => void;
    unlink: (path: string) => void;
    isFile: (mode: number) => boolean;
    stat: (path: string) => { mode: number };
  };
  setStdout: (opts: { batched: (line: string) => void }) => void;
  setStderr: (opts: { batched: (line: string) => void }) => void;
  runPythonAsync: (code: string) => Promise<unknown>;
}

const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/';
let pyodidePromise: Promise<PyodideInstance> | null = null;

function loadScriptOnce(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if ((window as unknown as { loadPyodide?: unknown }).loadPyodide) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Pyodide CDN script.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Unable to load Pyodide Wasm from jsDelivr CDN.'));
    document.head.appendChild(script);
  });
}

async function getPyodide(): Promise<PyodideInstance> {
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      await loadScriptOnce(`${PYODIDE_INDEX_URL}pyodide.js`);
      const loader = (
        window as unknown as {
          loadPyodide?: (opts: { indexURL: string }) => Promise<PyodideInstance>;
        }
      ).loadPyodide;
      if (!loader) throw new Error('Pyodide loader missing after script load.');
      return loader({ indexURL: PYODIDE_INDEX_URL });
    })();
  }
  try {
    return await pyodidePromise;
  } catch (err) {
    pyodidePromise = null;
    throw err;
  }
}

export async function runPythonInPyodide(
  code: string,
  files: Record<string, string> = {},
  onStatus?: (msg: string) => void
): Promise<SandboxRunResult> {
  const start = performance.now();
  const safeFiles = sanitizeFilesMap(files);
  const initialSnapshot = { ...safeFiles };
  const logs: SandboxLogEntry[] = [];
  let totalLogChars = 0;
  let truncatedLogs = false;

  const pushLog = (level: SandboxLogEntry['level'], text: string) => {
    if (logs.length >= MAX_LOG_LINES || totalLogChars >= MAX_LOG_CHARS) {
      truncatedLogs = true;
      return;
    }
    const line = text.slice(0, 2000);
    logs.push({ level, text: line });
    totalLogChars += line.length;
  };

  try {
    onStatus?.('Loading CPython 3 WebAssembly (Pyodide)...');
    const pyodide = await getPyodide();
    onStatus?.('Running Python inside Wasm sandbox...');

    const workDir = '/workspace';
    if (!pyodide.FS.analyzePath(workDir).exists) {
      pyodide.FS.mkdirTree(workDir);
    }
    // Clear old files in /workspace so every run is clean & deterministic
    for (const entry of pyodide.FS.readdir(workDir)) {
      if (entry === '.' || entry === '..') continue;
      try {
        pyodide.FS.unlink(`${workDir}/${entry}`);
      } catch {
        // ignore subdirs
      }
    }
    for (const [name, content] of Object.entries(safeFiles)) {
      pyodide.FS.writeFile(`${workDir}/${name}`, content);
    }

    pyodide.setStdout({ batched: (line) => pushLog('log', line) });
    pyodide.setStderr({ batched: (line) => pushLog('error', line) });

    await pyodide.runPythonAsync(`import os\nos.chdir("${workDir}")`);
    const result = await pyodide.runPythonAsync(code);

    // Sync files back out of Emscripten FS
    for (const entry of pyodide.FS.readdir(workDir)) {
      if (entry === '.' || entry === '..') continue;
      if (!isValidSandboxFilename(entry)) continue;
      try {
        const stat = pyodide.FS.stat(`${workDir}/${entry}`);
        if (pyodide.FS.isFile(stat.mode)) {
          safeFiles[entry] = pyodide.FS.readFile(`${workDir}/${entry}`, { encoding: 'utf8' }).slice(
            0,
            MAX_FILE_BYTES
          );
        }
      } catch {
        // skip unreadable/binary files
      }
    }

    const changedFiles = Object.keys(safeFiles).filter((k) => safeFiles[k] !== initialSnapshot[k]);
    return {
      ok: true,
      runtime: 'python',
      logs,
      returnValue: result === undefined ? 'None' : stringifyVal(result),
      durationMs: Math.round(performance.now() - start),
      files: safeFiles,
      changedFiles,
      truncatedLogs,
    };
  } catch (err) {
    return {
      ok: false,
      runtime: 'python',
      logs,
      returnValue: 'None',
      error: err instanceof Error ? err.message : String(err),
      durationMs: Math.round(performance.now() - start),
      files: safeFiles,
      changedFiles: Object.keys(safeFiles).filter((k) => safeFiles[k] !== initialSnapshot[k]),
      truncatedLogs,
    };
  }
}
