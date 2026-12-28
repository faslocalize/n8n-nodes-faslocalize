# n8n-nodes-faslocalize

This is an n8n community node for the **FAS Vietnamese API** by [FAS Localize](https://faslocalize.com). Use it in
your n8n workflows to:

- translate text into Vietnamese, from 50+ source languages;
- audit translations against FAS's cited Vietnamese standards rules, and score them with a confidence and a review
  lane;
- run larger translation jobs, and keep a translation memory;
- check how much of your plan you have used.

The node works in normal workflows and as a tool for an n8n AI agent.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation
platform.

- [Installation](#installation)
- [Credentials](#credentials)
- [Operations](#operations)
- [Usage](#usage)
- [What is sent to FAS (data flow)](#what-is-sent-to-fas-data-flow)
- [Plans and limits](#plans-and-limits)
- [Compatibility](#compatibility)
- [Development](#development)
- [Support](#support)

## Installation

Follow the n8n guide for [installing community nodes](https://docs.n8n.io/integrations/community-nodes/installation/)
and install the package `n8n-nodes-faslocalize`.

- **Self-hosted n8n 1.x and 2.x:** Settings > Community Nodes > Install, then enter `n8n-nodes-faslocalize`.
- **Self-hosted n8n 3.x:** n8n 3 installs only verified community nodes by default. Until this node is verified,
  an instance owner can allow it in one of two ways:
  - set `N8N_UNVERIFIED_PACKAGES_ENABLED=true`, or
  - manage packages through the environment: `N8N_COMMUNITY_PACKAGES_MANAGED_BY_ENV=true` and
    `N8N_COMMUNITY_PACKAGES='[{"name":"n8n-nodes-faslocalize","version":"0.1.0","checksum":"<sha512 integrity from npm>"}]'`.
    Get the checksum with `npm view n8n-nodes-faslocalize@0.1.0 dist.integrity`.
- **n8n Cloud:** available once n8n has verified the node.

## Credentials

1. Get an API key at https://faslocalize.com/signup. The Free key works for Quality > Audit and
   Account > Get Usage. Translation and jobs need prepaid words or a monthly plan; scoring and the translation memory
   need a monthly plan.
2. In n8n, open **Credentials > Add credential**, choose **FAS Localize API** and paste the key. Keys look like
   `vl_live_` (or `vl_test_`) followed by 32 letters and digits.
3. Save. n8n tests the key with `GET https://api.faslocalize.com/v1/usage`, which only reads your usage.

Use a separate key for n8n so you can revoke it on its own. Anyone who can run workflows with this credential can
spend your plan's allowance.

## Operations

| Resource | Operation | API call | What it does |
|---|---|---|---|
| Translation | Translate | `POST /v1/translate` | Translates up to 20 segments (6,000 characters) and waits for the result. Every translation is checked before it comes back, so allow a minute or more for a few thousand characters. |
| Job | Create | `POST /v1/jobs` | Starts a translation job for up to 2,000 segments and returns a job ID. |
| Job | Get | `GET /v1/jobs/{id}` | Returns the job's status and, when it has finished, the translations. |
| Job | Cancel | `DELETE /v1/jobs/{id}` | Stops a job. Finished parts are kept and the rest is refunded. |
| Quality | Audit | `POST /v1/audit` | Checks up to 500 source and translation pairs against the Vietnamese rules. Free plan included. |
| Quality | Score | `POST /v1/score` | Returns a confidence and a review lane (AUTO, QUICK or MUST) for up to 100 pairs. |
| Translation Memory | Search | `POST /v1/tm/query` | Finds exact and fuzzy matches for one text or up to 100 texts. |
| Translation Memory | Create or Update | `POST /v1/tm/upsert` | Saves up to 500 source and translation pairs. |
| Translation Memory | Import TMX | `POST /v1/tm/import` | Imports a TMX file; a large file becomes a job. |
| Translation Memory | Get Leverage for Text | `POST /v1/tm/leverage` | Counts how much of some text your memory already covers. |
| Translation Memory | Get Leverage for Job | `GET /v1/tm/leverage` | The same for an existing job. |
| Account | Get Usage | `GET /v1/usage` | Your plan, the characters used this month and what is left. |

The source and target language lists come from `GET /v1/languages` and `GET /v1/targets`. Vietnamese (`vi`) is the
main target. Targets marked **beta** are part of the Multilingual API beta.

### Input

Most operations take either one text from the current item (**Input: Text** or **Source and Translation**) or a
**JSON List** of many segments, for example:

```json
[
  { "id": "save", "source": "Save changes", "context": { "component": "button" } },
  { "id": "saved", "source": "Your changes have been saved." }
]
```

Segment `context` may contain `key`, `component`, `notes`, `maxLength`, `path`, `group`, `pluralCategory`, `prev`
and `next`. For Audit and Score each entry also needs a `target`.

Optional settings (glossary, content profiles, form of address, register, region, style guide, translation memory
use) are under **Additional Fields**. A glossary is a JSON array such as
`[{"source": "Dashboard", "target": "Bảng điều khiển"}]`; add `"dnt": true` for a term that must stay as it is.

### Output

**Simplify** is on by default:

- Translate and Job > Get return one item per segment with `translation`, `confidence`, `reviewLane`,
  `needsReview`, `auditVerdict` and `issueCount`.
- Audit returns one item per segment with its `verdict`, `score` and `issues` (rule, severity, message, suggestion).
- Score returns one item per pair with `confidence`, `reviewLane` and `reasons`.
- Search returns one item per text with the best match and all matches.

Turn **Simplify** off to get the full answer of the API (only the documented fields).

### Retries

Every POST carries an `Idempotency-Key`. Without a key of your own, the node derives one from the execution, the
node and the request, so when n8n's **Retry On Fail** sends the same request again, the API returns the stored
answer instead of charging twice. You can set your own key, or turn **Safe Retries** off, under Additional Fields.

If a request is refused, the error shows the API's message, the request ID and what to do next (for example the
wait time after a rate limit). Rate limits and temporary errors are safe to retry with Retry On Fail.

## Usage

Example workflows are in [`examples/`](examples/). Import one with **Workflow > Import from File**, then pick your
credential in each FAS Localize node:

- `translate-then-audit.json`: translate a sentence, then audit the translation.
- `audit-only-free-plan.json`: audit existing Vietnamese strings with a Free key.

Long jobs: create the job with **Job > Create**, wait with n8n's **Wait** node, then read it with **Job > Get**
until `status` is `succeeded`, `failed` or `cancelled`.

As an AI agent tool: connect the node to an AI Agent's **Tool** input and let the agent fill the text fields, or
set them with `$fromAI()`.

Before this node is installed (for example on n8n Cloud), you can call the same API with n8n's HTTP Request node:
method `POST`, URL `https://api.faslocalize.com/v1/audit`, header `Authorization: Bearer <key>`, JSON body
`{"sourceLang": "en", "targetLang": "vi", "segments": [{"id": "1", "source": "Hello", "target": "Xin chào"}]}`.

## What is sent to FAS (data flow)

The node talks to one address only: `https://api.faslocalize.com`. It is fixed in the code and cannot be changed by
a workflow. Redirects are not followed. The node sends no analytics or telemetry.

Each request carries these headers:

- `Authorization: Bearer <your API key>`
- `User-Agent: faslocalize-n8n/0.1.0`
- `Content-Type` and `Accept: application/json`
- `Idempotency-Key` on POST requests (unless you turn Safe Retries off)

The body contains only what the operation needs:

| Operation | Sent |
|---|---|
| Translate, Job > Create | source and target language, your segments (id, text, optional context), and the Additional Fields you set (document ID, glossary, profiles, style, style guide, translation memory options) |
| Audit, Score | source and target language, your source and translation pairs, and the Additional Fields you set |
| Translation Memory | language codes, the texts or pairs, the TMX content, or a job ID |
| Job > Get, Job > Cancel | the job ID |
| Get Usage | the month, if you set one |

Nothing else from your workflow or your n8n instance is sent.

How long FAS keeps it (from the [privacy policy](https://faslocalize.com/privacy#api)):

- Translate, Audit and Score: not stored after the answer, unless an idempotency key is sent. With Safe Retries on,
  the answer is kept for 24 hours so that a retry gets the same result.
- Jobs and their results: deleted 7 days after the job last changes.
- Translation memory: kept until you delete it.
- Translation and scoring send your text to AI model providers, which keep it for a limited time under their own
  terms. The privacy policy names them. FAS does not train models on your text.

Privacy: https://faslocalize.com/privacy#api. Terms: https://faslocalize.com/terms#api.

## Plans and limits

Plans and prices: https://faslocalize.com/pricing. The Free plan has 5,000 words a month and covers the
rule audit (no AI model calls). Translation and jobs need prepaid words ($10 for 10,000 words, no monthly plan) or a
monthly plan (from $49 for 75,000 words); scoring and the translation memory need a monthly plan. The API
meters characters; a word is about 6 characters.

Limits per request, checked by the node before sending: Translate 20 segments and 6,000 characters; Job 2,000
segments; Audit 500 segments; Score 100 items; Translation Memory Search 100 texts; Create or Update 500 entries.

## Compatibility

- Declarative node, no runtime dependencies, n8n Cloud rules (strict mode) on.
- Unit-tested with n8n's own execution engine (`n8n-core` 3.4) and Node.js 24.
- Needs a self-hosted n8n or, after verification, n8n Cloud.

## Development

```bash
npm ci --ignore-scripts
npm run lint        # n8n's linter
npm run build
npm test            # runs the node through n8n's engine against a local mock of the API
npm run scan        # n8n community package scanner
npm run leak-scan   # repository leak scan
FAS_LIVE=1 npm run test:live   # live smoke test against the API; needs QA keys, makes one small paid call
```

Releases are published from GitHub Actions with npm provenance; see `docs/publish.yml.example`.

## Support

- Email: business@faslocalize.com
- Issues: https://github.com/faslocalize/n8n-nodes-faslocalize/issues
- API documentation: https://faslocalize.com/docs

## Version history

See [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE)
