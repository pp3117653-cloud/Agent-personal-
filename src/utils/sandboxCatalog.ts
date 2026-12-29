export type SandboxRuntimeId = 'quickjs' | 'python' | 'html';

export interface SandboxVirtualFile {
  name: string;
  content: string;
}

export interface SandboxRepoEntry {
  id: string;
  name: string;
  repo: string;
  url: string;
  license: string;
  isolation: string;
  status: 'Built-in Live' | 'On-Demand Wasm' | 'Optional Cloud' | 'Self-Host Reference';
  description: string;
  bestFor: string;
  setupCommand: string;
}

export interface SandboxPreset {
  id: string;
  runtime: SandboxRuntimeId;
  label: string;
  description: string;
  files: SandboxVirtualFile[];
}

export const SANDBOX_GITHUB_REPOS: SandboxRepoEntry[] = [
  {
    id: 'quickjs-emscripten',
    name: 'QuickJS Emscripten',
    repo: 'justjake/quickjs-emscripten',
    url: 'https://github.com/justjake/quickjs-emscripten',
    license: 'MIT',
    isolation: 'WebAssembly VM · memory & CPU deadline',
    status: 'Built-in Live',
    description:
      'Compiles Fabrice Bellard’s QuickJS C engine to WebAssembly so untrusted JavaScript runs with hard memory caps, interruptible timeouts, and zero host DOM/Node access.',
    bestFor: 'Instant safe JS execution, algorithm checks, JSON transforms, and agent tool code.',
    setupCommand: 'npm install quickjs-emscripten',
  },
  {
    id: 'pyodide',
    name: 'Pyodide (CPython Wasm)',
    repo: 'pyodide/pyodide',
    url: 'https://github.com/pyodide/pyodide',
    license: 'MPL-2.0',
    isolation: 'WebAssembly VM · Emscripten virtual FS',
    status: 'On-Demand Wasm',
    description:
      'Full CPython 3 runtime compiled to WebAssembly running directly inside your browser with standard library modules, math, statistics, JSON, CSV, and optional NumPy/Pandas.',
    bestFor: 'Data analysis, math verification, CSV processing, and pure Python agent scripts.',
    setupCommand: 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/pyodide.js',
  },
  {
    id: 'e2b',
    name: 'E2B Agent Sandbox',
    repo: 'e2b-dev/e2b',
    url: 'https://github.com/e2b-dev/e2b',
    license: 'Apache-2.0',
    isolation: 'Firecracker microVM (separate Linux kernel)',
    status: 'Optional Cloud',
    description:
      'Hardware-isolated cloud Linux microVMs built specifically for AI agents that need bash, git, Python packages, headless browsers, and persistent filesystem snapshots.',
    bestFor: 'Heavy coding agents, installing arbitrary pip/npm packages, and full Linux shells.',
    setupCommand: 'npm install @e2b/code-interpreter  # Requires E2B_API_KEY in Settings > Secrets',
  },
  {
    id: 'microsandbox',
    name: 'Microsandbox',
    repo: 'microsandbox/microsandbox',
    url: 'https://github.com/microsandbox/microsandbox',
    license: 'Apache-2.0',
    isolation: 'Local self-hosted microVM (libkrun)',
    status: 'Self-Host Reference',
    description:
      'Open-source local microVM runner that gives AI agents hardware-level VM isolation on your own computer or server without requiring a managed cloud vendor.',
    bestFor: 'Private local Linux VMs with OCI container images and MCP server support.',
    setupCommand: 'curl -sSL https://get.microsandbox.dev | sh && msb server start --dev',
  },
  {
    id: 'webcontainer',
    name: 'WebContainer API',
    repo: 'stackblitz/webcontainer-core',
    url: 'https://github.com/stackblitz/webcontainer-core',
    license: 'Source-available / MIT API',
    isolation: 'Browser Wasm OS + Service Worker',
    status: 'Self-Host Reference',
    description:
      'In-browser OS runtime capable of running Node.js, Vite, and npm dev servers client-side when served with cross-origin isolation (COOP/COEP) headers.',
    bestFor: 'Full-stack browser IDEs with live Vite/Next.js previews.',
    setupCommand: 'npm install @webcontainer/api',
  },
  {
    id: 'nsjail',
    name: 'NsJail',
    repo: 'google/nsjail',
    url: 'https://github.com/google/nsjail',
    license: 'Apache-2.0',
    isolation: 'Linux namespaces + seccomp-bpf + cgroups',
    status: 'Self-Host Reference',
    description:
      'Google’s lightweight Linux process isolation tool enforcing strict syscall filters, read-only mounts, memory limits, and network isolation for untrusted binaries.',
    bestFor: 'Self-hosted competitive programming judges and hardened CLI execution.',
    setupCommand: 'docker run --rm -it ghcr.io/google/nsjail:latest',
  },
  {
    id: 'gvisor',
    name: 'gVisor',
    repo: 'google/gvisor',
    url: 'https://github.com/google/gvisor',
    license: 'Apache-2.0',
    isolation: 'User-space application kernel (runsc)',
    status: 'Self-Host Reference',
    description:
      'OCI-compatible container runtime that intercepts syscalls in a memory-safe Go user-space kernel to drastically shrink the host Linux attack surface.',
    bestFor: 'Drop-in stronger isolation for Docker and Kubernetes agent fleets.',
    setupCommand: 'docker run --runtime=runsc --rm alpine uname -a',
  },
];

export const SANDBOX_PRESETS: SandboxPreset[] = [
  {
    id: 'qjs-isolation',
    runtime: 'quickjs',
    label: 'Isolation & Virtual FS',
    description: 'Verifies host globals are blocked and writes a JSON report to sandboxFS.',
    files: [
      {
        name: 'main.js',
        content: `// Runs inside QuickJS WebAssembly (justjake/quickjs-emscripten)
console.log("Checking host isolation...");
console.log("window:", typeof window);
console.log("document:", typeof document);
console.log("process:", typeof process);
console.log("fetch:", typeof fetch);

const raw = sandboxFS.readFile("scores.json");
const scores = JSON.parse(raw);
const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
const max = Math.max(...scores);

const report = {
  count: scores.length,
  average: Number(avg.toFixed(2)),
  highest: max,
  passed: scores.filter((s) => s >= 70).length,
};

sandboxFS.writeFile("report.json", JSON.stringify(report, null, 2));
console.log("Saved report.json to virtual FS:", sandboxFS.listFiles().join(", "));
report;`,
      },
      {
        name: 'scores.json',
        content: '[62, 74, 88, 91, 95, 68, 83, 79]',
      },
    ],
  },
  {
    id: 'qjs-loop-guard',
    runtime: 'quickjs',
    label: 'Infinite-Loop Guard',
    description: 'Intentionally runs forever to prove the Wasm CPU deadline kills it cleanly.',
    files: [
      {
        name: 'main.js',
        content: `// Tests the QuickJS interrupt handler deadline.
// Adjust the Timeout setting above to kill slow or infinite loops safely.
let iterations = 0;
console.log("Starting runaway loop inside Wasm VM...");
while (true) {
  iterations++;
}
iterations;`,
      },
    ],
  },
  {
    id: 'qjs-algorithm',
    runtime: 'quickjs',
    label: 'Prime Sieve & Stats',
    description: 'Computes prime numbers up to 10,000 using the Sieve of Eratosthenes.',
    files: [
      {
        name: 'main.js',
        content: `function sieve(limit) {
  const isPrime = new Uint8Array(limit + 1).fill(1);
  isPrime[0] = isPrime[1] = 0;
  for (let p = 2; p * p <= limit; p++) {
    if (isPrime[p]) {
      for (let m = p * p; m <= limit; m += p) isPrime[m] = 0;
    }
  }
  const primes = [];
  for (let i = 2; i <= limit; i++) {
    if (isPrime[i]) primes.push(i);
  }
  return primes;
}

const primes = sieve(10000);
console.log("Primes <= 10,000:", primes.length);
console.log("First 10:", primes.slice(0, 10).join(", "));
console.log("Largest:", primes[primes.length - 1]);
sandboxFS.writeFile("primes-summary.txt", \`Found \${primes.length} primes. Largest: \${primes[primes.length - 1]}\`);
primes.length;`,
      },
    ],
  },
  {
    id: 'py-stats',
    runtime: 'python',
    label: 'Python Stats & CSV',
    description: 'Runs real CPython 3 via Pyodide Wasm to analyze virtual CSV data.',
    files: [
      {
        name: 'main.py',
        content: `import csv, io, json, statistics

with open("sales.csv", "r", encoding="utf-8") as f:
    rows = list(csv.DictReader(f))

revenues = [float(r["revenue"]) for r in rows]
report = {
    "months": len(rows),
    "total_revenue": sum(revenues),
    "mean_revenue": round(statistics.mean(revenues), 2),
    "median_revenue": round(statistics.median(revenues), 2),
    "best_month": max(rows, key=lambda r: float(r["revenue"]))["month"],
}

with open("summary.json", "w", encoding="utf-8") as f:
    json.dump(report, f, indent=2)

print("Analysis complete inside Pyodide Wasm:")
print(json.dumps(report, indent=2))`,
      },
      {
        name: 'sales.csv',
        content: `month,revenue
Jan,12400
Feb,15800
Mar,14950
Apr,19200
May,22100
Jun,20800`,
      },
    ],
  },
  {
    id: 'html-canvas',
    runtime: 'html',
    label: 'Interactive Orbital App',
    description: 'Renders inside a strict sandbox="allow-scripts" iframe (no host origin access).',
    files: [
      {
        name: 'index.html',
        content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; }
    body {
      height: 100vh; display: grid; place-items: center;
      background: #09090b; color: #f4f4f5; font-family: system-ui, sans-serif;
      overflow: hidden;
    }
    canvas { display: block; width: 100%; height: 100%; }
    .hud {
      position: fixed; bottom: 16px; left: 16px;
      font-size: 12px; color: #a1a1aa; font-family: ui-monospace, monospace;
      pointer-events: none;
    }
  </style>
</head>
<body>
  <canvas id="c"></canvas>
  <div class="hud">Move mouse to perturb orbit · Sandboxed iframe (no same-origin)</div>
  <script>
    const c = document.getElementById("c");
    const ctx = c.getContext("2d");
    let w, h, mx = 0.5, my = 0.5;
    const resize = () => { w = c.width = innerWidth; h = c.height = innerHeight; };
    addEventListener("resize", resize);
    addEventListener("mousemove", (e) => { mx = e.clientX / w; my = e.clientY / h; });
    resize();
    const nodes = Array.from({ length: 42 }, (_, i) => ({
      angle: (i / 42) * Math.PI * 2,
      radius: 80 + (i % 5) * 32,
      speed: 0.004 + (i % 4) * 0.0025,
      size: 2.5 + (i % 3),
    }));
    function frame(t) {
      ctx.fillStyle = "rgba(9, 9, 11, 0.22)";
      ctx.fillRect(0, 0, w, h);
      const cx = w * 0.5 + (mx - 0.5) * 90;
      const cy = h * 0.5 + (my - 0.5) * 90;
      for (const n of nodes) {
        n.angle += n.speed;
        const x = cx + Math.cos(n.angle + t * 0.0002) * n.radius;
        const y = cy + Math.sin(n.angle * 1.15) * (n.radius * 0.62);
        ctx.beginPath();
        ctx.arc(x, y, n.size, 0, Math.PI * 2);
        ctx.fillStyle = "#3b82f6";
        ctx.fill();
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  </script>
</body>
</html>`,
      },
    ],
  },
];

export function isValidSandboxFilename(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 64) return false;
  if (trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\')) return false;
  return /^[a-zA-Z0-9._-]+$/.test(trimmed);
}

export function sanitizeSandboxFilename(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '');
  return cleaned.slice(0, 64) || 'file.txt';
}
