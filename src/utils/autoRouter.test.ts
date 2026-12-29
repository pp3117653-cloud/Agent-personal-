import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_AGENT_SKILLS } from '../data/extensionsCatalog';
import { buildAutoMatchedSkillsPrompt, planAutoRoute } from './autoRouter';

describe('autoRouter (zero-config tool, skill & API picker)', () => {
  it('auto-selects weather API, web search, and concise summary from plain English', () => {
    const plan = planAutoRoute('What is the weather in Tokyo and convert 100 USD to EUR today?', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.equal(plan.hasMatches, true);
    assert.equal(plan.shouldEnableWebSearch, true);
    assert.ok(plan.apiCalls.some((c) => c.kind === 'connector' && c.id === 'weather_forecast' && c.input === 'Tokyo'));
    assert.ok(plan.apiCalls.some((c) => c.kind === 'proxy_get' && c.url.includes('api.frankfurter.app/latest?from=USD&to=EUR')));
    assert.match(plan.summary, /Weather \(Tokyo\)/);
  });

  it('auto-selects Frankfurter FX rates and CoinGecko crypto APIs safely', () => {
    const fxPlan = planAutoRoute('Convert 250 USD to INR right now', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.ok(
      fxPlan.apiCalls.some(
        (c) =>
          c.kind === 'proxy_get' &&
          c.url.includes('api.frankfurter.app/latest?from=USD&to=INR')
      )
    );

    const cryptoPlan = planAutoRoute('What is the bitcoin and solana price?', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.ok(
      cryptoPlan.apiCalls.some(
        (c) =>
          c.kind === 'proxy_get' &&
          c.url.includes('coingecko.com') &&
          c.url.includes('bitcoin') &&
          c.url.includes('solana')
      )
    );
  });

  it('auto-selects relevant skills even when they are toggled off in Extensions', () => {
    const plan = planAutoRoute('Write a detailed 5-year business plan for a coffee shop', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.ok(plan.matchedSkills.some((s) => s.slug === 'storm-deep-research'));

    const extraPrompt = buildAutoMatchedSkillsPrompt(plan, new Set());
    assert.match(extraPrompt, /AUTO-SELECTED SKILLS FOR THIS TASK/);
    assert.match(extraPrompt, /STORM Deep Research/);
  });

  it('auto-selects GitHub search, Dictionary, and Country Facts connectors', () => {
    const gh = planAutoRoute('Find GitHub repos for mcp postgres', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.ok(gh.apiCalls.some((c) => c.kind === 'connector' && c.id === 'github_search'));

    const dict = planAutoRoute('Define heuristic', { skills: DEFAULT_AGENT_SKILLS });
    assert.ok(
      dict.apiCalls.some(
        (c) => c.kind === 'connector' && c.id === 'dictionary_lookup' && c.input === 'heuristic'
      )
    );

    const country = planAutoRoute('What is the capital of Japan?', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.ok(
      country.apiCalls.some(
        (c) => c.kind === 'connector' && c.id === 'rest_countries' && c.input === 'Japan'
      )
    );
  });

  it('flags Google Workspace honestly when disconnected and skips private URLs', () => {
    const mailPlan = planAutoRoute('Check my Gmail inbox for invoices', {
      skills: DEFAULT_AGENT_SKILLS,
      googleConnected: false,
    });
    assert.ok(mailPlan.pairedApps.some((a) => a.id === 'google-workspace' && !a.connected));
    const note = buildAutoMatchedSkillsPrompt(mailPlan, new Set());
    assert.match(note, /not currently signed in\/paired/);

    const ssrfPlan = planAutoRoute('Inspect http://127.0.0.1:3000/api/auth/status', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.equal(ssrfPlan.apiCalls.length, 0);
  });

  it('suggests Agent Swarm or Code Sandbox only when genuinely requested', () => {
    const swarmPlan = planAutoRoute('Split this market research into 20 agents', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.equal(swarmPlan.suggestedStudio, 'swarm');

    const sandboxPlan = planAutoRoute('Run this Python code in the sandbox', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.equal(sandboxPlan.suggestedStudio, 'sandbox');
  });

  it('caps automatic live API calls at 2 per prompt', () => {
    const busy = planAutoRoute(
      'Check weather in London, convert 100 USD to EUR, bitcoin price, and recent earthquakes',
      { skills: DEFAULT_AGENT_SKILLS }
    );
    assert.ok(busy.apiCalls.length <= 2);
  });

  it('automatically sizes the right agent count (1-100) for every task complexity', () => {
    const simple = planAutoRoute('Define heuristic', { skills: DEFAULT_AGENT_SKILLS });
    assert.equal(simple.recommendedAgentCount, 1);

    const moderate = planAutoRoute('Compare PostgreSQL and MongoDB for a chat app', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.equal(moderate.recommendedAgentCount, 3);

    const complex = planAutoRoute('Write a detailed 5-year business plan for a coffee shop', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.equal(complex.recommendedAgentCount, 5);

    const enterprise = planAutoRoute(
      'Build a comprehensive end-to-end enterprise startup launch plan and architecture roadmap with marketing, pricing, security, and hiring',
      { skills: DEFAULT_AGENT_SKILLS }
    );
    assert.equal(enterprise.recommendedAgentCount, 8);

    const explicit = planAutoRoute('Research solar batteries using 25 agents', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.equal(explicit.recommendedAgentCount, 25);

    const clampedHigh = planAutoRoute('Run this with 250 agents', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.equal(clampedHigh.recommendedAgentCount, 100);
  });

  it('auto-routes Agent Browser URLs and Sculta 3D CAD tasks right from chat', () => {
    const browse = planAutoRoute('Read https://news.ycombinator.com and summarize the top stories', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.equal(browse.browserUrl, 'https://news.ycombinator.com');
    assert.equal(browse.suggestedStudio, 'browser');
    assert.match(browse.summary, /Agent Browser/);

    const hostBrowse = planAutoRoute('Browse example.com for me', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.equal(hostBrowse.browserUrl, 'https://example.com');

    const localBlocked = planAutoRoute('Open http://127.0.0.1:8080/admin', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.equal(localBlocked.browserUrl, null);

    const sculta = planAutoRoute('Design a 3D beveled flange with center bore for STL export', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    assert.equal(sculta.shouldRunSculta, true);
    assert.equal(sculta.suggestedStudio, 'sculta');
    assert.match(sculta.summary, /Sculta 3D/);
  });
});
