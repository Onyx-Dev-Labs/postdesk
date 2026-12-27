# Public demo

Run `npm ci` from the repository root, then `npm run test:demo` with Chrome installed. Use `CHROME_PATH` for a custom browser location. To rebuild just the static files, run `npm run build:demo`.

The public build contains the shared editor, planner and report components. A build alias replaces the HTTP client with a document-local store. Each tab starts with sample profiles, prewritten agent drafts and illustrative performance data. Scheduled items move to Posted while the page is open. A refresh starts over. Posting, comments and scheduling never reach another person or service. Use the sample artwork for attachments.

Serve only `demo/dist/` on a separate origin with the response headers in `demo/public/_headers`. Do not add a backend, analytics scripts, real credentials or a proxy to a private workspace. Use host-only cookies on private services. The normal application build and `npm run demo` are separate. The local demo server has no owner authentication and must stay private.
