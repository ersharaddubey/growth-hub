# MongoDB-only migration

MySQL, MariaDB and SQLite support have been **removed**. The app uses the official `mongodb` Node driver only.

## What was changed (foundation)

| Area | Change |
|------|--------|
| `package.json` | Removed `kysely`, `mysql2`. Added `mongodb`. |
| `src/lib/config.ts` | `DbConfig` is MongoDB URI only (`MONGODB_URI` / `DATABASE_URL`). |
| `src/lib/db/index.ts` | Mongo client, typed `Collections`, `nextId()`, `getDb()`. |
| `src/lib/db/types.ts` | Document types for all collections. |
| `src/lib/db/indexes.ts` | Indexes created on first connect. |
| `src/lib/db/schema.ts` | Compatibility re-exports (no Kysely tables). |
| `src/lib/db/bootstrap.ts` | Admin bootstrap via Mongo. |
| `src/lib/db/sqlite.ts` | **Deleted** |
| `src/lib/db/migrations.ts` | **Deleted** (indexes replace SQL migrations) |
| `src/lib/auth/session.ts` | Session CRUD on Mongo. |
| `src/lib/settings.ts` | Settings read/write on Mongo. |
| `src/app/install/*` | Installer asks for MongoDB URI only. |
| `docker-compose.yml` | `mongo:7` instead of MySQL. |
| `.env.example` | Mongo-only vars. |

## Env

```bash
MONGODB_URI=mongodb://127.0.0.1:27017/growth-hub
# or
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/growth-hub
```

Optional: `DB_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `APP_INSTALLED=true`.

## Status

All application database queries use the MongoDB driver. The obsolete SQL-based demo seed hook was removed; demo sample data is not part of the MongoDB bootstrap.

Multi-document changes that used SQL transactions now run as separate writes.

## IDs

Numeric auto-increment `id` fields are preserved via the `counters` collection and `nextId(collections, "users")` so existing app types (`user_id: number`, etc.) stay valid.
