# Prototype privacy notice — draft

This notice describes the supplied self-hosted prototype, not a future public service. The operator chooses and controls the bridge host and any AI client. No third-party service is operated by the prototype author.

When enabled, Firefox contacts your configured bridge with a device credential and retrieves outstanding jobs. A list job returns titles, URLs and limited tab metadata for non-private HTTP(S) tabs. Query strings and fragments are removed by default, but URLs and titles may still contain personal or confidential information. Full URLs remain on the device for safe close-token matching; a requested close is shown with its full URL for your local approval. A user-approved write request may open or close a tab. No page contents, saved passwords, cookies, browsing history or private tabs are collected by the extension.

The bridge keeps job requests and results in memory until expiry (roughly six minutes maximum) or restart. The browser stores connection settings and its device credential locally until you clear extension storage or uninstall. The browser may keep tab snapshot mappings in memory for up to five minutes, and may evict them sooner. The server code does not implement analytics, third-party tracking, or request-body logging. Your own proxy, hosting provider, AI application and model provider may retain the data according to their settings and policies; do not connect them if that is unacceptable.

To stop sharing, disable the connection and save, or uninstall the extension. To revoke access, rotate the corresponding token on the server and restart it. For complete local cleanup, delete the server configuration and extension local storage. Data already sent to an AI client must be managed through that client's controls.

Before a public release, the publisher must supply its verified legal identity, contact and support information, specific hosting/subprocessors, retention and deletion policies, applicable rights, and final terms. This document is not a production privacy policy or legal advice.
