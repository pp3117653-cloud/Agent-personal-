export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
}

function isIpv4PrivateOrLocal(hostname: string): boolean {
  const parts = hostname.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;

  const [a, b] = nums;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isIpv6PrivateOrLocal(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host.includes(':')) return false;
  if (host === '::1' || host === '::') return true;
  if (host.startsWith('fc') || host.startsWith('fd')) return true;
  if (host.startsWith('fe8') || host.startsWith('fe9') || host.startsWith('fea') || host.startsWith('feb')) {
    return true;
  }
  if (host.startsWith('::ffff:')) {
    const mapped = host.slice('::ffff:'.length);
    return isIpv4PrivateOrLocal(mapped);
  }
  return false;
}

export function isIpPrivateOrLocal(rawIp: string): boolean {
  const cleaned = rawIp.trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!cleaned) return true;
  if (cleaned.includes(':')) return isIpv6PrivateOrLocal(cleaned);
  return isIpv4PrivateOrLocal(cleaned);
}

/**
 * Validates a user-supplied custom model base URL for server-side relay.
 * Allows only public http/https endpoints and blocks loopback, private LAN,
 * and cloud metadata targets.
 */
export function validateExternalEndpointUrl(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a base URL for your model endpoint.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'The model endpoint URL is not a valid URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only http:// and https:// endpoints are supported.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    isIpv4PrivateOrLocal(host) ||
    isIpv6PrivateOrLocal(host)
  ) {
    return {
      valid: false,
      error:
        'Local or private network addresses cannot be relayed through the server. Switch connection mode to "Browser Direct" for local Ollama or LM Studio servers.',
    };
  }

  // Strip trailing slashes for consistent path joining.
  const normalized = trimmed.replace(/\/+$/, '');
  return { valid: true, normalizedUrl: normalized };
}

/**
 * Validates a URL used in href/src attributes to block executable schemes.
 */
export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Builds the OpenAI-compatible chat completions URL cleanly without duplicating path segments.
 */
export function buildChatCompletionsUrl(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  if (clean.endsWith('/v1')) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}
