# Growth Hub — Central Control

Ye file **Growth Hub** ka central control point hai.  
Isme multiple open-source social media tools ek saath manage ho sakte hain.

| Folder | Source / Role | Stack | License |
|--------|---------------|-------|---------|
| `app/` | **Main Growth Hub** (formerly Queuezen) | Next.js 16 | MIT |
| `packages/brightbean-studio` | Optional extra tool | Python / Django | AGPL-3.0 |
| `packages/mixpost` | Optional extra tool | PHP / Laravel + Vue | AGPL-3.0 |
| `packages/postiz-app` | Optional extra tool | Next.js + NestJS | AGPL-3.0 |

> Main application ab **Growth Hub** hai. Queuezen branding hata di gayi hai.  
> Focus: Multiple Facebook Pages + Instagram + Threads + cross-platform posting + maximum reach.

## Quick start

```bash
cd app
npm install
npm run dev
```

Open http://localhost:3000 → installer.

Production worker:
```bash
CRON_SECRET=your-secret npm run worker
# or PM2:
pm2 start ecosystem.config.cjs
```

## Focus Features

- Multiple **Facebook Pages** connect
- Instagram + Threads + LinkedIn + X + YouTube + Telegram + Discord
- Ek post → multiple channels ek saath
- **Channel Groups** (planned) — e.g. "All FB Pages"
- Bulk CSV import + Evergreen recycling + RSS
- Queue slots + calendar + analytics heatmap
- Teams + approvals + AI assistant

## Related docs

- `FEATURES.md` — full roadmap (branding, multi-channel, reach strategy)
- `app/README.md` — detailed technical guide

## License

- **Growth Hub (`app/`)** → MIT  
- Other packages in `packages/` → mostly AGPL-3.0
