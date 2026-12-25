# Growth Hub — Central Control

Ye file **Growth Hub** ka central control point hai.  
Isme 4 open-source social media tools ek saath manage hote hain.

| Folder | Source Repo | Stack | License |
|--------|-------------|-------|---------|
| `packages/brightbean-studio` | [brightbeanxyz/brightbean-studio](https://github.com/brightbeanxyz/brightbean-studio) | Python / Django | AGPL-3.0 |
| `packages/mixpost` | [inovector/mixpost](https://github.com/inovector/mixpost) | PHP / Laravel + Vue | AGPL-3.0 |
| `packages/postiz-app` | [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) | Next.js + NestJS (monorepo) | AGPL-3.0 |
| `app/` (main) | Growth Hub (formerly Queuezen) | Next.js 16 | MIT |

> **Note:** Main application ab **Growth Hub** hai (`app/` folder).  
> Queuezen branding hata di gayi hai. Multi Facebook Pages + Instagram + Threads + cross-platform posting focus hai.

## Quick start (central)

```bash
# 1. Submodules / packages pull karo
./manage.sh init

# 2. Status dekho
./manage.sh status

# 3. Main Growth Hub start karo
cd app && npm install && npm run dev
```

## Structure

```
growth-hub/
├── HUB.md                 ← ye file (central docs)
├── manage.sh              ← central CLI
├── FEATURES.md            ← multi-account & reach plan
├── packages/
│   ├── brightbean-studio/
│   ├── mixpost/
│   ├── postiz-app/
│   └── queuezen/          (legacy)
├── app/                   ← **Main Growth Hub application**
├── documentation/
└── marketing/
```

## Focus Features (Growth Hub)

- Multiple **Facebook Pages** connect
- Instagram + Threads + LinkedIn + X + YouTube + Telegram + Discord
- Ek post → multiple channels ek saath
- Bulk CSV import
- Evergreen recycling + RSS auto-post
- Queue slots + calendar + analytics heatmap
- Teams + approvals + AI assistant

## License notice

- **Growth Hub (app/)** → MIT  
- **brightbean-studio, mixpost, postiz-app** → AGPL-3.0  
