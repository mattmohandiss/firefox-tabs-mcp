# Firefox Tabs MCP

A privacy-first, single-user prototype for finding and managing your existing Firefox tabs with an AI client, designed with Android in mind. Not affiliated with Mozilla or OpenAI.

## Features
- List devices and their last contact.
- List or search tabs by title and URL, with pagination (up to 100 results per request).
- Open tabs and close individual tabs or a batch of up to 100 selected tabs with local approval. Bulk close skips active, pinned or changed tabs.
- Return active/pinned state, window ID and last access time where Firefox supplies them.
- Exclude private and internal browser tabs; strip URL query strings and fragments by default.
- No page content, cookies, passwords, browsing history or Firefox Sync account keys are requested.

The current implementation is a self-hosted development prototype, not a published ChatGPT plugin. The actual Android browser and ChatGPT client have not been tested.

## Local setup

Requires Node.js 22+ and Firefox 140+ (Android target 142+).

```sh
npm test
npm run setup
npm start
```

Setup generates a private config.local.json with distinct random device and agent tokens. Never commit it, share it with a model or log its contents.

1. In desktop Firefox, navigate to about:debugging#/runtime/this-firefox, load a temporary add-on, and select extension/manifest.json.
2. Open the extension popup, enter http://127.0.0.1:8787 and the desktop device credential from your configuration. Enable and save. Optionally enable write requests.
3. Connect an MCP client to http://127.0.0.1:8787/mcp using the agent token in the Authorization: Bearer header. Keep the extension popup open during initial testing.
4. Call list_devices and list_tabs with device set to desktop. Use get_job if the result is pending. Writes must be approved in Firefox; check get_job for the result.

## Tools

| Tool | Purpose |
| --- | --- |
| list_devices | Configured device IDs and last contact |
| list_tabs | Live paginated list, optional title/URL search |
| open_tab | Request opening one HTTP(S) URL |
| close_tab | Request closing one tab using a short-lived snapshot token |
| close_tabs | Request closing up to 100 selected snapshot tokens with one local approval |
| get_job | Check a request's actual outcome |

To search hundreds of tabs, use the query parameter or paginate with next_offset. Search is literal case-insensitive substring matching; semantic matching can be performed by the AI client over the returned metadata. Bulk close previews exact targets on the device, skips active/pinned/changed tabs and returns the closed/skipped counts.

## Android and remote hosting

Follow Mozilla's [Android extension development guide](https://extensionworkshop.com/documentation/develop/developing-extensions-for-firefox-for-android/) for a temporary test installation using web-ext. Stable Firefox generally requires a signed add-on. Android may suspend background execution; testing with the popup open is recommended.

Run the server on a persistent private Node host, reachable by Android over trusted HTTPS. Use the separate android credential. The server uses an in-memory queue and does not terminate TLS; configure a private authenticated reverse proxy. The Dockerfile expects a config mounted at /config/config.local.json; configure host as 0.0.0.0 inside the container and keep the exposed port private. Do not log request/response bodies or authorization headers.

A Vercel serverless adapter and Redis job store are available for private testing. See [Vercel setup](docs/VERCEL.md). The live Redis and Android tests are still required; production OAuth is required before public deployment.

## Privacy and limitations

Only connect your own devices. One agent token can access all configured devices. Browser credentials are stored locally. Job data expires from memory after approximately six minutes; server restart clears state. Browser snapshot tokens expire after five minutes. Hosting and AI providers may independently retain data. Each write needs explicit local approval, is delivered at most once and checks tab navigation before closing. A transport failure can leave the outcome unknown: inspect Firefox before retrying.

Read [the privacy draft](docs/PRIVACY-DRAFT.md), [publication checklist](docs/PUBLICATION.md), and [test results](docs/TEST-RESULTS.md).

## Next milestones

- Real Android testing, including hundreds of tabs and suspended browser behavior.
- Duplicate detection and semantic search improvements.
- Live Redis verification, production MCP SDK, OAuth and secure per-user device pairing.
- Signed Firefox add-on, stable HTTPS deployment and ChatGPT plugin submission.
