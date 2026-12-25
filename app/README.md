# Growth Hub

A private social-media publishing dashboard built with **Next.js 16**, **React 19**,
**Tailwind CSS 4** and **MongoDB**. It is intended for one owner to manage their own connected
social accounts—not as a client-facing SaaS product.

## What remains

- One composer for preparing posts and adapting content per network.
- Calendar, queue slots, scheduled publishing and publication history.
- Social account connection through official OAuth/API integrations.
- Media library, CSV import, RSS automation and evergreen recycling.
- Post analytics and best-time heatmap where a network exposes the data.
- Optional team roles, approvals, notifications, API access and tracked links.
- Admin tools for social platform credentials, site appearance, media storage and system health.
- Background scheduler, cron endpoint and worker for on-time publishing.

The homepage keeps the six product sections: the publishing promise, three-step workflow,
core feature overview, weekly calendar, audience timing insights and supported networks.

## Removed from the product

There is no public pricing page, checkout, payment gateway, subscription purchase flow, public
registration, contact inbox, blog CMS, translation/language manager or custom-page CMS. Login
and password recovery remain. The hidden privacy/terms documents are retained for social-network
OAuth and platform-review requirements; they are not a general-purpose Pages feature.

## Social platforms

Publishing integrations use official network APIs and the operator's own developer applications.
No social-media passwords are stored and no browser automation is used. Configure app credentials
under **Admin → Platforms**. Pinterest is supported as a single connected account with a board
selected per post; Pinterest video Pins and analytics are not part of the current integration.

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:3000. On first run, the installer asks for the MongoDB connection URI.
Create the owner account through the installer or configure `ADMIN_EMAIL`, `ADMIN_PASSWORD`
and `ADMIN_NAME` in the environment. Public self-registration is disabled.

Meta, X, LinkedIn and Google require public HTTPS redirect URIs. For local UI testing, enable
**Admin → Platforms → Simulated platforms** or use an HTTPS tunnel as the Site URL.

## Production

```bash
npm install
npm run build
npm start
```

Requirements: Node.js 20.9+, MongoDB (local or Atlas), a public HTTPS domain for OAuth and
persistent storage for local media uploads.

## Background jobs

Scheduled posts only go out on time when the scheduler is triggered regularly. Configure a cron
job to call the URL shown in **Admin → System → Scheduler**, or run the worker on a VPS:

```bash
CRON_SECRET=the-secret-from-admin npm run worker
```

The scheduler publishes due posts, refreshes supported tokens, processes RSS/recycling jobs,
collects available analytics and performs housekeeping. Lazy mode is useful during development
but is not a substitute for a production cron/worker.

## Environment

See `.env.example` for MongoDB, admin bootstrap, cron and optional media-storage variables.
The installer stores the MongoDB connection and app configuration. Set a stable `APP_SECRET`
in production: it encrypts connected-account credentials and signs OAuth state and upload tokens.
Never change it after connecting accounts, or stored tokens can no longer be decrypted.

## Architecture

- `src/social/`: platform contracts, capabilities, validation and normalization.
- `src/lib/platforms/`: OAuth flows, API drivers, token refresh and platform setup guides.
- `src/lib/engine/`: publishing pipeline, retries, queue handling and CSV import.
- `src/lib/media/`: media library, uploads and storage adapters.
- `src/lib/jobs/`: publishing, token refresh, RSS, recycling, analytics and housekeeping jobs.
- `src/lib/analytics/`: publication metrics and audience timing calculations.
- `src/lib/db/`: MongoDB collections, indexes and setup.
- `src/app/(dashboard)/dashboard/w/[wid]/`: composer, calendar, queue, posts, media, channels,
  analytics, automation, links, team, notifications, API keys and workspace settings.
- `src/app/admin/`: platform credentials, site settings, users and system/scheduler tools.
- `src/app/api/cron/tick/`: protected scheduler endpoint.
- `src/app/api/oauth/[platform]/`: OAuth start and callback routes.
