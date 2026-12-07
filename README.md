# TrackFlow

TrackFlow is a self-hostable web analytics application. It has a browser tracking script, a React dashboard, and a Node.js API. Install the script on a website to collect page and interaction events; the dashboard turns the stored events into traffic, audience, engagement, and ecommerce reports.

TrackFlow is designed to run on infrastructure you control. The application stores analytics data in Supabase and uses Redis as a queue between event collection and database processing.

## What TrackFlow provides

- **Site management:** create sites, configure their tracking options, and issue or regenerate site API keys.
- **Browser analytics:** collect page views, navigation, clicks, scroll milestones, timing information, selected browser errors, outbound links, form submissions, and custom events.
- **Engagement reports:** inspect event feeds, visitor activity, scroll depth, click heatmaps, funnels, retention, and page flows.
- **Acquisition reports:** review referring sources and campaign/UTM information where available.
- **Ecommerce and identity events:** send commerce events and optionally associate anonymous activity with an application user.
- **Audience tools:** create saved segments and use the Explore view to group activity by supported dimensions and metrics.
- **Self-hosting:** run the frontend and API yourself and point the backend at your Supabase and Redis services.

The exact reports available depend on which events your site sends and which corresponding tables are configured. TrackFlow is analytics software, not a consent-management or legal-compliance guarantee.

## How it works

```text
Tracked website
    │  generated /track.js snippet
    ▼
TrackFlow API ── validates site key and prepares event/session data
    │
    ▼
Redis + BullMQ queue
    │
    ▼
Background worker ── writes events, sessions, heatmaps, and rollups
    │
    ▼
Supabase ◄──────────── authenticated analytics requests ── Dashboard
```

### 1. Create a site and tracking snippet

Register in the dashboard, create a site with its domain, then open that site's **Script** page. The backend creates a site API key; the page generates a script tag containing the key and the selected tracking configuration. Put the tag on the tracked website, usually in its HTML `<head>`:

```html
<script defer src="https://analytics.example.com/track.js?k=tf_YOUR_SITE_KEY&c=BASE64_CONFIG"></script>
```

Use the URL of your deployed TrackFlow backend in production. For local development, the frontend's Vite proxy makes the backend's `/track.js` route available through the frontend origin.

### 2. Collect browser events

The script sends event batches to `POST /collect`. Its current generated behavior includes:

- Page views, including browser history navigation for single-page applications.
- Click events with normalized viewport coordinates and basic element details.
- Scroll milestones at 10%, 25%, 50%, 75%, 90%, and 100%.
- Optional heartbeat, rapid-click, dead-click, JavaScript error, load-timing, LCP/CLS, outbound-link, hesitation, and form-submit signals.
- Custom events through `window.tf(...)`; `dataLayer` event capture can also be enabled in the script configuration.
- Identity and ecommerce calls through `window.tf.identify(...)` and `window.tf.ecommerce(...)`.

Example custom event:

```js
window.tf('signup_completed', {
  plan: 'pro',
  method: 'email',
});
```

Example ecommerce event:

```js
window.tf.ecommerce('purchase', {
  value: 49.99,
  currency: 'USD',
  items: [{ item_id: 'plan-pro', name: 'Pro plan', price: 49.99, quantity: 1 }],
});
```

The snippet uses `sessionStorage` for its session identifier and `localStorage` for a client identifier and an offline event queue. The queue retains up to 200 events and sends batches of up to 20; if the browser goes offline, queued events are retried when connectivity returns. The script checks `localStorage` key `tf_consent`; setting it to `denied` prevents its normal `track()` calls. This is a technical switch, not a complete consent workflow. Review the [privacy notes](#privacy-and-data-handling) before enabling tracking.

### 3. Queue and persist event data

The API looks up the site using its API key, applies basic request/bot checks, and prepares event, session, attribution, and heatmap records. Browser ingestion is asynchronous: `/collect` responds before the queue worker finishes the database writes. Redis/BullMQ lets the API hand work to a worker, which batches database writes and updates daily statistics. An hourly task recomputes daily rollups as a safety net.

Supabase is the persistent database. Redis is required for the queue and is not the analytics database. When data does not appear immediately, check API health, Redis connectivity, worker logs, and the Supabase tables.

### 4. Read reports in the dashboard

The frontend makes authenticated requests to the backend's `/analytics/:siteId/...` endpoints. Reports include overview metrics, events, audience/users, heatmap, scroll depth, funnels, retention, page flow, traffic sources, ecommerce, saved segments, and exploratory queries. The [frontend guide](frontend/README.md) lists dashboard sections; the [backend guide](backend/README.md) lists API routes.

## Architecture and repository layout

```text
.
├── README.md
├── package.json                 # Root scripts to install, develop, and build
├── setup.sh                     # Dependency setup for macOS/Linux
├── setup.bat                    # Dependency setup for Windows
├── backend/
│   ├── src/
│   │   ├── index.js             # Express startup, middleware, and route mounting
│   │   ├── db/index.js          # Supabase client initialization
│   │   ├── middleware/auth.js   # JWT and organization membership context
│   │   ├── routes/              # Auth, sites, organizations, collection, analytics
│   │   ├── queue.js             # Redis/BullMQ queue connection
│   │   ├── worker.js            # Asynchronous event persistence
│   │   ├── cron.js              # Hourly daily-stat rollup
│   │   ├── segments.js          # Segment filter helpers
│   │   └── sdk/server-sdk.js    # CommonJS server-side tracking client
│   ├── supabase-schema.sql      # Base Supabase schema
│   └── package.json
└── frontend/
    ├── src/
    │   ├── App.jsx              # Routes and protected dashboard
    │   ├── hooks/useAuth.jsx    # Browser authentication state
    │   ├── pages/               # Dashboard and analytics pages
    │   └── utils/api.js         # Authenticated API request helper
    ├── vite.config.js            # Port and development API proxy
    └── package.json
```

The root `npm run build` builds the frontend only. The backend runs directly on Node.js and does not have a separate compile step.

## Requirements

- Node.js 18 or newer
- A Supabase project with the tables required by the backend
- Redis reachable from the backend (default: `redis://127.0.0.1:6379`)

The setup scripts install JavaScript dependencies only. They do not create a Supabase project, provision its database schema, or install/start Redis.

## Local setup

### 1. Install JavaScript dependencies

From the repository root:

```bash
# macOS/Linux
chmod +x setup.sh
./setup.sh

# Windows
setup.bat
```

You can also run `npm run install:all` from the root. This installs root, backend, and frontend dependencies.

### 2. Configure backend environment

Set these values in `backend/.env`:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-supabase-service-role-key
JWT_SECRET=replace-with-a-long-random-secret
NODE_ENV=development
PORT=3251
REDIS_URL=redis://127.0.0.1:6379
FRONTEND_URL=http://localhost:4032
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_SERVICE_KEY` | Yes | Backend Supabase service credential; keep it private |
| `JWT_SECRET` | Yes | Signs and verifies dashboard login tokens; use a strong private value |
| `NODE_ENV` | No | Set to `production` to enable production CORS behavior |
| `PORT` | No | API port; defaults to `3251` |
| `REDIS_URL` | No | Redis connection URL; defaults to local Redis |
| `FRONTEND_URL` | Production | Allowed frontend origin in production; defaults to `http://localhost:4032` |

For the default local Vite proxy, keep the backend on port `3251` and the frontend on `4032`. The frontend's optional `VITE_BACKEND_URL` build variable changes the backend URL embedded in generated tracking snippets; it does not change the frontend API helper's relative request paths.

### 3. Prepare the Supabase database

The repository includes [`backend/supabase-schema.sql`](backend/supabase-schema.sql) as a base schema, but it is not a complete, verified fresh-install migration. In particular, `users_anonymous` references `sites` before the `sites` table is declared, so review/fix the table creation order before using it on a new project.

The current application also uses `organizations`, `organization_members`, and `touchpoints` tables, which are not all defined in the supplied schema. Provision these tables if you need organization membership and attribution features. The partition script in `backend/src/migrations/006_partition_plan.sql` is marked **SCRIPT ONLY — NOT RUN**; do not treat it as a migration to apply as-is.

### 4. Start the application

Start both the API and dashboard from the repository root:

```bash
npm run dev
```

Then open [http://localhost:4032](http://localhost:4032), register, create a site, and use its **Script** page to install the snippet. The backend health endpoint is [http://localhost:3251/health](http://localhost:3251/health).

Alternatively, run each application in its own terminal:

```bash
# Terminal 1
cd backend
npm run dev

# Terminal 2
cd frontend
npm run dev
```

## Applications and commands

### Frontend

The dashboard uses React 18, React Router, Vite, Tailwind CSS, and Recharts. The main site views include overview, users, ecommerce, segments, Explore, scroll, funnels, retention, flow, sources, events, debugger, heatmap, consent configuration, and script generation.

```bash
cd frontend
npm run dev      # Vite development server on port 4032
npm run build    # Production static assets in frontend/dist/
npm run preview  # Preview the built frontend
```

During development, Vite proxies selected API paths to `http://localhost:3251`. In production, serve the SPA and route its API paths to the backend (commonly through a same-origin reverse proxy). See [frontend/README.md](frontend/README.md) for dashboard and deployment details.

### Backend

The API uses Express and Supabase. Redis with BullMQ handles event queueing, while a worker persists accepted event batches. The backend includes the browser collector, analytics routes, organization endpoints, a nudge stream, and a server-side SDK.

```bash
cd backend
npm run dev      # Start with nodemon
npm start        # Start with Node.js
```

See [backend/README.md](backend/README.md) for configuration, route groups, event processing, SDK usage, and integration testing.

## Authentication and API basics

Dashboard registration and login are `POST /auth/register` and `POST /auth/login`. Successful login returns a JWT. The dashboard stores that token in browser `localStorage` and sends it as `Authorization: Bearer <token>` on authenticated API calls.

Site management endpoints are under `/sites`. Analytics endpoints are under `/analytics/:siteId`. Browser tracking uses `/track.js` to fetch the script and `/collect` to send events; these endpoints use the site's API key rather than the dashboard JWT. The API route list and additional server-to-server options are documented in [backend/README.md](backend/README.md).

## Production deployment outline

This repository does not include a Docker or infrastructure deployment configuration. A typical self-hosted deployment needs:

1. A Supabase project with all required application tables and appropriate backups.
2. A Redis service reachable by the backend.
3. A backend process running `npm start` with production environment variables and a private JWT secret/service key.
4. A production frontend build from `npm run build`, served as static files.
5. HTTPS and a reverse proxy or equivalent routing for the dashboard API and `/track.js`/`/collect` endpoints.
6. A correct `FRONTEND_URL` for production CORS and `VITE_BACKEND_URL` when the public tracking endpoint is on a different origin.

The tracking snippet URL must be reachable by the sites where it is installed. Restrict secrets to the backend environment; do not put the Supabase service key or JWT secret in frontend variables or client-side code.

## Privacy and data handling

The tracking script can collect page URLs, referrers, screen dimensions, interaction coordinates and element text, event properties, timing values, and other enabled signals. Custom event data is provided by the integrating site, so avoid sending passwords, payment details, sensitive form values, or other data that should not enter analytics storage.

The current script stores identifiers and retry data in browser storage: the session ID is in `sessionStorage`, and the client ID/offline queue and consent flag use `localStorage`. This is not a cookie-free or storage-free system. The script's consent check only suppresses its `track()` events when `localStorage.getItem('tf_consent')` is exactly `denied`; it does not itself provide a complete legal consent experience or guarantee that all other integrations are blocked. Decide how to obtain and enforce consent for your users and jurisdiction before installing the script.

Analytics data is stored in your Supabase project. Configure access, backups, retention, and deletion policies for that project according to your operational and legal requirements.

## Troubleshooting

- **Backend exits during startup:** verify `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, and `JWT_SECRET` are set and that Supabase is reachable.
- **Events do not appear:** check Redis availability, backend logs, the `/health` endpoint, the site's API key, and the configured tracking script URL. Queue processing is asynchronous, so allow a short delay.
- **Dashboard API requests fail locally:** confirm the backend listens on port `3251` and Vite listens on `4032`; those are the proxy defaults.
- **Tracking works locally but not from a deployed site:** verify the snippet points to the public backend URL, HTTPS is configured, and the backend's production `FRONTEND_URL`/origin policy matches the deployment.
- **Analytics or organization feature returns database errors:** confirm the Supabase schema contains the tables and columns used by that feature; the included schema is not a complete fresh-install migration.

## Tests and checks

Build the frontend:

```bash
npm run build
```

The backend integration smoke test requires configured Supabase and Redis services and an already-running backend:

```bash
bash backend/test.sh
```

The smoke test registers a test account, creates a test site, sends sample events, and deletes that site. It leaves the test account in the database. Do not run it against production data.
