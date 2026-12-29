import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FEATURED_KEYLESS_ENDPOINTS,
  filterPublicApis,
  parsePublicApisReadme,
} from './publicApisParser';

const SAMPLE_README = `
## Index
### Animals
API | Description | Auth | HTTPS | CORS
|---|---|---|---|---|
| [Cat Facts](https://alexwohlbruck.github.io/cat-facts/) | Daily cat facts | No | Yes | No |
| [Evil Link](javascript:alert(1)) | Should be skipped | No | No | No |

### Finance
| API | Description | Auth | HTTPS | CORS |
| :--- | :--- | :--- | :--- | :--- |
| [Frankfurter](https://www.frankfurter.app/) | Exchange rates | No | Yes | Yes |
| [Alpha Vantage](https://www.alphavantage.co/) | Realtime stock data | \`apiKey\` | Yes | Unknown |
| [PayPal](https://developer.paypal.com/) | Payments platform | \`OAuth\` | Yes | Unknown |
`;

describe('publicApisParser', () => {
  it('parses categories, normalizes auth/https/cors, and drops unsafe URLs', () => {
    const { categories, entries } = parsePublicApisReadme(SAMPLE_README);
    assert.deepEqual(categories, ['Animals', 'Finance']);
    assert.equal(entries.length, 4);

    assert.equal(entries[0].name, 'Cat Facts');
    assert.equal(entries[0].auth, 'No');
    assert.equal(entries[0].https, true);
    assert.equal(entries[0].cors, 'no');

    assert.equal(entries[1].name, 'Frankfurter');
    assert.equal(entries[1].cors, 'yes');

    assert.equal(entries[2].auth, 'apiKey');
    assert.equal(entries[3].auth, 'OAuth');
    assert.ok(entries.every((e) => e.url.startsWith('https://')));
  });

  it('filters entries by query, category, auth, HTTPS, and CORS', () => {
    const { entries } = parsePublicApisReadme(SAMPLE_README);
    assert.equal(filterPublicApis(entries, { authFilter: 'No' }).length, 2);
    assert.equal(filterPublicApis(entries, { authFilter: 'No', corsOnly: true }).length, 1);
    assert.equal(filterPublicApis(entries, { category: 'Finance', query: 'stock' }).length, 1);
  });

  it('provides diverse keyless live HTTPS endpoints spanning many categories', () => {
    assert.ok(FEATURED_KEYLESS_ENDPOINTS.length >= 15);
    const categories = new Set(FEATURED_KEYLESS_ENDPOINTS.map((e) => e.category));
    assert.ok(categories.size >= 15);
    for (const ep of FEATURED_KEYLESS_ENDPOINTS) {
      assert.match(ep.url, /^https:\/\//);
    }
  });
});
