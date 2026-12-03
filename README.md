# NTF India Pvt. Ltd. — Material Gate Entry & Inward Management Portal

Enterprise material gate entry, plant-wise numbering (`GE-{plant}-{year}-NNNNNN`), draft management, and SAP reconciliation portal built with React, Express, and PostgreSQL (`pg`).

## Database Configuration & Runtime Modes

The private PostgreSQL server is accessed from Azure App Service (`ntf-gate-entry`) via environment variables (never hard-coded in source).

### `DATABASE_URL` Behavior (Azure Production vs. Preview)

- **When `DATABASE_URL` is set**: Connects strictly to PostgreSQL via `pg.Pool`, acquires a PostgreSQL advisory lock (`pg_advisory_xact_lock(72839104)`), runs schema migrations (`gate_entries`, `gate_entry_items`, `gate_entry_counters`, master tables, and legacy JSON migration if present), and persists all writes atomically. If PostgreSQL cannot be reached or SSL configuration is invalid, startup fails immediately without falling back to in-memory or temporary storage.
- **In Azure / production mode when `DATABASE_URL` is missing**: Detected via `isAzureOrProductionRuntime()` (`WEBSITE_SITE_NAME`, `WEBSITE_INSTANCE_ID`, or `WEBSITE_HOSTNAME` set, or `NODE_ENV=production` outside AI Studio Cloud Run preview). Startup throws a clear error (`Missing required DATABASE_URL environment variable in Azure/production mode...`) and exits non-zero; it **never** falls back to in-memory or temporary storage.
- **In AI Studio preview mode when `DATABASE_URL` is missing**: Opens in **read-only preview mode** with static sample data, renders a **"Preview only — database not connected"** banner, and disables all database writes (UI controls disabled and write endpoints return HTTP `503`) without requesting PostgreSQL settings.

### How `DATABASE_SSL` and `DATABASE_SSL_CA` Are Read (`getPoolSslConfig()` in `server/db.ts`)

`server/db.ts` configures the `pg.Pool` `ssl` option in this exact order:

1. **Explicit `DATABASE_SSL` or `PGSSLMODE` override**:
   - Reads `process.env.DATABASE_SSL` (trimmed and lowercased); if unset or empty, falls back to `process.env.PGSSLMODE` (trimmed and lowercased).
   - Maps the value as follows:
     - `"false"`, `"disable"`, or `"0"` → `ssl: false` (disables TLS).
     - `"true"`, `"require"`, or `"1"` → `ssl: { rejectUnauthorized: false }` (TLS enabled without CA verification).
     - `"verify-ca"`, `"verify-full"`, or `"strict"` → `ssl: { rejectUnauthorized: true }` and **reads `process.env.DATABASE_SSL_CA`**:
       - `DATABASE_SSL_CA` is trimmed and literal `\n` escape sequences are converted to actual newlines (`rawCa.replace(/\\n/g, '\n')`) so single-line Azure App Settings PEM strings work cleanly.
       - If non-empty after trimming, passes `{ rejectUnauthorized: true, ca }`; if unset/empty, passes `{ rejectUnauthorized: true }` using Node's default CA store.
     - Any other non-empty string → throws a startup configuration error (`Unsupported DATABASE_SSL/PGSSLMODE value`).
2. **Automatic `DATABASE_URL` inspection (only when both `DATABASE_SSL` and `PGSSLMODE` are unset/empty)**:
   - Lowercases `process.env.DATABASE_URL`:
     - Contains `"sslmode=disable"` → `ssl: false`.
     - Contains `"sslmode=require"` or `"postgres.database.azure.com"` → `ssl: { rejectUnauthorized: false }`.
     - Otherwise → `ssl: undefined` (uses the `pg` driver default).

### Connection Pool & Other Environment Variables

- `PG_POOL_MAX`: Maximum PostgreSQL pool connections, resolved via `getPgPoolMax()` in `server/db.ts`. Defaults to `15` (`DEFAULT_PG_POOL_MAX`) whenever `PG_POOL_MAX` is unset, empty, non-numeric, or `<= 0`.
- `PORT`: HTTP server port (defaults to `3000`).
- `SKIP_SAMPLE_SEED`: Set to `"true"` to skip seeding sample gate entries when initializing an empty database.
- `LEGACY_DATA_PATH`: Optional path to a legacy JSON store to migrate on startup (defaults to `.data/db.json`).
