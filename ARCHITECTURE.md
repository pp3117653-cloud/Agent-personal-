# Atelier Agent — Architecture & Operations Guide

> **Non-Human Disclosure:** Atelier Agent is an AI software assistant. It is **not human** and does **not** possess consciousness, emotions, or personal agency.

## 1. Selected Coherent Stack (from 100 Evaluated Repositories)

Rather than bundling incompatible Python/Java/Go/Rust/PHP runtimes, Atelier Agent adopts one cohesive TypeScript-native architecture modeled on 8 selected open-source references (full matrix in **System & Safety → 100-Repo Stack**):

| Pillar | Selected Reference | Local Implementation |
| --- | --- | --- |
| Primary Agent Framework | `mastra-ai/mastra` | Structured plan → execute → render → reflect loop |
| Stateful Orchestration | `langchain-ai/langgraphjs` | Specialist routing, approval gates, retry, and turn rollback |
| Realtime Communication | `livekit/agents` | Native browser Web Speech input, `speechSynthesis` reply, vision upload, and instant barge-in `AbortController` interruption |
| Memory System | `TencentCloud/TencentDB-Agent-Memory` | Consent-gated 4-tier lifecycle (`episodic`, `semantic`, `procedural`, `long-term`) with TTL expiry, summarization, editing, and wipe |
| Observability | `AgentOps-AI/agentops` | Structured JSON server logs, client trace table, latency/feedback KPIs, JSON export, and Prometheus `/api/metrics` |
| Evaluation Framework | `mozilla-ai/any-agent` | Automated `node:test` + live in-app **Run Eval & Safety Suite** |
| Safety & Guardrails | `AI45Lab/AgentDoG` | Prompt-injection scanner, `<untrusted_data>` fencing, non-human honesty check, SSRF endpoint guard |
| External Tools Protocol | `mcp-use/mcp-use` | Typed MCP tool registry with role permissions, approval toggles, and SSRF validation |

## 2. Server APIs

- `GET /api/health` — Readiness status (`ok`, `builtInReady`, `model`, `uptimeSeconds`).
- `GET /api/metrics` — Prometheus plain-text counters (`requests_total`, `errors_total`, `safety_blocked_total`, `avg_latency_ms`, `uptime_seconds`).
- `POST /api/agent/run` — Defense-in-depth safety check + server-side Gemini Interactions API or SSRF-guarded custom OpenAI-compatible relay.
- `POST /api/agent/test-endpoint` — Tests connectivity to a user-provided custom endpoint URL.
- `POST /api/mcp/validate` — Validates external MCP server URLs against private IP / loopback / metadata SSRF rules.

## 3. Configuration & Secrets

Define server environment variables in `.env` (never commit real secrets; see `.env.example`):

- `GEMINI_API_KEY` — Server-side key for the built-in model engine (never exposed to browser JS).
- `PORT` — HTTP server port (default `3000`).
- `APP_URL` — Public base URL when deployed behind a proxy.

Custom endpoint Bearer tokens entered in **Model Connector** are held strictly in React memory for the current session and are never persisted to `localStorage`.

## 4. Data Retention, Privacy & Safety

- **Explicit Consent:** Memory notes, user goals, and standing preferences are **off by default** and injected into prompts only when **Consent** is turned on.
- **4-Tier Lifecycle:** Notes support `episodic`, `semantic`, `procedural`, and `long-term` tiers with optional expiry (7/30/90 days), inline edit/correct, tier summarization, pruning, and full deletion.
- **Storage Scope:** Tasks, non-sensitive config, reminders, memory notes, and traces reside locally in browser `localStorage`; the Express relay runs statelessly (`store: false`).
- **Prompt Injection Defense:** User inputs are inspected both client- and server-side; attached text files are wrapped inside `<untrusted_data>` fences with escaped control tags.

## 5. Deployment (Docker Compose)

```bash
cp .env.example .env
# Add your GEMINI_API_KEY in .env
docker compose up -d --build
```

Includes a non-root container image, `/api/health` healthcheck, rotating JSON logs (`10m × 3`), memory/CPU limits, and a daily rolling backup sidecar storing archives in `./backups` (7-day retention).

## 6. Testing

```bash
npx tsx --test src/utils/artifactParser.test.ts src/utils/spreadsheetEngine.test.ts src/utils/urlGuard.test.ts src/data/capabilityCatalog.test.ts src/utils/agentSystem.test.ts
npm run lint
npm run build
```

## 7. Honest Limitations

- Browser-native voice uses the Web Speech API; availability varies across browsers.
- JavaScript code executes inside a sandboxed browser iframe; full remote Linux shell execution requires attaching an external sandbox backend.
- Reminders run on demand via **Run now** rather than a hidden background server cron daemon.
- External MCP actions (sending emails, modifying calendars, posting publicly) are disabled by default until you connect and authorize an external MCP server.
