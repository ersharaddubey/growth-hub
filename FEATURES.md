# Growth Hub — Feature Roadmap & Multi-Account Plan

## Current Status (Official APIs only)

| Platform              | Support          | Notes |
|-----------------------|------------------|-------|
| Facebook **Pages**    | Full             | Multiple Pages supported |
| Instagram             | Full             | Facebook Login / Instagram Login |
| Threads               | Full             | |
| X (Twitter)           | Full             | |
| LinkedIn Profiles     | Full             | |
| YouTube / Shorts      | Full             | |
| Telegram              | Channels/Groups  | High reach in India |
| Discord               | Webhooks         | |
| Bluesky / Mastodon    | Full             | |
| Facebook **Groups**   | ❌ Not possible  | Meta removed Groups API in 2024 |
| Personal FB Profiles  | ❌ Not possible  | API restriction |

---

## A. Branding Cleanup (Queuezen → Growth Hub)

**Status:** Mostly done (batch 1 complete)

- [x] `app/package.json` name → `growth-hub`
- [x] Main README + HUB.md updated
- [x] `app/ecosystem.config.cjs` → growth-hub / growth-hub-worker
- [x] `app/scripts/worker.mjs` (comments + header)
- [x] `app/scripts/diagnose-network.mjs`
- [x] `MONGODB_MIGRATION.md` (db name example)
- [ ] Remaining internal log prefixes `[queuezen]` in some `src/lib/*` files
- [ ] Setup-guide / error messages that mention Queuezen
- [ ] Language packs (if any leftover strings)

**Goal:** Zero visible "Queuezen" in UI, docs, logs and process names.

---

## B. Multi-Channel + Page Groups Feature

### Goal
Ek click me multiple Facebook Pages + Instagram + Threads + Telegram pe post karna easy banana.

### Design

#### 1. Channel Groups (recommended)
- User can create named groups, e.g.:
  - `All FB Pages`
  - `Main Brand` (Page + IG + Threads)
  - `Telegram Only`
- In Composer: select a Group → all channels inside get selected
- Groups are per-workspace

#### 2. Quick Select buttons in Composer
- `Select all Facebook Pages`
- `Select all Instagram`
- `Select all connected`
- `Clear selection`

#### 3. Per-channel overrides (already exists, improve UI)
- Same post, different caption / first comment per channel
- Show only selected channels in the override panel

#### 4. Bulk Post flow
1. Write once
2. Choose Group or multi-select
3. Optional: set different first comments
4. Schedule or Post Now

### Data model sketch
```ts
// channel_groups collection
{
  workspaceId: ObjectId,
  name: string,          // "All FB Pages"
  channelIds: ObjectId[],
  createdAt, updatedAt
}
```

### UI locations
- Channels page → "Create Group" button
- Composer → Group dropdown + quick select chips
- Calendar / Queue → filter by Group

---

## C. Maximum Reach Strategy

### Recommended Setup
1. 3–5 Facebook Pages (niche variations)
2. Each Page linked with Instagram
3. 1–2 Telegram channels
4. Threads + optionally LinkedIn / YouTube Shorts
5. Heavy on **Reels + carousels + value posts**
6. Evergreen recycling of top posts
7. Best-time heatmap for scheduling

### Priority Development Order
1. Branding cleanup (A) — in progress
2. Channel Groups + Composer multi-select (B)
3. Better Bulk CSV + templates
4. First-comment automation (hashtags/links)
5. Telegram-first improvements
6. Analytics: top Pages / best performing content

---

## What will NOT be added

- Facebook Groups bulk posting (API removed by Meta)
- Browser automation / scraping (ToS risk + ban risk)
- Personal profile posting

---

## Next concrete tasks

- [x] Branding batch 1 (worker, diagnose, ecosystem, Mongo docs)
- [x] Finish remaining internal `[queuezen]` log strings
- [x] Add `channel_groups` model + CRUD
- [x] Composer: Group selector + per-network quick select
- [x] CSV import: group names, first-comment fallback, templates
- [ ] **Finish the MongoDB migration** (many files still call Kysely; the app does not build)
- [ ] Filter Calendar / Queue by group
