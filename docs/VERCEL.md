# Private Vercel deployment (not production-ready)

Use a dedicated Upstash Redis database and a dedicated Vercel project. Select a plan yourself; check limits and avoid connecting an existing database containing unrelated data.

1. Import this repository into Vercel using the Other framework preset (Node.js 22). The api/bridge.mjs entrypoint and vercel.json rewrites are included.
2. Connect an Upstash Redis database via the Vercel Marketplace or the Upstash console. It must support REST EVAL and SET KEEPTTL.
3. Run npm run setup locally to generate private credentials. In Vercel project environment settings, add FTM_CONFIG_JSON containing the JSON file contents, FTM_REDIS_NAMESPACE (a unique 1–64 character alphanumeric/underscore/hyphen identifier), and UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN from the database. Use sensitive environment variables; never commit them or paste them into chat. Configure separate credentials/namespace for each deployment environment.
4. Deploy a protected preview. Test /health and the authorized /mcp endpoint; missing configuration returns 503, not an insecure in-memory fallback. Health confirms configuration parses, not that Redis connectivity is working.
5. For a live database test, set REDIS_TEST_REST_URL and REDIS_TEST_REST_TOKEN locally using a secure environment mechanism and run npm test. The test uses an isolated random key namespace; keys expire automatically. Verify the actual Firefox Android extension before connecting personal browsing data.
6. Only after these checks, make a private-use endpoint accessible to your paired browser and authorized AI client. This prototype uses static bearer tokens and has no OAuth or multi-user login. It is not ready for directory submission.

Jobs expire for execution after three minutes and their Redis keys expire six minutes after creation. Delivery and completion use atomic Lua scripts and preserve the original key TTL. Device contact timestamps expire six minutes after last contact. The serverless handler responds immediately with pending jobs; clients should call get_job instead of assuming completion. An interruption after delivery can leave an unknown action outcome. Never retry a write without inspecting Firefox.

Redis storage, backups, logs, network transfers and polling costs are subject to your provider's policies and selected plan. Use a dedicated test database, disable request body logging and verify provider retention before use. Background alarms can wake frequently; consider costs and battery usage.

References:
- https://upstash.com/docs/redis/features/restapi
- https://vercel.com/docs/functions/runtimes/node-js
