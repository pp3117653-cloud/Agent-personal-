import type { OAuthProviderId, ProviderTokenRecord } from './oauthHelpers';

export interface OAuthProviderMeta {
  id: OAuthProviderId;
  name: string;
  description: string;
  dashboardUrl: string;
  clientIdEnv: string;
  clientSecretEnv: string;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string;
  scopeSeparator?: string;
  tokenAuthMode: 'body' | 'basic';
  extraAuthorizeParams?: Record<string, string>;
  capabilities: Array<{ id: string; label: string; approvalRequired: boolean }>;
}

export const OAUTH_PROVIDERS: Record<OAuthProviderId, OAuthProviderMeta> = {
  linkedin: {
    id: 'linkedin',
    name: 'LinkedIn',
    description: 'Read your LinkedIn profile and publish drafted posts with your approval.',
    dashboardUrl: 'https://www.linkedin.com/developers/apps',
    clientIdEnv: 'LINKEDIN_CLIENT_ID',
    clientSecretEnv: 'LINKEDIN_CLIENT_SECRET',
    authorizeUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken',
    scopes: 'openid profile email w_member_social',
    tokenAuthMode: 'body',
    capabilities: [
      { id: 'linkedin.get_profile', label: 'Read profile', approvalRequired: false },
      { id: 'linkedin.create_post', label: 'Publish text post', approvalRequired: true },
    ],
  },
  meta: {
    id: 'meta',
    name: 'Instagram / Meta',
    description: 'Connect Instagram Business & Facebook Pages via Meta Graph API to inspect linked accounts.',
    dashboardUrl: 'https://developers.facebook.com/apps/',
    clientIdEnv: 'META_APP_ID',
    clientSecretEnv: 'META_APP_SECRET',
    authorizeUrl: 'https://www.facebook.com/v21.0/dialog/oauth',
    tokenUrl: 'https://graph.facebook.com/v21.0/oauth/access_token',
    scopes: 'public_profile pages_show_list instagram_basic',
    scopeSeparator: ',',
    tokenAuthMode: 'body',
    capabilities: [
      { id: 'meta.get_profile', label: 'Read Meta profile', approvalRequired: false },
      { id: 'meta.list_instagram_accounts', label: 'List linked Instagram accounts', approvalRequired: false },
    ],
  },
  github: {
    id: 'github',
    name: 'GitHub',
    description: 'Let your AI list repositories, inspect your profile, and open issues with approval.',
    dashboardUrl: 'https://github.com/settings/developers',
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scopes: 'read:user repo',
    tokenAuthMode: 'body',
    capabilities: [
      { id: 'github.get_user', label: 'Read GitHub profile', approvalRequired: false },
      { id: 'github.list_repos', label: 'List recent repos', approvalRequired: false },
      { id: 'github.create_issue', label: 'Create issue', approvalRequired: true },
    ],
  },
  slack: {
    id: 'slack',
    name: 'Slack',
    description: 'List workspace channels and post drafted messages with explicit approval.',
    dashboardUrl: 'https://api.slack.com/apps',
    clientIdEnv: 'SLACK_CLIENT_ID',
    clientSecretEnv: 'SLACK_CLIENT_SECRET',
    authorizeUrl: 'https://slack.com/oauth/v2/authorize',
    tokenUrl: 'https://slack.com/api/oauth.v2.access',
    scopes: 'channels:read chat:write',
    scopeSeparator: ',',
    tokenAuthMode: 'body',
    capabilities: [
      { id: 'slack.list_channels', label: 'List channels', approvalRequired: false },
      { id: 'slack.post_message', label: 'Post message', approvalRequired: true },
    ],
  },
  discord: {
    id: 'discord',
    name: 'Discord',
    description: 'Read your Discord identity and list joined servers so the AI can tailor updates.',
    dashboardUrl: 'https://discord.com/developers/applications',
    clientIdEnv: 'DISCORD_CLIENT_ID',
    clientSecretEnv: 'DISCORD_CLIENT_SECRET',
    authorizeUrl: 'https://discord.com/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    scopes: 'identify guilds',
    tokenAuthMode: 'body',
    capabilities: [
      { id: 'discord.get_user', label: 'Read Discord profile', approvalRequired: false },
      { id: 'discord.list_guilds', label: 'List servers', approvalRequired: false },
    ],
  },
  notion: {
    id: 'notion',
    name: 'Notion',
    description: 'Search pages and databases shared with your Notion integration.',
    dashboardUrl: 'https://www.notion.so/profile/integrations',
    clientIdEnv: 'NOTION_CLIENT_ID',
    clientSecretEnv: 'NOTION_CLIENT_SECRET',
    authorizeUrl: 'https://api.notion.com/v1/oauth/authorize',
    tokenUrl: 'https://api.notion.com/v1/oauth/token',
    scopes: '',
    tokenAuthMode: 'basic',
    extraAuthorizeParams: { owner: 'user' },
    capabilities: [
      { id: 'notion.search_pages', label: 'Search Notion pages', approvalRequired: false },
    ],
  },
};

export const OAUTH_PROVIDER_LIST: OAuthProviderMeta[] = Object.values(OAUTH_PROVIDERS);

export function isOAuthProviderId(value: string): value is OAuthProviderId {
  return Object.prototype.hasOwnProperty.call(OAUTH_PROVIDERS, value);
}

export function isProviderConfigured(provider: OAuthProviderId): boolean {
  const meta = OAUTH_PROVIDERS[provider];
  return Boolean(
    process.env[meta.clientIdEnv]?.trim() && process.env[meta.clientSecretEnv]?.trim()
  );
}

export async function fetchAccountLabel(
  provider: OAuthProviderId,
  accessToken: string
): Promise<string | undefined> {
  const signal = AbortSignal.timeout(8_000);
  try {
    if (provider === 'github') {
      const r = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Atelier-Agent',
        },
        signal,
      });
      if (!r.ok) return undefined;
      const d = (await r.json()) as { login?: string };
      return d.login ? `@${d.login}` : undefined;
    }
    if (provider === 'linkedin') {
      const r = await fetch('https://api.linkedin.com/v2/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal,
      });
      if (!r.ok) return undefined;
      const d = (await r.json()) as { name?: string; email?: string };
      return d.name || d.email;
    }
    if (provider === 'meta') {
      const r = await fetch(
        `https://graph.facebook.com/v21.0/me?fields=id,name&access_token=${encodeURIComponent(accessToken)}`,
        { signal }
      );
      if (!r.ok) return undefined;
      const d = (await r.json()) as { name?: string };
      return d.name;
    }
    if (provider === 'discord') {
      const r = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal,
      });
      if (!r.ok) return undefined;
      const d = (await r.json()) as { username?: string };
      return d.username ? `@${d.username}` : undefined;
    }
    if (provider === 'slack') {
      const r = await fetch('https://slack.com/api/auth.test', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal,
      });
      if (!r.ok) return undefined;
      const d = (await r.json()) as { ok?: boolean; team?: string; user?: string };
      return d.ok ? `${d.user ?? 'user'} (${d.team ?? 'workspace'})` : undefined;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export async function executePairedAction(
  provider: OAuthProviderId,
  token: ProviderTokenRecord,
  action: string,
  params: Record<string, unknown>
): Promise<{ ok: boolean; summary: string; data?: unknown; error?: string }> {
  const signal = AbortSignal.timeout(10_000);
  const accessToken = token.accessToken;

  if (provider === 'github') {
    if (action === 'github.get_user') {
      const r = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Atelier-Agent',
        },
        signal,
      });
      const data = (await r.json()) as Record<string, unknown>;
      if (!r.ok) return { ok: false, summary: 'GitHub request failed.', error: String(data['message'] || r.status) };
      return {
        ok: true,
        summary: `GitHub user @${String(data['login'] ?? '')} — ${String(data['public_repos'] ?? 0)} public repos.`,
        data: { login: data['login'], name: data['name'], publicRepos: data['public_repos'], url: data['html_url'] },
      };
    }
    if (action === 'github.list_repos') {
      const r = await fetch('https://api.github.com/user/repos?sort=updated&per_page=8', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Atelier-Agent',
        },
        signal,
      });
      const data = (await r.json()) as Array<{ full_name?: string; html_url?: string; private?: boolean; language?: string }>;
      if (!r.ok) return { ok: false, summary: 'Could not list repos.', error: `HTTP ${r.status}` };
      const repos = data.slice(0, 8).map((repo) => ({
        name: repo.full_name,
        url: repo.html_url,
        language: repo.language || 'Unknown',
        visibility: repo.private ? 'Private' : 'Public',
      }));
      return { ok: true, summary: `Loaded ${repos.length} recently updated GitHub repositories.`, data: repos };
    }
    if (action === 'github.create_issue') {
      const repo = String(params['repo'] ?? '').trim();
      const title = String(params['title'] ?? '').trim().slice(0, 200);
      const body = String(params['body'] ?? '').trim().slice(0, 4000);
      if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo) || !title) {
        return { ok: false, summary: 'Invalid repo or title.', error: 'Use owner/repo and a non-empty title.' };
      }
      const r = await fetch(`https://api.github.com/repos/${repo}/issues`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Atelier-Agent',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title, body }),
        signal,
      });
      const data = (await r.json()) as { html_url?: string; number?: number; message?: string };
      if (!r.ok) return { ok: false, summary: 'Could not create issue.', error: data.message || `HTTP ${r.status}` };
      return {
        ok: true,
        summary: `Created issue #${data.number} in ${repo}.`,
        data: { number: data.number, url: data.html_url },
      };
    }
  }

  if (provider === 'linkedin') {
    if (action === 'linkedin.get_profile') {
      const r = await fetch('https://api.linkedin.com/v2/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal,
      });
      const data = (await r.json()) as Record<string, unknown>;
      if (!r.ok) return { ok: false, summary: 'LinkedIn profile lookup failed.', error: `HTTP ${r.status}` };
      return {
        ok: true,
        summary: `LinkedIn connected as ${String(data['name'] ?? data['email'] ?? 'member')}.`,
        data: { sub: data['sub'], name: data['name'], email: data['email'] },
      };
    }
    if (action === 'linkedin.create_post') {
      const text = String(params['text'] ?? '').trim().slice(0, 3000);
      if (!text) return { ok: false, summary: 'Post text is empty.', error: 'Provide post text.' };
      const profileRes = await fetch('https://api.linkedin.com/v2/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal,
      });
      if (!profileRes.ok) {
        return { ok: false, summary: 'Could not resolve LinkedIn author ID.', error: `HTTP ${profileRes.status}` };
      }
      const profile = (await profileRes.json()) as { sub?: string };
      if (!profile.sub) return { ok: false, summary: 'Missing LinkedIn member ID.', error: 'Re-pair LinkedIn.' };
      const postRes = await fetch('https://api.linkedin.com/v2/ugcPosts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0',
        },
        body: JSON.stringify({
          author: `urn:li:person:${profile.sub}`,
          lifecycleState: 'PUBLISHED',
          specificContent: {
            'com.linkedin.ugc.ShareContent': {
              shareCommentary: { text },
              shareMediaCategory: 'NONE',
            },
          },
          visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' },
        }),
        signal,
      });
      const raw = await postRes.text();
      if (!postRes.ok) {
        return { ok: false, summary: 'LinkedIn post rejected.', error: raw.slice(0, 240) };
      }
      return { ok: true, summary: 'Published post to LinkedIn.', data: { raw: raw.slice(0, 300) } };
    }
  }

  if (provider === 'meta') {
    if (action === 'meta.get_profile') {
      const r = await fetch(
        `https://graph.facebook.com/v21.0/me?fields=id,name&access_token=${encodeURIComponent(accessToken)}`,
        { signal }
      );
      const data = (await r.json()) as { id?: string; name?: string; error?: { message?: string } };
      if (!r.ok) return { ok: false, summary: 'Meta lookup failed.', error: data.error?.message || `HTTP ${r.status}` };
      return { ok: true, summary: `Meta account connected as ${data.name ?? data.id}.`, data };
    }
    if (action === 'meta.list_instagram_accounts') {
      const r = await fetch(
        `https://graph.facebook.com/v21.0/me/accounts?fields=name,instagram_business_account{id,username,followers_count}&access_token=${encodeURIComponent(accessToken)}`,
        { signal }
      );
      const data = (await r.json()) as {
        data?: Array<{
          name?: string;
          instagram_business_account?: { id?: string; username?: string; followers_count?: number };
        }>;
        error?: { message?: string };
      };
      if (!r.ok) {
        return { ok: false, summary: 'Instagram lookup failed.', error: data.error?.message || `HTTP ${r.status}` };
      }
      const accounts = (data.data ?? [])
        .filter((p) => p.instagram_business_account)
        .map((p) => ({
          pageName: p.name,
          igId: p.instagram_business_account?.id,
          username: p.instagram_business_account?.username,
          followers: p.instagram_business_account?.followers_count,
        }));
      return {
        ok: true,
        summary: `Found ${accounts.length} Instagram Business account(s) linked to your Meta Pages.`,
        data: accounts,
      };
    }
  }

  if (provider === 'slack') {
    if (action === 'slack.list_channels') {
      const r = await fetch('https://slack.com/api/conversations.list?types=public_channel&limit=15', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal,
      });
      const data = (await r.json()) as {
        ok?: boolean;
        channels?: Array<{ id?: string; name?: string; num_members?: number }>;
        error?: string;
      };
      if (!data.ok) return { ok: false, summary: 'Slack channels failed.', error: data.error || `HTTP ${r.status}` };
      const channels = (data.channels ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        members: c.num_members,
      }));
      return { ok: true, summary: `Loaded ${channels.length} public Slack channels.`, data: channels };
    }
    if (action === 'slack.post_message') {
      const channel = String(params['channel'] ?? '').trim();
      const text = String(params['text'] ?? '').trim().slice(0, 3000);
      if (!channel || !text) return { ok: false, summary: 'Channel and text required.', error: 'Specify channel ID and text.' };
      const r = await fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ channel, text }),
        signal,
      });
      const data = (await r.json()) as { ok?: boolean; ts?: string; error?: string };
      if (!data.ok) return { ok: false, summary: 'Slack post failed.', error: data.error || `HTTP ${r.status}` };
      return { ok: true, summary: `Posted message to Slack channel ${channel}.`, data: { ts: data.ts } };
    }
  }

  if (provider === 'discord') {
    if (action === 'discord.get_user') {
      const r = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal,
      });
      const data = (await r.json()) as { id?: string; username?: string; global_name?: string };
      if (!r.ok) return { ok: false, summary: 'Discord lookup failed.', error: `HTTP ${r.status}` };
      return {
        ok: true,
        summary: `Discord connected as @${data.username ?? data.id}.`,
        data: { id: data.id, username: data.username, name: data.global_name },
      };
    }
    if (action === 'discord.list_guilds') {
      const r = await fetch('https://discord.com/api/v10/users/@me/guilds', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal,
      });
      const data = (await r.json()) as Array<{ id?: string; name?: string; owner?: boolean }>;
      if (!r.ok) return { ok: false, summary: 'Discord server lookup failed.', error: `HTTP ${r.status}` };
      const guilds = data.slice(0, 15).map((g) => ({ id: g.id, name: g.name, owner: Boolean(g.owner) }));
      return { ok: true, summary: `Loaded ${guilds.length} Discord server(s).`, data: guilds };
    }
  }

  if (provider === 'notion') {
    if (action === 'notion.search_pages') {
      const query = String(params['query'] ?? '').trim().slice(0, 120);
      const r = await fetch('https://api.notion.com/v1/search', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query, page_size: 8 }),
        signal,
      });
      const data = (await r.json()) as {
        results?: Array<{ id?: string; object?: string; url?: string }>;
        message?: string;
      };
      if (!r.ok) return { ok: false, summary: 'Notion search failed.', error: data.message || `HTTP ${r.status}` };
      const items = (data.results ?? []).map((item) => ({ id: item.id, type: item.object, url: item.url }));
      return { ok: true, summary: `Found ${items.length} Notion item(s).`, data: items };
    }
  }

  return { ok: false, summary: 'Unsupported action.', error: `Action "${action}" is not allowlisted for ${provider}.` };
}
