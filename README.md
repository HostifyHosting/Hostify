# Hostify

A small, self-hosted platform for static sites, frontend builds and serverless functions.
Push to GitHub (or drop a folder) and get a live HTTPS subdomain.

- **Static sites** with clean URLs, redirects, rewrites, custom headers and SPA fallback
- **Automatic builds** for React, Vite, Vue, Svelte, Astro, Angular and more, run in an isolated sandbox
- **Serverless functions**: every file in `api/` becomes an endpoint, running in a QuickJS (WebAssembly) sandbox
- **KV storage** with TTLs, counters and prefix listing
- **GitHub integration**: deploy on push, preview deployments for other branches, one-click rollback
- **Domains**: per-project subdomains, multiple base domains and verified custom domains
- **Dashboard** with build logs, function logs, environment variables and an admin panel

## Requirements

- Node.js 22.13 or newer (uses the built-in `node:sqlite`)
- Linux for the build sandbox (a bundled proot is used on ARM64; elsewhere install `proot` or set `PROOT_BIN`)

## Quick start

```bash
npm install
PROJECTS_DOMAIN=localhost ADMIN_EMAILS=you@example.com npm start
```

Open `http://localhost:3000`, sign up with the admin email, and create a project.
Projects are served at `http://<name>.localhost:3000`.

All data (SQLite database, deployments, KV) lives in `data/`.

## Deploying

1. Run `node index.js` on any host. `SERVER_PORT` or `PORT` sets the port.
2. Point a wildcard DNS record (`*.your-domain`) and the main domain at the server, ideally behind a proxy that terminates HTTPS.
3. Set `PUBLIC_ORIGIN`, `PROJECTS_DOMAIN` and `TRUST_PROXY` (see below).
4. Optional: create a GitHub OAuth App with the callback URL `<PUBLIC_ORIGIN>/auth/github/callback` and set `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` for GitHub sign-in, private repos and automatic webhooks.

Variables can be set in the environment or in a `.env` file next to `index.js`.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `PUBLIC_ORIGIN` | *(from request)* | Public URL of the main site |
| `PROJECTS_DOMAIN` | `localhost` | Default base domain: `<name>.PROJECTS_DOMAIN` |
| `PROJECTS_DOMAINS` | | Extra base domains, comma-separated (admins can also add them in the UI) |
| `PROJECTS_SCHEME` / `PROJECTS_PORT` | `https` / | Used to build project URLs |
| `TRUST_PROXY` | | `cloudflare` or `1`; only set when running behind a proxy |
| `ADMIN_EMAILS` | | Comma-separated admin emails |
| `ALLOW_SIGNUP` | `1` | `0` closes sign-ups |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | | Enables GitHub OAuth |
| `GITHUB_TOKEN` | | Optional read-only token for higher public download limits |
| `SECRET_KEY` | *(generated)* | Key that encrypts GitHub tokens and environment variables |
| `DATA_ROOT` | `./data` | Where all data is stored |
| `MAX_PROJECTS_PER_USER` | `50` | |
| `MAX_DEPLOY_MB` / `MAX_DEPLOY_FILES` | `300` / `30000` | Per-deployment limits |
| `DEPLOYS_PER_HOUR` | `120` | Per account |
| `KEEP_DEPLOYMENTS` | `10` | Deployments kept per project |
| `BUILD_FOR` | `auto` | Who can build: `auto` (everyone when the sandbox works), `trusted`, `all`, `off` |
| `BUILD_SANDBOX` | `auto` | `off` disables the proot build sandbox |
| `BUILD_TIMEOUT_MINUTES` / `BUILD_MEMORY_MB` | `15` / `2048` | Per-build limits |
| `FN_TIMEOUT_SECONDS` / `FN_MAX_TIMEOUT_SECONDS` | `30` / `120` | Default / maximum function duration |
| `FN_MEMORY_MB` | `256` | Memory per invocation |
| `FN_CONCURRENCY` / `FN_PROJECT_CONCURRENCY` | `16` / `8` | Concurrent functions per server / per project |
| `FN_RATE_PER_MINUTE` | `1000` | Calls per IP per project per minute |
| `FN_FETCH_LIMIT` | `100` | `fetch` calls per invocation |
| `FN_BODY_MB` | `10` | Max request body for functions |
| `FN_BLOCK_IPS` | | Extra IPs functions may not `fetch` |
| `KV_QUOTA_MB` | `200` | KV storage per project |

## Writing functions

```js
// api/hello.js → /api/hello
import { kv } from 'hostify';

export default async (req) => {
  const views = await kv.incr('views');
  return Response.json({ views });
};
```

Express/Vercel-style `(req, res)` handlers, per-method exports (`GET`, `POST`…), dynamic routes (`api/users/[id].js`) and `hostify.json` / `vercel.json` routing are supported. See `/docs` on a running instance for the full guide.

## Security

- Functions run in a fresh QuickJS WebAssembly sandbox per call, with memory, time and fetch limits; requests to private networks are blocked.
- Builds run in a proot sandbox that only sees the project's own files. A startup self-test enables it only after confirming the server's files and processes cannot be read.
- Passwords are hashed with scrypt, sessions are stored as SHA-256 hashes, and secrets are encrypted with AES-256-GCM.
- GitHub webhooks are verified with HMAC signatures; state-changing requests require a matching `Origin`.
