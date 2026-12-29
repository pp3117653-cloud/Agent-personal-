import { isSafeHttpUrl } from './urlGuard';

export interface PublicApiEntry {
  id: string;
  name: string;
  url: string;
  description: string;
  category: string;
  auth: 'No' | 'apiKey' | 'OAuth' | 'X-Mashape-Key' | 'User-Agent' | 'Other';
  authRaw: string;
  https: boolean;
  cors: 'yes' | 'no' | 'unknown';
}

export interface KeylessLiveEndpoint {
  id: string;
  category: string;
  name: string;
  url: string;
  description: string;
}

export const PUBLIC_APIS_SOURCE_URL =
  'https://raw.githubusercontent.com/public-apis/public-apis/master/README.md';

export const PUBLIC_APIS_REPO_URL = 'https://github.com/public-apis/public-apis';
export const APIS_GURU_URL = 'https://apis.guru/';

export const FEATURED_KEYLESS_ENDPOINTS: KeylessLiveEndpoint[] = [
  {
    id: 'duckduckgo',
    category: 'Web Search',
    name: 'DuckDuckGo Instant Answer',
    url: 'https://api.duckduckgo.com/?q=artificial+intelligence&format=json&no_html=1',
    description: 'Live web knowledge abstract and related topic links.',
  },
  {
    id: 'wikipedia',
    category: 'Encyclopedia',
    name: 'Wikipedia REST Summary',
    url: 'https://en.wikipedia.org/api/rest_v1/page/summary/WebAssembly',
    description: 'Structured summary, thumbnail, and extract for any topic.',
  },
  {
    id: 'spaceflight',
    category: 'Space & Science',
    name: 'Spaceflight News API',
    url: 'https://api.spaceflightnewsapi.net/v4/articles/?limit=5',
    description: 'Latest space exploration and astronomy news articles.',
  },
  {
    id: 'usgs-quakes',
    category: 'Environment',
    name: 'USGS Earthquakes Live',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson',
    description: 'Real-time M4.5+ global earthquakes from the past 24 hours.',
  },
  {
    id: 'open-meteo',
    category: 'Weather',
    name: 'Open-Meteo Forecast',
    url: 'https://api.open-meteo.com/v1/forecast?latitude=6.9271&longitude=79.8612&current=temperature_2m,wind_speed_10m',
    description: 'Global live weather forecast without API keys.',
  },
  {
    id: 'frankfurter',
    category: 'Finance & FX',
    name: 'Frankfurter Exchange Rates',
    url: 'https://api.frankfurter.app/latest?from=USD&to=EUR,GBP,INR,JPY',
    description: 'Official ECB daily currency conversion rates.',
  },
  {
    id: 'coingecko',
    category: 'Crypto',
    name: 'CoinGecko Simple Price',
    url: 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd',
    description: 'Live cryptocurrency spot prices in USD.',
  },
  {
    id: 'hackernews',
    category: 'Tech News',
    name: 'Hacker News Top Stories',
    url: 'https://hacker-news.firebaseio.com/v0/topstories.json',
    description: 'Real-time ranked tech story IDs from Hacker News.',
  },
  {
    id: 'openlibrary',
    category: 'Books',
    name: 'Open Library Search',
    url: 'https://openlibrary.org/search.json?q=python+programming&limit=5',
    description: 'Books, authors, ISBNs, and publication years.',
  },
  {
    id: 'dictionary',
    category: 'Language',
    name: 'Free Dictionary API',
    url: 'https://api.dictionaryapi.dev/api/v2/entries/en/algorithm',
    description: 'Definitions, phonetics, synonyms, and audio URLs.',
  },
  {
    id: 'countries',
    category: 'Geography',
    name: 'REST Countries',
    url: 'https://restcountries.com/v3.1/name/japan?fields=name,capital,population,region,currencies',
    description: 'Country capitals, regions, populations, and currencies.',
  },
  {
    id: 'met-museum',
    category: 'Art & Culture',
    name: 'Met Museum Open Access',
    url: 'https://collectionapi.metmuseum.org/public/collection/v1/objects/436535',
    description: 'Museum artwork metadata and public-domain images.',
  },
  {
    id: 'itunes',
    category: 'Music & Media',
    name: 'iTunes Search API',
    url: 'https://itunes.apple.com/search?term=mozart&entity=song&limit=5',
    description: 'Songs, albums, artists, and preview URLs.',
  },
  {
    id: 'tvmaze',
    category: 'TV & Film',
    name: 'TVMaze Show Search',
    url: 'https://api.tvmaze.com/search/shows?q=cosmos',
    description: 'Television show metadata, schedules, and ratings.',
  },
  {
    id: 'npm',
    category: 'Programming',
    name: 'npm Registry Package',
    url: 'https://registry.npmjs.org/quickjs-emscripten/latest',
    description: 'Live npm package versions, licenses, and dependencies.',
  },
  {
    id: 'themealdb',
    category: 'Food & Recipes',
    name: 'TheMealDB Recipes',
    url: 'https://www.themealdb.com/api/json/v1/1/search.php?s=curry',
    description: 'Meal ingredients, instructions, and category tags.',
  },
  {
    id: 'trivia',
    category: 'Education & Games',
    name: 'Open Trivia DB',
    url: 'https://opentdb.com/api.php?amount=3&type=multiple',
    description: 'Quiz questions across science, history, and geography.',
  },
  {
    id: 'crossref',
    category: 'Academic Papers',
    name: 'Crossref Works Search',
    url: 'https://api.crossref.org/works?query=transformer+attention&rows=3',
    description: 'DOIs, citations, authors, and research journal metadata.',
  },
];

function normalizeAuth(raw: string): PublicApiEntry['auth'] {
  const clean = raw.replace(/[`*]/g, '').trim();
  if (!clean || /^no$/i.test(clean)) return 'No';
  if (/oauth/i.test(clean)) return 'OAuth';
  if (/apikey/i.test(clean)) return 'apiKey';
  if (/mashape/i.test(clean)) return 'X-Mashape-Key';
  if (/user-agent/i.test(clean)) return 'User-Agent';
  return 'Other';
}

function normalizeCors(raw: string): PublicApiEntry['cors'] {
  const clean = raw.replace(/[`*]/g, '').trim().toLowerCase();
  if (clean === 'yes') return 'yes';
  if (clean === 'no') return 'no';
  return 'unknown';
}

export function parsePublicApisReadme(markdown: string): {
  categories: string[];
  entries: PublicApiEntry[];
} {
  const lines = markdown.split(/\r?\n/);
  const categories: string[] = [];
  const entries: PublicApiEntry[] = [];
  let currentCategory = '';

  const skipHeadings = new Set([
    'index',
    'contributing',
    'license',
    'sponsors',
    'public apis',
  ]);

  for (const line of lines) {
    const headingMatch = line.match(/^###\s+(.+)$/);
    if (headingMatch) {
      const cat = headingMatch[1].trim();
      if (!skipHeadings.has(cat.toLowerCase())) {
        currentCategory = cat;
        if (!categories.includes(cat)) categories.push(cat);
      } else {
        currentCategory = '';
      }
      continue;
    }

    if (!currentCategory || !line.startsWith('|')) continue;
    // Skip table header and separator rows
    if (/^\|\s*API\s*\|/i.test(line) || /^\|\s*:?-+:?\s*\|/.test(line)) continue;

    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells.length < 5) continue;

    const [apiCell, descCell, authCell, httpsCell, corsCell] = cells;
    const linkMatch = apiCell.match(/^\[([^\]]+)\]\(([^)]+)\)/);
    if (!linkMatch) continue;

    const name = linkMatch[1].trim();
    const url = linkMatch[2].trim();
    if (!isSafeHttpUrl(url)) continue;

    const authRaw = authCell.replace(/[`*]/g, '').trim() || 'No';
    const id = `${currentCategory}-${name}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 72) + `-${entries.length}`;

    entries.push({
      id,
      name,
      url,
      description: descCell.trim(),
      category: currentCategory,
      auth: normalizeAuth(authRaw),
      authRaw,
      https: /^yes$/i.test(httpsCell.replace(/[`*]/g, '').trim()),
      cors: normalizeCors(corsCell),
    });
  }

  return { categories, entries };
}

export interface PublicApiFilterOptions {
  query?: string;
  category?: string;
  authFilter?: 'All' | 'No' | 'apiKey' | 'OAuth';
  httpsOnly?: boolean;
  corsOnly?: boolean;
}

export function filterPublicApis(
  entries: PublicApiEntry[],
  opts: PublicApiFilterOptions
): PublicApiEntry[] {
  const q = (opts.query ?? '').trim().toLowerCase();
  const cat = opts.category && opts.category !== 'All' ? opts.category : null;
  const auth = opts.authFilter && opts.authFilter !== 'All' ? opts.authFilter : null;

  return entries.filter((item) => {
    if (cat && item.category !== cat) return false;
    if (auth && item.auth !== auth) return false;
    if (opts.httpsOnly && !item.https) return false;
    if (opts.corsOnly && item.cors !== 'yes') return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.url.toLowerCase().includes(q)
    );
  });
}
