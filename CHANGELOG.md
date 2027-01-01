# Changelog

All notable changes to this package are listed here. Versions follow [semantic versioning](https://semver.org/).

## 0.1.2 - 2027-01-01

- The source and target language lists now load when the node is used as a tool of an AI agent.

## 0.1.1 - 2026-12-28

- Translation > Translate follows the API release of December 2026: every request is checked like a job before it is
  answered, so an answer can take a minute or more, and one request takes up to 20 segments and 6,000 characters (30,000 before). Longer text goes to Job > Create.

## 0.1.0 - 2026-12-06

First release.

- Credential **FAS Localize API**: an API key sent as `Authorization: Bearer`, tested with `GET /v1/usage`.
- Node **FAS Localize**, usable as an AI agent tool:
  - Translation > Translate (up to 20 segments and 30,000 characters per request).
  - Job > Create, Get and Cancel (up to 2,000 segments per job).
  - Quality > Audit (up to 500 segments; available on the Free plan) and Score (up to 100 items).
  - Translation Memory > Search, Create or Update, Import TMX, Get Leverage for Text, Get Leverage for Job.
  - Account > Get Usage.
- Language lists loaded from `GET /v1/languages` and `GET /v1/targets`.
- Safe retries: an idempotency key on every POST, derived from the execution, the node and the request.
- Simplified output by default; the full output keeps the documented answer fields only.
- Input is checked against the API limits before anything is sent.
