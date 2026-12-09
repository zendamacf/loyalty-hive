# LoyaltyHive 🐝

A clean, minimal mobile app for storing loyalty cards.

## Monorepo notes

- Root [`package.json` overrides](./docs/dependency-overrides.md) for why Bun pins certain transitive dependency versions.

## Get Started

```sh
# Install dependencies
bun install

# Copy local env and start the API
cp packages/api/.env.example packages/api/.env
(cd packages/api && bun run db:migrate && bun dev)

# Start the mobile app
(cd packages/app && bun start)
```

## Docker

From [`packages/api/`](packages/api/):

```bash
cp .env.compose.example .env   # production Compose secrets on the VPS
# Local/CI: build from source
docker compose -f docker-compose.yml -f docker-compose.ci.yml up --build
# Production: pull published image
# APP_IMAGE=ghcr.io/zendamacf/loyalty-hive-api:0.2.3 docker compose up -d
```

Brand logos live in [`packages/api/public/logos/`](packages/api/public/logos/) and are served by the API image at `/logos/*`.

OpenAPI (`/doc`) and Swagger UI (`/`) are available when `NODE_ENV` is not `production` (local dev, tests, CI Compose). Production API containers hide those routes.

### Rate limiting

The API has built-in rate limits (in memory, per API process) on login, signup, verification emails, password reset, account deletion, admin login, and share invites. They are not configurable; see [`rate-limit-config.ts`](packages/api/src/common/rate-limit-config.ts). For multi-instance or VPS deployments, you can add stricter limits at the edge (nginx, Cloudflare).

## Releases

Release tags are created automatically when package versions change on `main`, via [`.github/workflows/tag-on-version-change.yml`](.github/workflows/tag-on-version-change.yml):

- **API** — `api-v*` tags trigger [`publish-docker.yml`](.github/workflows/publish-docker.yml) (GHCR images)
- **App** — `app-v*` tags trigger [`app-android-build.yml`](.github/workflows/app-android-build.yml) (EAS Android builds)

**Required secret:** `REPO_PAT` — a personal access token with `contents: write`. Tags must be pushed with a PAT (not `GITHUB_TOKEN`) or downstream workflows will not run. Add it under **Settings → Secrets and variables → Actions**.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for development workflow, conventional commits, changesets, testing, and pull request expectations. Claude Code should also read [`CLAUDE.md`](CLAUDE.md).

## Android

- Release builds via EAS: [`packages/app/EAS.md`](packages/app/EAS.md)
