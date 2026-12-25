# Growth Hub — Central Control

Ye file **growth-hub** ka central control point hai.  
Isme 4 open-source social media tools ek saath manage hote hain.

| Folder | Source Repo | Stack | License |
|--------|-------------|-------|---------|
| `packages/brightbean-studio` | [brightbeanxyz/brightbean-studio](https://github.com/brightbeanxyz/brightbean-studio) | Python / Django | AGPL-3.0 |
| `packages/mixpost` | [inovector/mixpost](https://github.com/inovector/mixpost) | PHP / Laravel + Vue | AGPL-3.0 |
| `packages/postiz-app` | [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) | Next.js + NestJS (monorepo) | AGPL-3.0 |
| `packages/queuezen` | [epifive/queuezen](https://github.com/epifive/queuezen) | Next.js 16 | MIT |

> **Note:** Existing `app/` folder growth-hub ka original Queuezen code hai.  
> Naya structure `packages/` ke under hai taaki sab tools alag-alag rahein aur central se handle ho sakein.

## Quick start (central)

```bash
# 1. Submodules / packages pull karo
./manage.sh init

# 2. Status dekho
./manage.sh status

# 3. Kisi ek tool ko start karo
./manage.sh start queuezen
./manage.sh start brightbean-studio
./manage.sh start mixpost
./manage.sh start postiz-app
```

## Structure

```
growth-hub/
├── HUB.md                 ← ye file (central docs)
├── manage.sh              ← central CLI
├── .gitmodules            ← submodule links
├── packages/
│   ├── brightbean-studio/
│   ├── mixpost/
│   ├── postiz-app/
│   └── queuezen/
├── app/                   ← existing Queuezen app (legacy location)
├── documentation/
└── marketing/
```

## Commands (`manage.sh`)

| Command | Kya karta hai |
|---------|---------------|
| `./manage.sh init` | Sab packages/submodules clone/update |
| `./manage.sh status` | Har package ka status |
| `./manage.sh start <name>` | Us tool ka local dev server |
| `./manage.sh update` | Sab packages latest pull |
| `./manage.sh list` | Available tools list |

## License notice

- **queuezen** → MIT  
- **brightbean-studio, mixpost, postiz-app** → AGPL-3.0  

AGPL tools ko network pe serve karte waqt source availability rules follow karein.
