# TrackFlow Backend

The backend is a Node.js/Express API. It authenticates dashboard users, manages sites and organizations, serves the browser tracking script, accepts browser or server-side events, and provides analytics endpoints. Supabase stores application and analytics data; Redis and BullMQ handle asynchronous browser-event processing.

## Requirements

- Node.js 18 or newer
- A Supabase project
- A Redis server (default: `redis://127.0.0.1:6379`)

## Configure and run

Install dependencies and configure `backend/.env`:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-supabase-service-role-key
JWT_SECRET=replace-with-a-long-random-secret
NODE_ENV=development
PORT=3251
REDIS_URL=redis://127.0.0.1:6379
FRONTEND_URL=http://localhost:4032
```

`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, and `JWT_SECRET` are required. `PORT` defaults to `3251`; `REDIS_URL` defaults to the local Redis URL above. `FRONTEND_URL` is used as the allowed CORS origin in production.

Create the database tables in Supabase before starting the API. [`supabase-schema.sql`](supabase-schema.sql) contains the base schema, but is not a complete fresh-install migration: `users_anonymous` references `sites` before the `sites` table is declared, so review the creation order on a new project. The current application code also uses `organizations`, `organization_members`, and `touchpoints`; the supplied schema file does not define all of these. Ensure they are provisioned if you use organization membership or attribution features. The SQL file [`src/migrations/006_partition_plan.sql`](src/migrations/006_partition_plan.sql) is explicitly a plan and is not an executable migration.

From this directory:

```bash
npm install
npm run dev     # Start with nodemon
npm start       # Start without nodemon
```

To start frontend and backend together, use `npm run dev` from the repository root. The backend health endpoint is `GET /health`.

## Event processing

1. A dashboard user creates a site and receives a site API key.
2. The browser requests `/track.js?k=...`; the backend returns the configured tracking script.
3. The script sends event batches to `POST /collect`. The collector checks the site key, applies basic bot/rate checks, derives attribution and session fields, and queues accepted data.
4. A BullMQ worker consumes the Redis queue and writes events, sessions, heatmap points, ecommerce rows, and daily counters to Supabase.
5. Analytics routes read those tables and return data to the dashboard. A scheduled hourly rollup recalculates daily totals as a safety net.

Because ingestion is queued, a successful collection response means the request was accepted for asynchronous handling; it does not mean every database write has already completed.

## API overview

Dashboard endpoints use a JWT Bearer token unless otherwise noted.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/auth/register`, `/auth/login` | Create an account or obtain a JWT |
| `GET`, `POST` | `/sites` | List or create sites |
| `GET`, `PATCH`, `DELETE` | `/sites/:id` | Read, update, or remove a site |
| `POST` | `/sites/:id/regenerate-key` | Replace a site's tracking key |
| `GET`, `POST` | `/organizations` | List or create organizations |
| `GET`, `POST` | `/organizations/:orgId/members` | List or add organization members |
| `DELETE` | `/organizations/:orgId/members/:userId` | Remove an organization member |
| `GET` | `/track.js?k=...` | Serve the browser tracking script (site API key) |
| `POST` | `/collect` | Accept browser event batches (site API key in body) |
| `POST` | `/collect/identify`, `/collect/ecommerce` | Accept identity or ecommerce data |
| `POST` | `/mp/collect` | Accept server-to-server event batches |
| `GET` | `/nudge-stream?k=...&sid=...` | Open the tracking nudge event stream |
| `GET` | `/analytics/:siteId/overview` | Summary metrics and page/referrer data |
| `GET` | `/analytics/:siteId/events` | Query the event feed |
| `GET` | `/analytics/:siteId/heatmap`, `/scroll` | Read interaction and scroll reports |
| `GET` | `/analytics/:siteId/retention`, `/funnels`, `/flow` | Read journey reports |
| `GET` | `/analytics/:siteId/traffic-sources`, `/attribution` | Read acquisition and attribution reports |
| `GET` | `/analytics/:siteId/audience`, `/users` | Read audience and visitor reports |
| `GET` | `/analytics/:siteId/ecommerce`, `/query`, `/export` | Read commerce, query, and export data |
| `GET`, `POST`, `DELETE` | `/analytics/:siteId/segments...` | Manage saved segments |
| `GET`, `POST`, `DELETE` | `/analytics/:siteId/goals...` | Manage conversion goals |
| `GET`, `POST` | `/analytics/:siteId/realtime...` | Read realtime activity or open its stream |
| `GET`, `POST` | `/analytics/:siteId/failed-events...` | Inspect or retry failed queue jobs |
| `GET` | `/health` | Check API and queue status |

Routes are mounted in [`src/index.js`](src/index.js); the route modules define request details and response shapes.

## Server-side SDK

The CommonJS SDK in [`src/sdk/server-sdk.js`](src/sdk/server-sdk.js) sends events to the local or configured TrackFlow server:

```js
const createClient = require('./src/sdk/server-sdk');

const trackflow = createClient(
  process.env.TRACKFLOW_API_KEY,
  process.env.TRACKFLOW_URL
);

await trackflow.track('signup_completed', {
  sid: 'optional-session-id',
  url: 'https://app.example.com/welcome',
  data: { plan: 'pro' },
});
```

`TRACKFLOW_URL` is optional and defaults to `http://localhost:3251`. The client also exposes `identify(userId, traits)` and `ecommerce(eventName, { sid, value, currency, items })`.

## Tests

From the repository root, run `bash backend/test.sh` with Supabase and Redis configured and the backend already running. This is an integration smoke test: it registers a test account, creates a test site, sends sample data, then deletes the test site. It leaves the account it registers behind.
