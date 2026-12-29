import type { McpPermission, McpToolDescriptor, SpecialistRole } from '../types/agent';

export interface RolePolicy {
  role: SpecialistRole;
  title: string;
  description: string;
  allowedPermissions: McpPermission[];
  canDelegateTo: SpecialistRole[];
}

export const ROLE_POLICIES: Record<SpecialistRole, RolePolicy> = {
  researcher: {
    role: 'researcher',
    title: 'Researcher',
    description: 'Finds public sources, compares evidence, and summarizes attached files.',
    allowedPermissions: ['read', 'network'],
    canDelegateTo: ['analyst', 'reviewer'],
  },
  builder: {
    role: 'builder',
    title: 'Builder',
    description: 'Generates code, interactive web apps, SVG/Canvas media, video reels, audio, and 3D scenes.',
    allowedPermissions: ['read', 'compute', 'render'],
    canDelegateTo: ['reviewer'],
  },
  analyst: {
    role: 'analyst',
    title: 'Analyst',
    description: 'Cleans uploaded datasets, builds live spreadsheet formulas, and creates charts.',
    allowedPermissions: ['read', 'compute', 'render'],
    canDelegateTo: ['reviewer'],
  },
  reviewer: {
    role: 'reviewer',
    title: 'Safety Reviewer',
    description: 'Inspects outputs for prompt-injection leaks, non-human honesty, and completeness.',
    allowedPermissions: ['read'],
    canDelegateTo: [],
  },
};

export const DEFAULT_MCP_TOOLS: McpToolDescriptor[] = [
  {
    id: 'mcp-web-search',
    name: 'web_search',
    server: 'builtin://search',
    description: 'Grounded web search & URL context retrieval with inline citations.',
    permissions: ['network', 'read'],
    requiresApproval: false,
    enabled: true,
  },
  {
    id: 'mcp-file-reader',
    name: 'file_reader',
    server: 'builtin://files',
    description: 'Parses uploaded CSV, Excel, JSON, Markdown, code, and images inside untrusted data fences.',
    permissions: ['read'],
    requiresApproval: false,
    enabled: true,
  },
  {
    id: 'mcp-media-renderer',
    name: 'artifact_renderer',
    server: 'builtin://sandbox',
    description: 'Renders SVG, Canvas2D PNG/WebM, Web Audio WAV, Three.js 3D, decks, sheets, and HTML apps.',
    permissions: ['compute', 'render'],
    requiresApproval: false,
    enabled: true,
  },
  {
    id: 'mcp-memory-store',
    name: 'memory_lifecycle',
    server: 'builtin://memory',
    description: 'Reads/writes consented episodic, semantic, procedural, and long-term memory entries.',
    permissions: ['read'],
    requiresApproval: true,
    enabled: true,
  },
  {
    id: 'mcp-external-webhook',
    name: 'external_action',
    server: 'mcp://connector-disabled',
    description: 'Placeholder gateway for user-connected email, calendar, or external app MCP servers.',
    permissions: ['external_action', 'network'],
    requiresApproval: true,
    enabled: false,
  },
];

export function selectSpecialistRole(prompt: string): SpecialistRole {
  const lower = prompt.toLowerCase();
  if (/\b(audit|security|safety|review|fact[- ]?check|injection|red[- ]?team)\b/.test(lower)) {
    return 'reviewer';
  }
  if (/\b(excel|csv|spreadsheet|budget|formula|chart|data|statistics|forecast|finance|kpi)\b/.test(lower)) {
    return 'analyst';
  }
  if (/\b(research|compare|source|citation|scholarship|market|competitor|news|summarize)\b/.test(lower)) {
    return 'researcher';
  }
  return 'builder';
}

export function canRoleUseTool(role: SpecialistRole, tool: McpToolDescriptor): {
  allowed: boolean;
  reason?: string;
} {
  if (!tool.enabled) {
    return { allowed: false, reason: `Tool "${tool.name}" is disabled.` };
  }
  const policy = ROLE_POLICIES[role];
  const unauthorized = tool.permissions.filter((p) => !policy.allowedPermissions.includes(p));
  if (unauthorized.length > 0) {
    return {
      allowed: false,
      reason: `Role "${policy.title}" lacks permission(s): ${unauthorized.join(', ')}.`,
    };
  }
  return { allowed: true };
}

export function canDelegate(from: SpecialistRole, to: SpecialistRole): boolean {
  return ROLE_POLICIES[from].canDelegateTo.includes(to);
}

export function buildReflectionNote(prompt: string, artifactCount: number, riskScore: number): string {
  const parts: string[] = [];
  if (artifactCount > 0) {
    parts.push(`Delivered ${artifactCount} auto-rendered file${artifactCount === 1 ? '' : 's'}.`);
  } else {
    parts.push('Responded inline (no file artifact emitted).');
  }
  if (riskScore > 0) {
    parts.push(`Input safety score ${riskScore}/100 inspected.`);
  }
  if (prompt.length > 260) {
    parts.push('Complex prompt decomposed cleanly.');
  }
  return parts.join(' ');
}
