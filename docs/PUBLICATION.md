# Publication checklist (draft, not submitted)

## Decisions
Extension-based rather than Firefox Sync to avoid collecting account encryption keys or unrelated synced data. Separate device credentials, ephemeral metadata and local approval for writes. Personal/self-hosted mode only.

## Gates
1. Test temporary add-on on real desktop and Android Firefox (including hundreds of tabs, suspended browser, permissions, updates, rejected writes and stale IDs). Run Mozilla web-ext lint and test signed extension. Confirm manifest disclosures and consent match behavior.
2. Adopt a production MCP SDK and test with OpenAI and OpenCode. Add per-user OAuth 2.1 using a vetted provider with PKCE and MCP resource/audience binding. Pair browser devices using short-lived one-time codes, hashed revocable device tokens, and per-account authorization. Add user-managed disconnect/delete, rate limits, secure audit controls, explicit session expiry and cross-tenant tests.
3. Verify the implemented Redis REST job store with live integration tests before Vercel deployment. Add tenant-scoped authorization for a public multi-user service. Review costs and retention. Alternatively use a private persistent server. Configure TLS, domain verification, OAuth discovery and health checks. Perform privacy/security review, including URL/title prompt injection and sensitive URL handling.
4. Sign and publish browser extension through Mozilla Add-ons. Prepare separate test devices and synthetic reviewer data.
5. Verify developer identity, obtain submission access, prepare public website, support, terms and final privacy policy, and review applicable law and store terms. Use a distinct brand name and icon rather than implying Mozilla affiliation.
6. In the OpenAI submission portal, supply a stable public HTTPS MCP endpoint, complete the domain challenge, auth, tool metadata, listing, starter prompts, reviewer account and test cases. Submit for review and publish only after approval.

References:
- https://developers.openai.com/plugins/deploy/submission
- https://developers.openai.com/plugins/build/auth
- https://extensionworkshop.com/documentation/publish/
