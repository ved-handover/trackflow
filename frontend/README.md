# TrackFlow Frontend

The frontend is the TrackFlow analytics dashboard. It is a React 18 single-page application built with Vite and React Router. It handles sign-in, site management, tracking configuration, and analytics views; data and authentication are provided by the backend API.

## Requirements

- Node.js 18 or newer
- The TrackFlow backend running on `http://localhost:3251` for local development

## Install and run

From this directory:

```bash
npm install
npm run dev
```

Vite starts on [http://localhost:4032](http://localhost:4032). The development server proxies API requests such as `/auth`, `/sites`, and `/analytics` to `http://localhost:3251`. Start the backend separately, or run `npm run dev` from the repository root to start both applications together.

Useful scripts:

```bash
npm run dev      # Start the Vite development server
npm run build    # Create the production bundle in dist/
npm run preview  # Preview the production bundle locally
```

The proxy target and development port are defined in [`vite.config.js`](vite.config.js). If the backend uses another port, update the proxy configuration as well.

## Dashboard sections

The authenticated dashboard provides:

- **Sites:** create and manage tracked websites.
- **Overview:** traffic summary, audience information, recent events, and insights.
- **Users:** anonymous visitor profiles and event timelines.
- **Scroll, Funnels, Retention, and Flow:** engagement and journey reports.
- **Sources:** traffic source and attribution reports.
- **Events and Debugger:** inspect collected events and recent activity.
- **Heatmap:** view recorded click and pointer activity.
- **Ecommerce:** reports for commerce events sent to TrackFlow.
- **Segments and Explore:** save audience filters and query event dimensions.
- **Cookies:** configure the consent-related settings exposed by the dashboard.
- **Script:** configure tracking options, regenerate a site's API key, and copy its script tag.

Routes are declared in [`src/App.jsx`](src/App.jsx); most site sections are under `/sites/:id/...`.

## Authentication and API calls

[`src/hooks/useAuth.jsx`](src/hooks/useAuth.jsx) keeps the signed-in user and token in browser `localStorage`. [`src/utils/api.js`](src/utils/api.js) adds the token as a Bearer authorization header and provides the dashboard's `get`, `post`, `patch`, and `delete` helpers.

Most components use relative API paths. In development those paths are handled by Vite's proxy; in production, serve the frontend and configure the backend's CORS settings and the frontend's API routing for your deployment.

The script generator can use `VITE_BACKEND_URL` as the base URL in the generated tracking snippet. If it is unset, it uses the dashboard's current origin. Set it when the tracking endpoint is hosted at a different public URL.

## Production build

```bash
npm run build
```

This writes static assets to `frontend/dist/`. Deploy those files with a static web server configured to serve the SPA entry point for dashboard routes. The backend is a separate service; see the [backend README](../backend/README.md) and the [project README](../README.md) for configuration and local startup.
