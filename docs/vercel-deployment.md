# Vercel deployment checklist

If you see **404 NOT_FOUND** on your Vercel URL, the most common cause is the **Root Directory** not being set to `apps/web`.

## Required Vercel project settings

Open your project in Vercel → **Settings → General**:

| Setting | Value |
|---------|--------|
| **Root Directory** | `apps/web` |
| **Framework Preset** | Next.js |
| **Build Command** | `npm run vercel-build` (from `apps/web/vercel.json`) |
| **Output Directory** | *(leave default — Next.js auto)* |
| **Install Command** | `npm install` *(default)* |
| **Node.js Version** | 20.x or 22.x |

### Root Directory (most important)

```
height_prediction_app/          ← repo root (do NOT use as Root Directory)
├── apps/
│   └── web/                    ← set Root Directory to: apps/web
│       ├── package.json
│       ├── next.config.ts
│       ├── vercel.json
│       ├── api/                  ← Python serverless functions
│       └── src/app/              ← Next.js pages (/, /results)
```

If Root Directory is blank or `.`, Vercel builds from the repo root where there is no Next.js app → **404 on every route**.

## Environment variables

**Settings → Environment Variables** (Production, Preview, Development):

| Variable | Required | Example |
|----------|----------|---------|
| `OPENAI_API_KEY` | For LLM predictions | `sk-...` |
| `OPENAI_MODEL` | Optional | `gpt-5.4-mini` |
| `NEXT_PUBLIC_SUPABASE_URL` | For saved data and shared rate limits | Project URL |
| `SUPABASE_SECRET_KEY` | For saved data and shared rate limits | Secret key |

Optional prediction limits. Defaults are in [prediction-api.md](prediction-api.md). Set `LLM_USD_PER_REQUEST` from the OpenAI usage page, and set a monthly budget there too — the app's daily figure is an estimate, not the invoice.

| Variable | Default | Purpose |
|----------|---------|---------|
| `LLM_RATE_LIMIT` | `5` | AI calls per account or guest IP each window |
| `LLM_RATE_WINDOW_SECONDS` | `3600` | Length of that window |
| `LLM_USD_PER_REQUEST` | `0.01` | Estimated dollars charged to the daily budget |
| `LLM_DAILY_COST_LIMIT_USD` | `25` | Hard stop for estimated LLM spend |
| `LLM_COST_ALERT_USD` | `1,5,10` | Thresholds that log an alert, once each per day |
| `COST_ALERT_WEBHOOK_URL` | unset | POST a Slack-style `{ "text" }` body when a threshold is crossed |
| `ML_RATE_LIMIT` | `10` | ML predictions per account or guest IP each window |
| `ML_RATE_WINDOW_SECONDS` | `3600` | Length of that window |

**Do not set** `API_URL` on Vercel. That is only for local dev with a separate FastAPI server.

## Production deployments from GitHub Actions

The [web deploy workflow](../.github/workflows/vercel.yml) runs on every push to `main`. It sends the monorepo checkout to the existing Vercel project, where the build can access its configured production environment variables, including variables stored as Secrets. The Vercel Git integration skips `main` to prevent duplicate production deployments.

In the GitHub repository, open **Settings → Secrets and variables → Actions** and add these repository secrets:

| Secret | Value |
|---------|-------|
| `VERCEL_TOKEN` | A [Vercel access token](https://vercel.com/account/tokens) with access to the Heightmaxxing project |
| `VERCEL_ORG_ID` | The ID of the Vercel team that owns the project (`orgId` in `.vercel/project.json`) |
| `VERCEL_PROJECT_ID` | The ID of the existing Heightmaxxing project (`projectId` in `.vercel/project.json`) |

## After changing Root Directory

1. Save settings
2. Go to **Deployments** → latest deployment → **⋯ → Redeploy**
3. Wait for build to finish (check **Build Logs** for errors)

## Verify a successful deploy

Build logs should show:

```
> npm run vercel-build
> npm run copy-models && next build
✓ Compiled successfully
```

Then test:

- `https://your-app.vercel.app/` → form page (200)
- `https://your-app.vercel.app/results` → results page (200)

## Common build failures

| Error | Fix |
|-------|-----|
| `copy-models: cp: ... No such file` | Root Directory must be `apps/web` so `../../packages/...` resolves correctly |
| `sklearn` / Python function too large | Hobby plan 50MB limit; may need Pro or external API host |
| `Failed to build scikit-learn==1.0.2` | Fixed: `runtime.txt` pins Python 3.12; requirements use sklearn 1.5.2 wheels |
| `OPENAI_API_KEY is not configured` | Add env var in Vercel, redeploy |
| Deployment blocked (author) | Repo must be public or use billyhsun account; commit as `billyhsun` |

## Local parity check

```bash
cd apps/web
npm run vercel-build
npm run start
# open http://localhost:3000
```

Or:

```bash
cd apps/web
npx vercel dev
```
