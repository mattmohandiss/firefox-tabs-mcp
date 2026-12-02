# Test results — v0.1.0

Local prototype: Node 22.16.0 and npm test, nine tests passed. The repository imports the prototype code and tests; rerun npm test on the checkout to verify.

Coverage: mocked extension redaction and private/internal tab exclusion; stale close rejection; local write approval and disabled writes; HTTP credential and origin restrictions, tool discovery and annotations; device isolation, delivery and acknowledgement; simulated Android list response; expiration and data removal; 500 simulated tabs paginated in five pages, with 50 case-insensitive search matches and URL query redaction.

Not tested: real Firefox desktop or Android, signed add-on, OpenCode or ChatGPT client, MCP conformance, production OAuth, public hosting, browser extension store review or OpenAI plugin review.

Bulk-close tests: unique explicit selection, local preview, active/pinned protection, stale tab checks, and exact partial-outcome reporting.
