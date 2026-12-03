import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Pool, PoolClient } from 'pg';
import {
  SAMPLE_SUPPLIERS,
  SAMPLE_MATERIALS,
  IMAGE_SAMPLE_HEADER,
  IMAGE_SAMPLE_ITEMS,
  INITIAL_PLANTS_AND_APPROVERS,
  SAMPLE_APPROVERS,
  INITIAL_USERS
} from '../src/data/masters';

export interface DbQueryResult<T = any> {
  rows: T[];
  rowCount: number;
  fields?: Array<{ name: string }>;
}

export interface DbClient {
  isPgPool: boolean;
  query<T = any>(sql: string, params?: any[]): Promise<DbQueryResult<T>>;
}

export class DatabaseNotConnectedError extends Error {
  status = 503;
  constructor(message = 'Preview only — database not connected. Database writes are disabled in preview mode.') {
    super(message);
  }
}

export const DEFAULT_PG_POOL_MAX = 15;

let pgPool: Pool | null = null;
let initPromise: Promise<void> | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function isAzureOrProductionRuntime(): boolean {
  const isAzure = Boolean(
    process.env.WEBSITE_SITE_NAME?.trim() ||
    process.env.WEBSITE_INSTANCE_ID?.trim() ||
    process.env.WEBSITE_HOSTNAME?.trim()
  );
  if (isAzure) {
    return true;
  }
  const isAiStudioCloudRunPreview = Boolean(process.env.K_SERVICE?.trim());
  if (process.env.NODE_ENV === 'production' && !isAiStudioCloudRunPreview) {
    return true;
  }
  return false;
}

export function getPgPoolMax(): number {
  const raw = process.env.PG_POOL_MAX?.trim();
  if (!raw) {
    return DEFAULT_PG_POOL_MAX;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_PG_POOL_MAX;
  }
  return parsed;
}

/**
 * Exact DATABASE_SSL precedence and parsing rules:
 * 1. Reads process.env.DATABASE_SSL (trimmed, lowercased):
 *    - "false" | "disable" | "0"          -> false (disables TLS)
 *    - "true"  | "require" | "1"          -> { rejectUnauthorized: false } (enables TLS without CA verification)
 *    - "verify-ca" | "verify-full" | "strict" -> { rejectUnauthorized: true, ca? } (enables strict TLS CA verification)
 *    - Any other non-empty string         -> throws a startup configuration error
 * 2. If DATABASE_SSL is unset or empty, checks process.env.PGSSLMODE with the same mapping.
 * 3. If both are unset/empty, inspects DATABASE_URL:
 *    - contains "sslmode=disable"         -> false
 *    - contains "sslmode=require" or "postgres.database.azure.com" -> { rejectUnauthorized: false }
 *    - otherwise                          -> undefined (uses pg driver default)
 */
export function getPoolSslConfig():
  | boolean
  | { rejectUnauthorized: boolean; ca?: string }
  | undefined {
  const rawDatabaseSsl = process.env.DATABASE_SSL?.trim().toLowerCase() || '';
  const rawPgSslMode = process.env.PGSSLMODE?.trim().toLowerCase() || '';
  const effectiveSetting = rawDatabaseSsl || rawPgSslMode;

  if (effectiveSetting) {
    if (['false', 'disable', '0'].includes(effectiveSetting)) {
      return false;
    }
    if (['true', 'require', '1'].includes(effectiveSetting)) {
      return { rejectUnauthorized: false };
    }
    if (['verify-ca', 'verify-full', 'strict'].includes(effectiveSetting)) {
      const rawCa = process.env.DATABASE_SSL_CA?.trim();
      const ca = rawCa ? rawCa.replace(/\\n/g, '\n') : '';
      return ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized: true };
    }
    throw new Error(
      `Unsupported DATABASE_SSL/PGSSLMODE value "${effectiveSetting}". Expected one of: true, false, require, disable, verify-ca, verify-full.`
    );
  }

  const dbUrl = (process.env.DATABASE_URL || '').toLowerCase();
  if (dbUrl.includes('sslmode=disable')) {
    return false;
  }
  if (dbUrl.includes('sslmode=require') || dbUrl.includes('postgres.database.azure.com')) {
    return { rejectUnauthorized: false };
  }
  return undefined;
}

function createPgPoolClientWrapper(client: PoolClient): DbClient {
  return {
    isPgPool: true,
    async query<T = any>(sql: string, params: any[] = []): Promise<DbQueryResult<T>> {
      const res = await client.query(sql, params);
      return {
        rows: res.rows as T[],
        rowCount: res.rowCount ?? res.rows.length,
        fields: res.fields?.map(f => ({ name: f.name }))
      };
    }
  };
}

function getPgPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new DatabaseNotConnectedError();
  }
  if (!pgPool) {
    pgPool = new Pool({
      connectionString,
      ssl: getPoolSslConfig(),
      max: getPgPoolMax(),
      idleTimeoutMillis: 30000
    });
  }
  return pgPool;
}

export async function dbQuery<T = any>(sql: string, params: any[] = []): Promise<DbQueryResult<T>> {
  if (!isDatabaseConfigured()) {
    throw new DatabaseNotConnectedError();
  }
  await ensureDatabaseReady();
  const pool = getPgPool();
  const res = await pool.query(sql, params);
  return {
    rows: res.rows as T[],
    rowCount: res.rowCount ?? res.rows.length,
    fields: res.fields?.map(f => ({ name: f.name }))
  };
}

export async function withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
  if (!isDatabaseConfigured()) {
    throw new DatabaseNotConnectedError();
  }
  await ensureDatabaseReady();
  const pool = getPgPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(createPgPoolClientWrapper(client));
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error('Rollback error:', rollbackErr);
    }
    throw err;
  } finally {
    client.release();
  }
}

async function runBootstrapAndMigrations(): Promise<void> {
  if (!isDatabaseConfigured()) {
    return;
  }

  const pool = getPgPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const tx = createPgPoolClientWrapper(client);

    // Prevent concurrent startup migration race across multiple worker processes
    await tx.query('SELECT pg_advisory_xact_lock(72839104)');

    await tx.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await tx.query(`
      CREATE TABLE IF NOT EXISTS suppliers (
        id TEXT,
        code TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        city TEXT NOT NULL DEFAULT ''
      )
    `);

    await tx.query(`
      CREATE TABLE IF NOT EXISTS materials (
        code TEXT PRIMARY KEY,
        description TEXT NOT NULL,
        uom TEXT NOT NULL,
        default_price DOUBLE PRECISION NOT NULL DEFAULT 0,
        default_gst DOUBLE PRECISION NOT NULL DEFAULT 18
      )
    `);

    await tx.query(`
      CREATE TABLE IF NOT EXISTS approvers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        plant_unit TEXT NOT NULL DEFAULT 'ALL',
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        active BOOLEAN NOT NULL DEFAULT TRUE
      )
    `);

    await tx.query(`
      CREATE TABLE IF NOT EXISTS plants (
        unit TEXT PRIMARY KEY,
        plant_head TEXT NOT NULL DEFAULT '',
        scm_head TEXT NOT NULL DEFAULT '',
        coo TEXT NOT NULL DEFAULT '',
        md TEXT NOT NULL DEFAULT ''
      )
    `);

    await tx.query(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL,
        assigned_plant TEXT NOT NULL DEFAULT 'ALL',
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await tx.query(`
      CREATE TABLE IF NOT EXISTS gate_entries (
        id TEXT PRIMARY KEY,
        plant TEXT NOT NULL,
        gate_entry_no TEXT NOT NULL,
        gate_entry_date TEXT NOT NULL,
        supplier_invoice_no TEXT NOT NULL DEFAULT '',
        invoice_date TEXT NOT NULL DEFAULT '',
        supplier_code TEXT NOT NULL DEFAULT '',
        supplier_name TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        vehicle_no TEXT NOT NULL DEFAULT '',
        approved_by TEXT NOT NULL DEFAULT '',
        entry_type TEXT NOT NULL DEFAULT 'Delivery Challan (Pending Invoice)',
        sap_gate_entry_no TEXT NOT NULL DEFAULT '',
        sap_status TEXT NOT NULL DEFAULT 'Pending SAP Entry',
        sap_posting_date TEXT NOT NULL DEFAULT '',
        sap_invoice_no TEXT NOT NULL DEFAULT '',
        sap_invoice_amt DOUBLE PRECISION NOT NULL DEFAULT 0,
        sap_remarks TEXT NOT NULL DEFAULT '',
        sap_matched_at TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'Submitted',
        grand_taxable DOUBLE PRECISION NOT NULL DEFAULT 0,
        grand_gst DOUBLE PRECISION NOT NULL DEFAULT 0,
        grand_invoice DOUBLE PRECISION NOT NULL DEFAULT 0,
        idempotency_key TEXT,
        needs_review BOOLEAN NOT NULL DEFAULT FALSE,
        review_reason TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await tx.query(`
      CREATE TABLE IF NOT EXISTS gate_entry_items (
        id TEXT PRIMARY KEY,
        gate_entry_id TEXT NOT NULL REFERENCES gate_entries(id) ON DELETE CASCADE,
        line_no INTEGER NOT NULL DEFAULT 1,
        material_code TEXT NOT NULL DEFAULT '',
        material_description TEXT NOT NULL,
        uom TEXT NOT NULL,
        unit_price DOUBLE PRECISION NOT NULL CHECK (unit_price >= 0),
        inv_qty DOUBLE PRECISION NOT NULL CHECK (inv_qty >= 0),
        taxable_amt DOUBLE PRECISION NOT NULL CHECK (taxable_amt >= 0),
        gst_percent DOUBLE PRECISION NOT NULL CHECK (gst_percent >= 0),
        total_gst_amt DOUBLE PRECISION NOT NULL CHECK (total_gst_amt >= 0),
        total_invoice_amt DOUBLE PRECISION NOT NULL CHECK (total_invoice_amt >= 0)
      )
    `);

    await tx.query(`
      CREATE TABLE IF NOT EXISTS gate_entry_counters (
        plant TEXT NOT NULL,
        entry_year INTEGER NOT NULL,
        last_seq BIGINT NOT NULL DEFAULT 0,
        PRIMARY KEY (plant, entry_year)
      )
    `);

    const alterStatements = [
      `ALTER TABLE gate_entries ADD COLUMN IF NOT EXISTS idempotency_key TEXT`,
      `ALTER TABLE gate_entries ADD COLUMN IF NOT EXISTS needs_review BOOLEAN NOT NULL DEFAULT FALSE`,
      `ALTER TABLE gate_entries ADD COLUMN IF NOT EXISTS review_reason TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE gate_entries ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
      `ALTER TABLE gate_entry_items ADD COLUMN IF NOT EXISTS line_no INTEGER NOT NULL DEFAULT 1`
    ];
    for (const stmt of alterStatements) {
      await tx.query(stmt);
    }

    await tx.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_gate_entries_no_unique
      ON gate_entries (gate_entry_no)
    `);
    await tx.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_gate_entries_idempotency_key
      ON gate_entries (idempotency_key)
      WHERE idempotency_key IS NOT NULL AND idempotency_key <> ''
    `);
    await tx.query(`
      CREATE INDEX IF NOT EXISTS idx_gate_entries_dup_lookup
      ON gate_entries (plant, LOWER(BTRIM(supplier_invoice_no)))
    `);
    await tx.query(`
      CREATE INDEX IF NOT EXISTS idx_gate_entry_items_entry_id
      ON gate_entry_items (gate_entry_id, line_no)
    `);

    await migrateLegacyJsonIfPresent(tx);
    await seedInitialDataIfEmpty(tx);
    await syncCountersFromGateEntries(tx);

    await tx.query(
      `INSERT INTO schema_migrations (id) VALUES ('001_postgres_gate_entry_numbering') ON CONFLICT (id) DO NOTHING`
    );

    await client.query('COMMIT');
    console.log('PostgreSQL database initialized and migrations applied.');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

async function migrateLegacyJsonIfPresent(tx: DbClient): Promise<void> {
  const legacyPath =
    process.env.LEGACY_DATA_PATH?.trim() || path.join(process.cwd(), '.data', 'db.json');
  if (!fs.existsSync(legacyPath)) {
    return;
  }

  let parsed: any;
  try {
    parsed = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
  } catch (err) {
    console.warn(`Could not parse legacy data file at ${legacyPath}:`, err);
    return;
  }

  if (!parsed || typeof parsed !== 'object') return;

  if (Array.isArray(parsed.suppliers)) {
    for (const s of parsed.suppliers) {
      if (!s?.code || !s?.name) continue;
      await tx.query(
        `INSERT INTO suppliers (id, code, name, city)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (code) DO NOTHING`,
        [s.id || `SUP-${s.code}`, String(s.code).trim(), String(s.name).trim(), s.city || '']
      );
    }
  }

  if (Array.isArray(parsed.materials)) {
    for (const m of parsed.materials) {
      if (!m?.code || !m?.description) continue;
      await tx.query(
        `INSERT INTO materials (code, description, uom, default_price, default_gst)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (code) DO NOTHING`,
        [
          String(m.code).trim(),
          String(m.description).trim(),
          String(m.uom || 'NOS').trim().toUpperCase(),
          Number(m.default_price ?? m.defaultUnitPrice ?? 0),
          Number(m.default_gst ?? m.defaultGstPercent ?? 18)
        ]
      );
    }
  }

  if (Array.isArray(parsed.approvers)) {
    for (const a of parsed.approvers) {
      if (!a?.id || !a?.name) continue;
      await tx.query(
        `INSERT INTO approvers (id, name, role, plant_unit, email, phone, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        [
          String(a.id),
          String(a.name),
          String(a.role || 'Approver'),
          a.plant_unit || a.plantUnit || 'ALL',
          a.email || '',
          a.phone || '',
          a.active !== false
        ]
      );
    }
  }

  if (Array.isArray(parsed.plants)) {
    for (const p of parsed.plants) {
      if (!p?.unit) continue;
      await tx.query(
        `INSERT INTO plants (unit, plant_head, scm_head, coo, md)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (unit) DO NOTHING`,
        [
          String(p.unit).trim(),
          p.plant_head || p.plantHead || '',
          p.scm_head || p.scmHead || '',
          p.coo || '',
          p.md || ''
        ]
      );
    }
  }

  if (Array.isArray(parsed.users)) {
    for (const u of parsed.users) {
      if (!u?.id || !u?.username) continue;
      await tx.query(
        `INSERT INTO users (id, username, password, full_name, email, role, assigned_plant, active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO NOTHING`,
        [
          String(u.id),
          String(u.username).trim(),
          String(u.password || crypto.randomBytes(16).toString('hex')),
          String(u.full_name || u.fullName || u.username),
          u.email || '',
          u.role || 'Plant User',
          u.assigned_plant || u.assignedPlant || 'ALL',
          u.active !== false,
          u.created_at || u.createdAt || new Date().toISOString()
        ]
      );
    }
  }

  if (Array.isArray(parsed.gate_entries)) {
    for (const e of parsed.gate_entries) {
      if (!e?.id || !e?.gate_entry_no) continue;
      await tx.query(
        `INSERT INTO gate_entries (
          id, plant, gate_entry_no, gate_entry_date, supplier_invoice_no, invoice_date,
          supplier_code, supplier_name, city, vehicle_no, approved_by, entry_type,
          sap_gate_entry_no, sap_status, sap_posting_date, sap_invoice_no, sap_invoice_amt,
          sap_remarks, sap_matched_at, status, grand_taxable, grand_gst, grand_invoice,
          idempotency_key, needs_review, review_reason, created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11, $12,
          $13, $14, $15, $16, $17,
          $18, $19, $20, $21, $22, $23,
          $24, $25, $26, $27, $28
        )
        ON CONFLICT (id) DO NOTHING`,
        [
          e.id,
          String(e.plant),
          String(e.gate_entry_no),
          String(e.gate_entry_date || ''),
          String(e.supplier_invoice_no || ''),
          String(e.invoice_date || ''),
          String(e.supplier_code || ''),
          String(e.supplier_name || ''),
          String(e.city || ''),
          String(e.vehicle_no || ''),
          String(e.approved_by || ''),
          String(e.entry_type || 'Delivery Challan (Pending Invoice)'),
          String(e.sap_gate_entry_no || ''),
          String(e.sap_status || 'Pending SAP Entry'),
          String(e.sap_posting_date || ''),
          String(e.sap_invoice_no || ''),
          Number(e.sap_invoice_amt || 0),
          String(e.sap_remarks || ''),
          String(e.sap_matched_at || ''),
          String(e.status || 'Submitted'),
          Number(e.grand_taxable || 0),
          Number(e.grand_gst || 0),
          Number(e.grand_invoice || 0),
          e.idempotency_key || null,
          Boolean(e.needs_review),
          String(e.review_reason || ''),
          e.created_at || new Date().toISOString(),
          e.updated_at || e.created_at || new Date().toISOString()
        ]
      );
    }
  }

  if (Array.isArray(parsed.gate_entry_items)) {
    let idx = 0;
    for (const item of parsed.gate_entry_items) {
      idx++;
      if (!item?.gate_entry_id || !item?.material_description) continue;
      await tx.query(
        `INSERT INTO gate_entry_items (
          id, gate_entry_id, line_no, material_code, material_description, uom,
          unit_price, inv_qty, taxable_amt, gst_percent, total_gst_amt, total_invoice_amt
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (id) DO NOTHING`,
        [
          item.id || `item-${crypto.randomUUID()}`,
          item.gate_entry_id,
          Number(item.line_no || idx),
          String(item.material_code || ''),
          String(item.material_description),
          String(item.uom || 'NOS'),
          Math.max(0, Number(item.unit_price || 0)),
          Math.max(0, Number(item.inv_qty || 0)),
          Math.max(0, Number(item.taxable_amt || 0)),
          Math.max(0, Number(item.gst_percent || 0)),
          Math.max(0, Number(item.total_gst_amt || 0)),
          Math.max(0, Number(item.total_invoice_amt || 0))
        ]
      );
    }
  }
}

export async function seedInitialDataIfEmpty(tx: DbClient): Promise<void> {
  const supCount = Number((await tx.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM suppliers')).rows[0]?.cnt || 0);
  if (supCount === 0) {
    for (const s of SAMPLE_SUPPLIERS) {
      await tx.query(
        `INSERT INTO suppliers (id, code, name, city) VALUES ($1, $2, $3, $4) ON CONFLICT (code) DO NOTHING`,
        [s.id || `SUP-${s.code}`, s.code, s.name, s.city || '']
      );
    }
  }

  const matCount = Number((await tx.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM materials')).rows[0]?.cnt || 0);
  if (matCount === 0) {
    for (const m of SAMPLE_MATERIALS) {
      await tx.query(
        `INSERT INTO materials (code, description, uom, default_price, default_gst) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (code) DO NOTHING`,
        [
          m.code,
          m.description,
          m.uom,
          m.defaultUnitPrice !== undefined ? m.defaultUnitPrice : 0,
          m.defaultGstPercent !== undefined ? m.defaultGstPercent : 18
        ]
      );
    }
  }

  const apprCount = Number((await tx.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM approvers')).rows[0]?.cnt || 0);
  if (apprCount === 0) {
    for (const a of SAMPLE_APPROVERS) {
      await tx.query(
        `INSERT INTO approvers (id, name, role, plant_unit, email, phone, active) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
        [
          a.id,
          a.name,
          a.role,
          a.plantUnit || 'ALL',
          a.email || '',
          a.phone || '',
          a.active !== undefined ? a.active : true
        ]
      );
    }
  }

  const plantCount = Number((await tx.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM plants')).rows[0]?.cnt || 0);
  if (plantCount === 0) {
    for (const p of INITIAL_PLANTS_AND_APPROVERS) {
      await tx.query(
        `INSERT INTO plants (unit, plant_head, scm_head, coo, md) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (unit) DO NOTHING`,
        [p.unit, p.plantHead, p.scmHead, p.coo, p.md]
      );
    }
  }

  const userCount = Number((await tx.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM users')).rows[0]?.cnt || 0);
  if (userCount === 0) {
    for (const u of INITIAL_USERS) {
      await tx.query(
        `INSERT INTO users (id, username, password, full_name, email, role, assigned_plant, active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO NOTHING`,
        [
          u.id,
          u.username,
          u.password || crypto.randomBytes(16).toString('hex'),
          u.fullName,
          u.email,
          u.role,
          u.assignedPlant,
          u.active,
          new Date().toISOString()
        ]
      );
    }
  }

  if (process.env.SKIP_SAMPLE_SEED !== 'true') {
    const geCount = Number((await tx.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM gate_entries')).rows[0]?.cnt || 0);
    if (geCount === 0) {
      await seedHistoricalSamples(tx);
    }
  }
}

async function seedHistoricalSamples(tx: DbClient): Promise<void> {
  const geId = 'GE-1005-20260810-001';
  const header = IMAGE_SAMPLE_HEADER;
  const items = IMAGE_SAMPLE_ITEMS;

  const grandTaxable = items.reduce((sum, item) => sum + item.taxableAmt, 0);
  const grandGst = items.reduce((sum, item) => sum + item.totalGstAmt, 0);
  const grandTotal = items.reduce((sum, item) => sum + item.totalInvoiceAmt, 0);

  await tx.query(
    `INSERT INTO gate_entries (
      id, plant, gate_entry_no, gate_entry_date, supplier_invoice_no, invoice_date,
      supplier_code, supplier_name, city, vehicle_no, approved_by, entry_type,
      sap_gate_entry_no, sap_status, sap_posting_date, sap_invoice_no, sap_invoice_amt,
      sap_remarks, sap_matched_at, status, grand_taxable, grand_gst, grand_invoice,
      created_at, updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10, $11, $12,
      $13, $14, $15, $16, $17,
      $18, $19, $20, $21, $22, $23,
      $24, $25
    ) ON CONFLICT (id) DO NOTHING`,
    [
      geId,
      header.plant,
      header.gateEntryNo,
      header.gateEntryDate,
      header.supplierInvoiceNo,
      header.invoiceDate,
      header.supplierCode,
      header.supplierName,
      header.city || 'Manesar',
      header.vehicleNo,
      header.approvedBy,
      'Delivery Challan (Pending Invoice)',
      '',
      'Pending SAP Entry',
      '',
      '',
      0,
      'Challan Inward - Awaiting formal invoice in SAP',
      '',
      'Submitted',
      grandTaxable,
      grandGst,
      grandTotal,
      new Date().toISOString(),
      new Date().toISOString()
    ]
  );

  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    await tx.query(
      `INSERT INTO gate_entry_items (
        id, gate_entry_id, line_no, material_code, material_description, uom,
        unit_price, inv_qty, taxable_amt, gst_percent, total_gst_amt, total_invoice_amt
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (id) DO NOTHING`,
      [
        `item-${geId}-${index + 1}`,
        geId,
        index + 1,
        item.materialCode,
        item.materialDescription,
        item.uom,
        item.unitPrice,
        item.invQty,
        item.taxableAmt,
        item.gstPercent,
        item.totalGstAmt,
        item.totalInvoiceAmt
      ]
    );
  }

  const geId2 = 'GE-1001-20260813-002';
  const yesterday = new Date(Date.now() - 86400000).toISOString();
  await tx.query(
    `INSERT INTO gate_entries (
      id, plant, gate_entry_no, gate_entry_date, supplier_invoice_no, invoice_date,
      supplier_code, supplier_name, city, vehicle_no, approved_by, entry_type,
      sap_gate_entry_no, sap_status, sap_posting_date, sap_invoice_no, sap_invoice_amt,
      sap_remarks, sap_matched_at, status, grand_taxable, grand_gst, grand_invoice,
      created_at, updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10, $11, $12,
      $13, $14, $15, $16, $17,
      $18, $19, $20, $21, $22, $23,
      $24, $25
    ) ON CONFLICT (id) DO NOTHING`,
    [
      geId2,
      '1001',
      'GE/2026-27/001380',
      '2026-08-13',
      'CH-2026/8941',
      '2026-08-12',
      '1000000527',
      'Precision Auto Components Ltd',
      'Gurugram',
      'HR55AJ2910',
      'Mr. Narendra Kumar (Plant Head)',
      'Delivery Challan (Pending Invoice)',
      '5000291824',
      'Matched with SAP',
      '2026-08-13',
      'CH-2026/8941',
      145200.0,
      'Auto-matched via SAP Uploader',
      new Date().toISOString(),
      'Submitted',
      123050.85,
      22149.15,
      145200.0,
      yesterday,
      yesterday
    ]
  );

  await tx.query(
    `INSERT INTO gate_entry_items (
      id, gate_entry_id, line_no, material_code, material_description, uom,
      unit_price, inv_qty, taxable_amt, gst_percent, total_gst_amt, total_invoice_amt
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    ON CONFLICT (id) DO NOTHING`,
    [
      `item-${geId2}-1`,
      geId2,
      1,
      'MAT-STEEL-SHEET-02',
      'CRCA STEEL SHEET 1.2MM GRADE IS513',
      'KG',
      88.5,
      1390.4,
      123050.85,
      18,
      22149.15,
      145200.0
    ]
  );
}

export async function syncCountersFromGateEntries(tx: DbClient): Promise<void> {
  const existing = await tx.query<{ gate_entry_no: string }>('SELECT gate_entry_no FROM gate_entries');
  const maxByPlantYear = new Map<string, { plant: string; year: number; seq: number }>();

  const pattern = /^GE-([A-Za-z0-9]+)-(\d{4})-(\d+)$/;
  for (const row of existing.rows) {
    const match = pattern.exec(String(row.gate_entry_no || '').trim());
    if (!match) continue;
    const plant = match[1];
    const year = Number(match[2]);
    const seq = Number(match[3]);
    if (!Number.isFinite(year) || !Number.isFinite(seq)) continue;
    const key = `${plant}::${year}`;
    const prev = maxByPlantYear.get(key);
    if (!prev || seq > prev.seq) {
      maxByPlantYear.set(key, { plant, year, seq });
    }
  }

  for (const { plant, year, seq } of maxByPlantYear.values()) {
    await tx.query(
      `INSERT INTO gate_entry_counters (plant, entry_year, last_seq)
       VALUES ($1, $2, $3)
       ON CONFLICT (plant, entry_year)
       DO UPDATE SET last_seq = GREATEST(gate_entry_counters.last_seq, EXCLUDED.last_seq)`,
      [plant, year, seq]
    );
  }
}

export function getPreviewSampleBundle() {
  const suppliers = SAMPLE_SUPPLIERS.map(s => ({
    id: s.id || `SUP-${s.code}`,
    code: s.code,
    name: s.name,
    city: s.city || ''
  }));

  const materials = SAMPLE_MATERIALS.map(m => ({
    code: m.code,
    description: m.description,
    uom: m.uom,
    defaultUnitPrice: m.defaultUnitPrice ?? 0,
    defaultGstPercent: m.defaultGstPercent ?? 18
  }));

  const approvers = SAMPLE_APPROVERS.map(a => ({
    id: a.id,
    name: a.name,
    role: a.role,
    plantUnit: a.plantUnit || 'ALL',
    email: a.email || '',
    phone: a.phone || '',
    active: a.active !== false
  }));

  const plants = INITIAL_PLANTS_AND_APPROVERS.map(p => ({ ...p }));

  const users = INITIAL_USERS.map(({ password: _pwd, ...rest }) => ({
    ...rest,
    createdAt: new Date().toISOString()
  }));

  const grandTaxable1 = IMAGE_SAMPLE_ITEMS.reduce((sum, item) => sum + item.taxableAmt, 0);
  const grandGst1 = IMAGE_SAMPLE_ITEMS.reduce((sum, item) => sum + item.totalGstAmt, 0);
  const grandInvoice1 = IMAGE_SAMPLE_ITEMS.reduce((sum, item) => sum + item.totalInvoiceAmt, 0);

  const gateEntries = [
    {
      id: 'GE-1005-20260810-001',
      plant: IMAGE_SAMPLE_HEADER.plant,
      gateEntryNo: IMAGE_SAMPLE_HEADER.gateEntryNo,
      gateEntryDate: IMAGE_SAMPLE_HEADER.gateEntryDate,
      supplierInvoiceNo: IMAGE_SAMPLE_HEADER.supplierInvoiceNo,
      invoiceDate: IMAGE_SAMPLE_HEADER.invoiceDate,
      supplierCode: IMAGE_SAMPLE_HEADER.supplierCode,
      supplierName: IMAGE_SAMPLE_HEADER.supplierName,
      city: IMAGE_SAMPLE_HEADER.city || 'Manesar',
      vehicleNo: IMAGE_SAMPLE_HEADER.vehicleNo,
      approvedBy: IMAGE_SAMPLE_HEADER.approvedBy,
      entryType: 'Delivery Challan (Pending Invoice)',
      sapGateEntryNo: '',
      sapStatus: 'Pending SAP Entry',
      sapPostingDate: '',
      sapInvoiceNo: '',
      sapInvoiceAmt: 0,
      sapRemarks: 'Challan Inward - Awaiting formal invoice in SAP',
      sapMatchedAt: '',
      status: 'Submitted',
      grandTaxableAmt: grandTaxable1,
      grandGstAmt: grandGst1,
      grandInvoiceAmt: grandInvoice1,
      needsReview: false,
      reviewReason: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      items: IMAGE_SAMPLE_ITEMS
    },
    {
      id: 'GE-1001-20260813-002',
      plant: '1001',
      gateEntryNo: 'GE/2026-27/001380',
      gateEntryDate: '2026-08-13',
      supplierInvoiceNo: 'CH-2026/8941',
      invoiceDate: '2026-08-12',
      supplierCode: '1000000527',
      supplierName: 'Precision Auto Components Ltd',
      city: 'Gurugram',
      vehicleNo: 'HR55AJ2910',
      approvedBy: 'Mr. Narendra Kumar (Plant Head)',
      entryType: 'Delivery Challan (Pending Invoice)',
      sapGateEntryNo: '5000291824',
      sapStatus: 'Matched with SAP',
      sapPostingDate: '2026-08-13',
      sapInvoiceNo: 'CH-2026/8941',
      sapInvoiceAmt: 145200.0,
      sapRemarks: 'Auto-matched via SAP Uploader',
      sapMatchedAt: new Date().toISOString(),
      status: 'Submitted',
      grandTaxableAmt: 123050.85,
      grandGstAmt: 22149.15,
      grandInvoiceAmt: 145200.0,
      needsReview: false,
      reviewReason: '',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      updatedAt: new Date(Date.now() - 86400000).toISOString(),
      items: [
        {
          id: 'item-GE-1001-20260813-002-1',
          materialCode: 'MAT-STEEL-SHEET-02',
          materialDescription: 'CRCA STEEL SHEET 1.2MM GRADE IS513',
          uom: 'KG',
          unitPrice: 88.5,
          invQty: 1390.4,
          taxableAmt: 123050.85,
          gstPercent: 18,
          totalGstAmt: 22149.15,
          totalInvoiceAmt: 145200.0
        }
      ]
    }
  ];

  return { suppliers, materials, approvers, plants, users, gateEntries };
}

export async function ensureDatabaseReady(): Promise<void> {
  if (!isDatabaseConfigured()) {
    return;
  }
  if (!initPromise) {
    initPromise = runBootstrapAndMigrations().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}

export async function resetDatabaseForTesting(): Promise<void> {
  if (!isDatabaseConfigured()) {
    throw new DatabaseNotConnectedError();
  }
  await withTransaction(async (tx) => {
    await tx.query('DROP TABLE IF EXISTS gate_entry_items');
    await tx.query('DROP TABLE IF EXISTS gate_entries');
    await tx.query('DROP TABLE IF EXISTS gate_entry_counters');
    await tx.query('DROP TABLE IF EXISTS suppliers');
    await tx.query('DROP TABLE IF EXISTS materials');
    await tx.query('DROP TABLE IF EXISTS approvers');
    await tx.query('DROP TABLE IF EXISTS plants');
    await tx.query('DROP TABLE IF EXISTS users');
    await tx.query('DROP TABLE IF EXISTS schema_migrations');
  });
  initPromise = null;
  await ensureDatabaseReady();
}

export async function closeDatabase(): Promise<void> {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  initPromise = null;
}
