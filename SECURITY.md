# Security

## Reporting a problem

Email **business@faslocalize.com** with "Security: n8n-nodes-faslocalize" in the subject. Please include the
version, what you did and what happened. Do not include a real API key; if a key may have leaked, revoke it at
https://faslocalize.com/console/keys first.

We reply by email and keep you informed until the problem is fixed. Please give us a reasonable time
to fix a problem before you publish it.

Supported versions: the latest published version.

## How the node protects your key and your data

- **One destination.** The node only talks to `https://api.faslocalize.com`. The address is fixed in the code; it
  is not a node or credential field, so a workflow cannot send your key to another host. Redirects are not followed.
- **Key storage.** The key is an n8n credential (a password field), encrypted by n8n with your instance's encryption
  key. The node checks the key's format before each call, and never puts the key in an error message, an output
  item or a URL.
- **No telemetry.** The node sends nothing anywhere except the API calls you run. It has no runtime dependencies,
  reads no environment variables and no files.
- **Input checks.** Language codes, job IDs, periods, idempotency keys and JSON lists are checked, and the API
  limits (segments and characters per request) are enforced before anything is sent. Job IDs must match the
  documented pattern, so they cannot change the request path.
- **Output allow-list.** Answers are rebuilt from the documented customer fields only. Anything else the API might
  return is dropped before it reaches your workflow, an AI agent or the execution log.
- **Size cap.** On n8n versions that support a response size limit (n8n 3.x), answers larger than 25 MB are refused.
- **Retries.** POST requests carry an idempotency key, so n8n's Retry On Fail does not charge twice.
- **Supply chain.** Releases are published from GitHub Actions with npm provenance (Trusted Publishing, no stored
  npm token). You can check a release with
  `npm audit signatures` or at `https://registry.npmjs.org/-/npm/v1/attestations/n8n-nodes-faslocalize@<version>`.

## Your responsibilities

- Anyone who can edit or run workflows that use the credential can spend your plan's allowance. Use a separate key
  for n8n, and revoke it when you no longer need it.
- Text you send is processed as described in the [privacy policy](https://faslocalize.com/privacy#api).
