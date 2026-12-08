import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import {
  isDatabaseConfigured,
  isAzureOrProductionRuntime,
  getPreviewSampleBundle,
  DatabaseNotConnectedError,
  dbQuery,
  withTransaction,
  ensureDatabaseReady,
  resetDatabaseForTesting,
  closeDatabase,
  DbClient
} from './server/db';
import { INITIAL_USERS } from './src/data/masters';

const app = express();

function resolveListenPort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const cliPort = Number(process.argv[portFlagIdx + 1]);
    if (Number.isInteger(cliPort) && cliPort > 0) return cliPort;
  }
  const eqArg = process.argv.find(a => a.startsWith('--port='));
  if (eqArg) {
    const cliPort = Number(eqArg.split('=')[1]);
    if (Number.isInteger(cliPort) && cliPort > 0) return cliPort;
  }
  return Number(process.env.PORT) || 3000;
}

const PORT = resolveListenPort();

app.use(express.json({ limit: '10mb' }));

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function requireDatabaseForWrite(res: express.Response): boolean {
  if (!isDatabaseConfigured()) {
    res.status(503).json({
      error: 'Preview only — database not connected. Database writes are disabled in preview mode.',
      previewOnly: true
    });
    return false;
  }
  return true;
}

const SCRYPT_PREFIX = 'scrypt$';

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${SCRYPT_PREFIX}${salt}$${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  if (!password || !stored) return false;
  if (stored.startsWith(SCRYPT_PREFIX)) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (expectedBuf.length === 0) return false;
    const derivedBuf = crypto.scryptSync(password, salt, expectedBuf.length);
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  }
  const a = Buffer.from(password, 'utf8');
  const b = Buffer.from(stored, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function mapGateEntryRow(e: any, items: any[]) {
  return {
    id: e.id,
    plant: e.plant,
    gateEntryNo: e.gate_entry_no,
    gateEntryDate: e.gate_entry_date,
    supplierInvoiceNo: e.supplier_invoice_no,
    invoiceDate: e.invoice_date,
    supplierCode: e.supplier_code || '',
    supplierName: e.supplier_name,
    city: e.city || '',
    vehicleNo: e.vehicle_no || '',
    approvedBy: e.approved_by || '',
    entryType: e.entry_type || 'Delivery Challan (Pending Invoice)',
    sapGateEntryNo: e.sap_gate_entry_no || '',
    sapStatus: e.sap_status || 'Pending SAP Entry',
    sapPostingDate: e.sap_posting_date || '',
    sapInvoiceNo: e.sap_invoice_no || '',
    sapInvoiceAmt: Number(e.sap_invoice_amt || 0),
    sapRemarks: e.sap_remarks || '',
    sapMatchedAt: e.sap_matched_at || '',
    status: e.status || 'Submitted',
    grandTaxableAmt: Number(e.grand_taxable || 0),
    grandGstAmt: Number(e.grand_gst || 0),
    grandInvoiceAmt: Number(e.grand_invoice || 0),
    needsReview: Boolean(e.needs_review),
    reviewReason: e.review_reason || '',
    createdAt: e.created_at instanceof Date ? e.created_at.toISOString() : String(e.created_at || ''),
    updatedAt: e.updated_at instanceof Date ? e.updated_at.toISOString() : String(e.updated_at || ''),
    items: items.map((i: any) => ({
      id: i.id,
      materialCode: i.material_code || '',
      materialDescription: i.material_description,
      uom: i.uom,
      unitPrice: Number(i.unit_price),
      invQty: Number(i.inv_qty),
      taxableAmt: Number(i.taxable_amt),
      gstPercent: Number(i.gst_percent),
      totalGstAmt: Number(i.total_gst_amt),
      totalInvoiceAmt: Number(i.total_invoice_amt)
    }))
  };
}

function resolveEntryYear(gateEntryDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((gateEntryDate || '').trim());
  if (match) {
    const parsedYear = Number(match[1]);
    if (Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100) {
      return parsedYear;
    }
  }
  return new Date().getUTCFullYear();
}

function formatGateEntryNumber(plant: string, year: number, seq: number): string {
  return `GE-${plant}-${year}-${String(seq).padStart(6, '0')}`;
}

interface NormalizedLineItem {
  id: string;
  lineNo: number;
  materialCode: string;
  materialDescription: string;
  uom: string;
  unitPrice: number;
  invQty: number;
  taxableAmt: number;
  gstPercent: number;
  totalGstAmt: number;
  totalInvoiceAmt: number;
}

function validateAndNormalizeItems(rawItems: any, status: 'Submitted' | 'Draft'): NormalizedLineItem[] {
  if (!Array.isArray(rawItems)) {
    throw new HttpError(400, 'Material line items must be an array.');
  }

  const normalized: NormalizedLineItem[] = [];

  for (let idx = 0; idx < rawItems.length; idx++) {
    const raw = rawItems[idx];
    if (!raw || typeof raw !== 'object') {
      throw new HttpError(400, `Invalid material line item at row #${idx + 1}.`);
    }

    const materialCode = String(raw.materialCode || '').trim();
    const materialDescription = String(raw.materialDescription || '').trim();
    const uom = String(raw.uom || 'NOS').trim().toUpperCase() || 'NOS';
    const unitPrice = Number(raw.unitPrice ?? 0);
    const invQty = Number(raw.invQty ?? 0);
    const gstPercent = Number(raw.gstPercent ?? 18);

    if (!Number.isFinite(unitPrice) || !Number.isFinite(invQty) || !Number.isFinite(gstPercent)) {
      throw new HttpError(400, `Numeric fields must be valid numbers for line item #${idx + 1}.`);
    }
    if (unitPrice < 0 || invQty < 0 || gstPercent < 0) {
      throw new HttpError(400, `Unit price, quantity, and GST% cannot be negative on line item #${idx + 1}.`);
    }

    const isBlankDraftRow =
      status === 'Draft' &&
      !materialCode &&
      !materialDescription &&
      unitPrice === 0 &&
      invQty === 0;

    if (isBlankDraftRow) {
      continue;
    }

    if (!materialDescription) {
      throw new HttpError(400, `Material Description is mandatory for line item #${idx + 1}.`);
    }

    if (status === 'Submitted') {
      if (invQty <= 0) {
        throw new HttpError(400, `Invoice Quantity must be greater than zero for line item #${idx + 1}.`);
      }
      if (unitPrice <= 0) {
        throw new HttpError(400, `Unit Price must be greater than zero for line item #${idx + 1}.`);
      }
    }

    const taxableAmt = Number((unitPrice * invQty).toFixed(2));
    const totalGstAmt = Number((taxableAmt * (gstPercent / 100)).toFixed(2));
    const totalInvoiceAmt = Number((taxableAmt + totalGstAmt).toFixed(2));

    normalized.push({
      id: `item-${crypto.randomUUID()}`, // Always generated server-side
      lineNo: normalized.length + 1,
      materialCode,
      materialDescription,
      uom,
      unitPrice,
      invQty,
      taxableAmt,
      gstPercent,
      totalGstAmt,
      totalInvoiceAmt
    });
  }

  if (status === 'Submitted' && normalized.length === 0) {
    throw new HttpError(400, 'At least one valid material line item is required.');
  }

  return normalized;
}

async function fetchFullGateEntry(tx: DbClient, entryId: string) {
  const entryRes = await tx.query('SELECT * FROM gate_entries WHERE id = $1', [entryId]);
  if (entryRes.rows.length === 0) return null;
  const itemsRes = await tx.query(
    'SELECT * FROM gate_entry_items WHERE gate_entry_id = $1 ORDER BY line_no ASC, id ASC',
    [entryId]
  );
  return mapGateEntryRow(entryRes.rows[0], itemsRes.rows);
}

async function findMatchingReferences(
  tx: DbClient,
  plant: string,
  supplierCode: string,
  supplierName: string,
  supplierInvoiceNo: string,
  excludeId: string
): Promise<{ needsReview: boolean; reviewReason: string }> {
  const trimmedInv = supplierInvoiceNo.trim();
  const trimmedSupplierCode = supplierCode.trim();
  const trimmedSupplierName = supplierName.trim();

  if (!trimmedInv || (!trimmedSupplierCode && !trimmedSupplierName)) {
    return { needsReview: false, reviewReason: '' };
  }

  const dupRes = await tx.query<{ gate_entry_no: string; status: string }>(
    `SELECT gate_entry_no, status
     FROM gate_entries
     WHERE id <> $1
       AND plant = $2
       AND LOWER(BTRIM(supplier_invoice_no)) = LOWER(BTRIM($3))
       AND (
         ($4 <> '' AND supplier_code <> '' AND LOWER(BTRIM(supplier_code)) = LOWER(BTRIM($4)))
         OR ($5 <> '' AND LOWER(BTRIM(supplier_name)) = LOWER(BTRIM($5)))
       )
     ORDER BY created_at ASC`,
    [excludeId, plant, trimmedInv, trimmedSupplierCode, trimmedSupplierName]
  );

  if (dupRes.rows.length === 0) {
    return { needsReview: false, reviewReason: '' };
  }

  const matchingRefs = dupRes.rows.map(r => r.gate_entry_no).join(', ');
  return {
    needsReview: true,
    reviewReason: `Duplicate reference for Plant ${plant}, Supplier "${trimmedSupplierName || trimmedSupplierCode}", Challan/Invoice "${trimmedInv}" (matches ${matchingRefs})`
  };
}

async function handleSaveGateEntry(req: express.Request, res: express.Response, explicitId?: string) {
  if (!requireDatabaseForWrite(res)) return;
  try {
    const record = req.body || {};
    const rawIdempotencyKey =
      req.get('Idempotency-Key') || record.idempotencyKey || record.clientRequestId || '';
    const idempotencyKey = typeof rawIdempotencyKey === 'string' ? rawIdempotencyKey.trim() : '';

    const rawStatus = record.status || 'Submitted';
    if (rawStatus !== 'Submitted' && rawStatus !== 'Draft') {
      throw new HttpError(400, 'Invalid gate entry status. Must be Draft or Submitted.');
    }
    const status: 'Submitted' | 'Draft' = rawStatus;

    const plant = String(record.plant || '').trim();
    if (!plant) {
      throw new HttpError(400, 'Plant is mandatory.');
    }

    const gateEntryDate =
      String(record.gateEntryDate || '').trim() || new Date().toISOString().split('T')[0];
    const supplierInvoiceNo = String(record.supplierInvoiceNo || '').trim();
    const invoiceDate = String(record.invoiceDate || '').trim() || gateEntryDate;
    const supplierCode = String(record.supplierCode || '').trim();
    const supplierName = String(record.supplierName || '').trim();
    const city = String(record.city || '').trim();
    const vehicleNo = String(record.vehicleNo || '').trim().toUpperCase();
    const approvedBy = String(record.approvedBy || '').trim();
    const entryType = String(record.entryType || 'Delivery Challan (Pending Invoice)').trim();
    const sapGateEntryNo = String(record.sapGateEntryNo || '').trim();
    const sapStatus = String(
      record.sapStatus || (sapGateEntryNo ? 'Matched with SAP' : 'Pending SAP Entry')
    ).trim();
    const sapPostingDate = String(record.sapPostingDate || '').trim();
    const sapInvoiceNo = String(record.sapInvoiceNo || '').trim();
    const sapInvoiceAmt = Number(record.sapInvoiceAmt || 0);
    const sapRemarks = String(record.sapRemarks || '').trim();
    const sapMatchedAt = String(record.sapMatchedAt || '').trim();

    if (status === 'Submitted') {
      if (!supplierInvoiceNo || !invoiceDate || !supplierName) {
        throw new HttpError(400, 'Missing mandatory header fields (Supplier Invoice No., Invoice Date, Supplier Name).');
      }
    }

    const normalizedItems = validateAndNormalizeItems(record.items, status);

    if (
      status === 'Draft' &&
      !supplierInvoiceNo &&
      !supplierName &&
      !supplierCode &&
      !vehicleNo &&
      normalizedItems.length === 0
    ) {
      throw new HttpError(400, 'Cannot save an empty gate entry draft.');
    }
    const grandTaxable = Number(
      normalizedItems.reduce((sum, item) => sum + item.taxableAmt, 0).toFixed(2)
    );
    const grandGst = Number(
      normalizedItems.reduce((sum, item) => sum + item.totalGstAmt, 0).toFixed(2)
    );
    const grandInvoice = Number(
      normalizedItems.reduce((sum, item) => sum + item.totalInvoiceAmt, 0).toFixed(2)
    );

    const requestedEntryId = String(explicitId || record.id || '').trim();

    const outcome = await withTransaction(async (tx) => {
      // 1. Serialize concurrent requests with the same Idempotency-Key in PostgreSQL
      if (idempotencyKey) {
        if (tx.isPgPool) {
          await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`idem:${idempotencyKey}`]);
        }
        const existingIdem = await tx.query<{ id: string }>(
          'SELECT id FROM gate_entries WHERE idempotency_key = $1 LIMIT 1',
          [idempotencyKey]
        );
        if (existingIdem.rows.length > 0) {
          const fullExisting = await fetchFullGateEntry(tx, existingIdem.rows[0].id);
          if (fullExisting) {
            return {
              httpStatus: 200,
              idempotentReplay: true,
              record: fullExisting
            };
          }
        }
      }

      // 2. Validate plant exists in master plants table before touching counters
      const plantRes = await tx.query<{ unit: string }>(
        'SELECT unit FROM plants WHERE unit = $1',
        [plant]
      );
      if (plantRes.rows.length === 0) {
        throw new HttpError(400, `Unknown or unconfigured plant unit: ${plant}`);
      }

      // 3. Check if updating/submitting an existing entry
      if (requestedEntryId) {
        const existingRes = await tx.query<any>(
          'SELECT * FROM gate_entries WHERE id = $1 FOR UPDATE',
          [requestedEntryId]
        );

        if (existingRes.rows.length > 0) {
          const existing = existingRes.rows[0];

          // Safe retry when an already-submitted entry is re-posted without idempotency key
          if (existing.status === 'Submitted') {
            const fullExisting = await fetchFullGateEntry(tx, existing.id);
            return {
              httpStatus: 200,
              idempotentReplay: true,
              record: fullExisting!
            };
          }

          // Existing Draft -> preserve its assigned plant and gate_entry_no
          if (existing.plant !== plant) {
            throw new HttpError(
              400,
              `Existing draft ${existing.gate_entry_no} belongs to Plant ${existing.plant} and cannot change plant.`
            );
          }

          const { needsReview, reviewReason } = await findMatchingReferences(
            tx,
            existing.plant,
            supplierCode,
            supplierName,
            supplierInvoiceNo,
            existing.id
          );

          const nowIso = new Date().toISOString();

          await tx.query(
            `UPDATE gate_entries
             SET gate_entry_date = $1,
                 supplier_invoice_no = $2,
                 invoice_date = $3,
                 supplier_code = $4,
                 supplier_name = $5,
                 city = $6,
                 vehicle_no = $7,
                 approved_by = $8,
                 entry_type = $9,
                 sap_gate_entry_no = $10,
                 sap_status = $11,
                 sap_posting_date = $12,
                 sap_invoice_no = $13,
                 sap_invoice_amt = $14,
                 sap_remarks = $15,
                 sap_matched_at = $16,
                 status = $17,
                 grand_taxable = $18,
                 grand_gst = $19,
                 grand_invoice = $20,
                 idempotency_key = COALESCE(NULLIF($21, ''), idempotency_key),
                 needs_review = $22,
                 review_reason = $23,
                 updated_at = $24
             WHERE id = $25`,
            [
              gateEntryDate,
              supplierInvoiceNo,
              invoiceDate,
              supplierCode,
              supplierName,
              city,
              vehicleNo,
              approvedBy,
              entryType,
              sapGateEntryNo,
              sapStatus,
              sapPostingDate,
              sapInvoiceNo,
              sapInvoiceAmt,
              sapRemarks,
              sapMatchedAt,
              status,
              grandTaxable,
              grandGst,
              grandInvoice,
              idempotencyKey,
              needsReview,
              reviewReason,
              nowIso,
              existing.id
            ]
          );

          await tx.query('DELETE FROM gate_entry_items WHERE gate_entry_id = $1', [existing.id]);

          for (const item of normalizedItems) {
            await tx.query(
              `INSERT INTO gate_entry_items (
                id, gate_entry_id, line_no, material_code, material_description, uom,
                unit_price, inv_qty, taxable_amt, gst_percent, total_gst_amt, total_invoice_amt
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
              [
                item.id,
                existing.id,
                item.lineNo,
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

          const updatedFull = await fetchFullGateEntry(tx, existing.id);
          return {
            httpStatus: 200,
            idempotentReplay: false,
            record: updatedFull!
          };
        }
      }

      // 4. Create new gate entry with atomic plant-year sequence counter
      const entryId = `ge-${crypto.randomUUID()}`;
      const entryYear = resolveEntryYear(gateEntryDate);

      const counterRes = await tx.query<{ last_seq: string | number }>(
        `INSERT INTO gate_entry_counters (plant, entry_year, last_seq)
         VALUES ($1, $2, 1)
         ON CONFLICT (plant, entry_year)
         DO UPDATE SET last_seq = gate_entry_counters.last_seq + 1
         RETURNING last_seq`,
        [plant, entryYear]
      );

      const seq = Number(counterRes.rows[0].last_seq);
      const gateEntryNo = formatGateEntryNumber(plant, entryYear, seq);

      const { needsReview, reviewReason } = await findMatchingReferences(
        tx,
        plant,
        supplierCode,
        supplierName,
        supplierInvoiceNo,
        entryId
      );

      const nowIso = new Date().toISOString();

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
        )`,
        [
          entryId,
          plant,
          gateEntryNo,
          gateEntryDate,
          supplierInvoiceNo,
          invoiceDate,
          supplierCode,
          supplierName,
          city,
          vehicleNo,
          approvedBy,
          entryType,
          sapGateEntryNo,
          sapStatus,
          sapPostingDate,
          sapInvoiceNo,
          sapInvoiceAmt,
          sapRemarks,
          sapMatchedAt,
          status,
          grandTaxable,
          grandGst,
          grandInvoice,
          idempotencyKey || null,
          needsReview,
          reviewReason,
          nowIso,
          nowIso
        ]
      );

      for (const item of normalizedItems) {
        await tx.query(
          `INSERT INTO gate_entry_items (
            id, gate_entry_id, line_no, material_code, material_description, uom,
            unit_price, inv_qty, taxable_amt, gst_percent, total_gst_amt, total_invoice_amt
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            item.id,
            entryId,
            item.lineNo,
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

      const createdFull = await fetchFullGateEntry(tx, entryId);
      return {
        httpStatus: 201,
        idempotentReplay: false,
        record: createdFull!
      };
    });

    return res.status(outcome.httpStatus).json({
      success: true,
      id: outcome.record.id,
      gateEntryNo: outcome.record.gateEntryNo,
      idempotentReplay: outcome.idempotentReplay,
      reviewFlagged: outcome.record.needsReview,
      reviewReason: outcome.record.reviewReason,
      record: outcome.record
    });
  } catch (err: any) {
    if (err instanceof HttpError || err instanceof DatabaseNotConnectedError) {
      return res.status(err.status).json({ error: err.message });
    }
    return res.status(500).json({ error: err.message || 'Failed to save gate entry' });
  }
}

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  if (!isDatabaseConfigured()) {
    return res.json({
      ok: true,
      database: 'disconnected',
      dbConnected: false,
      previewOnly: true,
      message: 'Preview only — database not connected'
    });
  }
  try {
    await dbQuery('SELECT 1 AS ok');
    return res.json({
      ok: true,
      database: 'postgresql',
      dbConnected: true,
      previewOnly: false,
      message: 'PostgreSQL connected'
    });
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      database: 'postgresql',
      dbConnected: false,
      previewOnly: false,
      error: err.message
    });
  }
});

// Authentication Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || typeof username !== 'string') {
      return res.status(400).json({ error: 'Username is required' });
    }

    if (!isDatabaseConfigured()) {
      const sampleUser = INITIAL_USERS.find(
        u => u.username.toLowerCase() === username.trim().toLowerCase()
      );
      if (!sampleUser) {
        return res.status(401).json({ error: 'User account not found' });
      }
      if (!sampleUser.active) {
        return res.status(403).json({
          error: 'This user account has been disabled. Please contact Corporate Admin.'
        });
      }
      if (sampleUser.password && !verifyPassword(typeof password === 'string' ? password : '', sampleUser.password)) {
        return res.status(401).json({ error: 'Invalid password' });
      }
      const { password: _pwd, ...safeUser } = sampleUser;
      return res.json({
        success: true,
        previewOnly: true,
        user: {
          ...safeUser,
          createdAt: new Date().toISOString()
        }
      });
    }

    const rawUsers = (
      await dbQuery('SELECT * FROM users WHERE LOWER(username) = LOWER($1)', [username.trim()])
    ).rows;
    if (rawUsers.length === 0) {
      return res.status(401).json({ error: 'User account not found' });
    }

    const u = rawUsers[0];
    if (!u.active) {
      return res.status(403).json({
        error: 'This user account is inactive or pending Corporate Admin approval.'
      });
    }

    if (typeof password !== 'string' || !password || !u.password || !verifyPassword(password, u.password)) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    res.json({
      success: true,
      user: {
        id: u.id,
        username: u.username,
        fullName: u.full_name,
        email: u.email,
        role: u.role,
        assignedPlant: u.assigned_plant,
        active: u.active,
        createdAt: u.created_at
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const ALLOWED_ROLES = ['Plant User', 'Plant Manager', 'Auditor', 'Corporate Admin'] as const;

// Self-Service New User Registration
app.post('/api/auth/register', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    const { username, password, fullName, email, assignedPlant, role } = req.body || {};

    const trimmedFullName = typeof fullName === 'string' ? fullName.trim() : '';
    const trimmedUsername = typeof username === 'string' ? username.trim() : '';
    const trimmedEmail = typeof email === 'string' ? email.trim() : '';
    const trimmedPlant = typeof assignedPlant === 'string' ? assignedPlant.trim() : '';
    const requestedRole = typeof role === 'string' && role.trim() ? role.trim() : 'Plant User';
    const rawPassword = typeof password === 'string' ? password : '';

    if (!ALLOWED_ROLES.includes(requestedRole as any)) {
      return res.status(400).json({
        error: 'Invalid role selected. Allowed roles: Plant User, Plant Manager, Auditor, or Corporate Admin.'
      });
    }
    if (trimmedFullName.length < 2 || trimmedFullName.length > 100) {
      return res.status(400).json({ error: 'Full Name must be between 2 and 100 characters.' });
    }
    if (!/^[a-zA-Z0-9._-]{3,50}$/.test(trimmedUsername)) {
      return res.status(400).json({
        error: 'Username must be 3 to 50 characters using letters, numbers, dots, underscores, or hyphens.'
      });
    }
    if (trimmedEmail && (trimmedEmail.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail))) {
      return res.status(400).json({ error: 'Please enter a valid official email address.' });
    }
    if (rawPassword.length < 8 || rawPassword.length > 128) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }

    const requiresAdminApproval = requestedRole === 'Corporate Admin';
    const effectivePlant = requiresAdminApproval ? 'ALL' : trimmedPlant;
    const isActive = !requiresAdminApproval;

    if (!requiresAdminApproval && (!effectivePlant || effectivePlant.toUpperCase() === 'ALL')) {
      return res.status(400).json({ error: 'Please select your assigned Plant Unit.' });
    }

    const userId = `usr-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    const passwordHash = hashPassword(rawPassword);

    await withTransaction(async (tx) => {
      if (!requiresAdminApproval) {
        const plantExists = await tx.query<{ unit: string }>(
          'SELECT unit FROM plants WHERE unit = $1',
          [effectivePlant]
        );
        if (plantExists.rows.length === 0) {
          throw new HttpError(400, 'Selected Plant Unit does not exist in plant master.');
        }
      }

      const duplicateUser = await tx.query<{ id: string }>(
        'SELECT id FROM users WHERE LOWER(username) = LOWER($1)',
        [trimmedUsername]
      );
      if (duplicateUser.rows.length > 0) {
        throw new HttpError(409, 'This username is already registered. Please sign in or choose another username.');
      }

      await tx.query(
        `INSERT INTO users (id, username, password, full_name, email, role, assigned_plant, active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          userId,
          trimmedUsername,
          passwordHash,
          trimmedFullName,
          trimmedEmail,
          requestedRole,
          effectivePlant,
          isActive,
          createdAt
        ]
      );
    });

    return res.status(201).json({
      success: true,
      pendingApproval: requiresAdminApproval,
      message: requiresAdminApproval
        ? 'Your Corporate Admin account request has been created and is awaiting approval by an existing Corporate Admin.'
        : 'Account created successfully.',
      user: {
        id: userId,
        username: trimmedUsername,
        fullName: trimmedFullName,
        email: trimmedEmail,
        role: requestedRole,
        assignedPlant: effectivePlant,
        active: isActive,
        createdAt
      }
    });
  } catch (err: any) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    if (err?.code === '23505') {
      return res.status(409).json({
        error: 'This username is already registered. Please sign in or choose another username.'
      });
    }
    return res.status(500).json({ error: err.message || 'Registration failed' });
  }
});

// GET Masters Bundle
app.get('/api/masters', async (_req, res) => {
  if (!isDatabaseConfigured()) {
    const sample = getPreviewSampleBundle();
    return res.json({
      suppliers: sample.suppliers,
      materials: sample.materials,
      approvers: sample.approvers,
      plants: sample.plants,
      users: sample.users
    });
  }
  try {
    const [rawSuppliers, rawMaterials, rawApprovers, rawPlants, rawUsers] = await Promise.all([
      dbQuery('SELECT id, code, name, city FROM suppliers ORDER BY name ASC'),
      dbQuery('SELECT code, description, uom, default_price, default_gst FROM materials ORDER BY code ASC'),
      dbQuery('SELECT id, name, role, plant_unit, email, phone, active FROM approvers ORDER BY name ASC'),
      dbQuery('SELECT unit, plant_head, scm_head, coo, md FROM plants ORDER BY unit ASC'),
      dbQuery('SELECT id, username, full_name, email, role, assigned_plant, active, created_at FROM users ORDER BY username ASC')
    ]);

    const suppliers = rawSuppliers.rows.map((s: any) => ({
      id: s.id || `SUP-${s.code}`,
      code: s.code,
      name: s.name,
      city: s.city || ''
    }));

    const materials = rawMaterials.rows.map((m: any) => ({
      code: m.code,
      description: m.description,
      uom: m.uom,
      defaultUnitPrice: Number(m.default_price),
      defaultGstPercent: Number(m.default_gst)
    }));

    const approvers = rawApprovers.rows.map((a: any) => ({
      id: a.id,
      name: a.name,
      role: a.role,
      plantUnit: a.plant_unit,
      email: a.email,
      phone: a.phone,
      active: Boolean(a.active)
    }));

    const plants = rawPlants.rows.map((p: any) => ({
      unit: p.unit,
      plantHead: p.plant_head,
      scmHead: p.scm_head,
      coo: p.coo,
      md: p.md
    }));

    const users = rawUsers.rows.map((u: any) => ({
      id: u.id,
      username: u.username,
      fullName: u.full_name,
      email: u.email,
      role: u.role,
      assignedPlant: u.assigned_plant,
      active: Boolean(u.active),
      createdAt: u.created_at
    }));

    res.json({ suppliers, materials, approvers, plants, users });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// SUPPLIERS API
app.get('/api/suppliers', async (_req, res) => {
  if (!isDatabaseConfigured()) {
    return res.json(getPreviewSampleBundle().suppliers);
  }
  try {
    const raw = (await dbQuery('SELECT id, code, name, city FROM suppliers ORDER BY name ASC')).rows;
    const suppliers = raw.map((s: any) => ({
      id: s.id || `SUP-${s.code}`,
      code: s.code,
      name: s.name,
      city: s.city || ''
    }));
    res.json(suppliers);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/suppliers', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    const body = req.body;
    const list = Array.isArray(body) ? body : [body];

    const insertedCount = await withTransaction(async (tx) => {
      let count = 0;
      for (const item of list) {
        if (!item?.code || !item?.name) continue;
        const code = String(item.code).trim();
        const name = String(item.name).trim();
        const city = item.city ? String(item.city).trim() : '';
        const id = item.id ? String(item.id).trim() : `SUP-${code}`;

        await tx.query(
          `INSERT INTO suppliers (id, code, name, city)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (code) DO UPDATE SET id = EXCLUDED.id, name = EXCLUDED.name, city = EXCLUDED.city`,
          [id, code, name, city]
        );
        count++;
      }
      return count;
    });

    res.json({ success: true, count: insertedCount });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/suppliers/:code', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    await dbQuery('DELETE FROM suppliers WHERE code = $1', [req.params.code]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// MATERIALS API
app.get('/api/materials', async (_req, res) => {
  if (!isDatabaseConfigured()) {
    return res.json(getPreviewSampleBundle().materials);
  }
  try {
    const raw = (
      await dbQuery('SELECT code, description, uom, default_price, default_gst FROM materials ORDER BY code ASC')
    ).rows;
    const materials = raw.map((m: any) => ({
      code: m.code,
      description: m.description,
      uom: m.uom,
      defaultUnitPrice: Number(m.default_price),
      defaultGstPercent: Number(m.default_gst)
    }));
    res.json(materials);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/materials', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    const body = req.body;
    const list = Array.isArray(body) ? body : [body];

    const insertedCount = await withTransaction(async (tx) => {
      let count = 0;
      for (const item of list) {
        if (!item?.code || !item?.description) continue;
        const code = String(item.code).trim();
        const description = String(item.description).trim();
        const uom = item.uom ? String(item.uom).trim().toUpperCase() : 'NOS';
        const defaultUnitPrice = Number(item.defaultUnitPrice ?? item.unitPrice ?? 0);
        const defaultGstPercent = Number(item.defaultGstPercent ?? item.gstPercent ?? 18);

        await tx.query(
          `INSERT INTO materials (code, description, uom, default_price, default_gst)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (code) DO UPDATE SET
             description = EXCLUDED.description,
             uom = EXCLUDED.uom,
             default_price = EXCLUDED.default_price,
             default_gst = EXCLUDED.default_gst`,
          [code, description, uom, defaultUnitPrice, defaultGstPercent]
        );
        count++;
      }
      return count;
    });

    res.json({ success: true, count: insertedCount });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/materials/:code', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    await dbQuery('DELETE FROM materials WHERE code = $1', [req.params.code]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// APPROVERS API
app.get('/api/approvers', async (_req, res) => {
  if (!isDatabaseConfigured()) {
    return res.json(getPreviewSampleBundle().approvers);
  }
  try {
    const raw = (
      await dbQuery('SELECT id, name, role, plant_unit, email, phone, active FROM approvers ORDER BY name ASC')
    ).rows;
    const approvers = raw.map((a: any) => ({
      id: a.id,
      name: a.name,
      role: a.role,
      plantUnit: a.plant_unit,
      email: a.email,
      phone: a.phone,
      active: Boolean(a.active)
    }));
    res.json(approvers);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/approvers', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    const { id, name, role, plantUnit, email, phone, active } = req.body || {};
    if (!name || !role) {
      return res.status(400).json({ error: 'Approver Name and Role are required' });
    }

    const approverId = id ? String(id).trim() : `appr-${crypto.randomUUID()}`;
    await dbQuery(
      `INSERT INTO approvers (id, name, role, plant_unit, email, phone, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         role = EXCLUDED.role,
         plant_unit = EXCLUDED.plant_unit,
         email = EXCLUDED.email,
         phone = EXCLUDED.phone,
         active = EXCLUDED.active`,
      [
        approverId,
        String(name).trim(),
        String(role).trim(),
        plantUnit ? String(plantUnit).trim() : 'ALL',
        email ? String(email).trim() : '',
        phone ? String(phone).trim() : '',
        active !== undefined ? Boolean(active) : true
      ]
    );

    res.json({ success: true, id: approverId });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/approvers/:id', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    await dbQuery('DELETE FROM approvers WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// USERS API
app.get('/api/users', async (_req, res) => {
  if (!isDatabaseConfigured()) {
    return res.json(getPreviewSampleBundle().users);
  }
  try {
    const raw = (
      await dbQuery(
        'SELECT id, username, full_name, email, role, assigned_plant, active, created_at FROM users ORDER BY username ASC'
      )
    ).rows;
    const users = raw.map((u: any) => ({
      id: u.id,
      username: u.username,
      fullName: u.full_name,
      email: u.email,
      role: u.role,
      assignedPlant: u.assigned_plant,
      active: Boolean(u.active),
      createdAt: u.created_at
    }));
    res.json(users);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    const { id, username, password, fullName, email, role, assignedPlant, active } = req.body || {};
    if (!username || !fullName) {
      return res.status(400).json({ error: 'Username and Full Name are required' });
    }

    const userId = id ? String(id).trim() : `usr-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    const trimmedPassword = typeof password === 'string' && password.trim() ? password.trim() : '';

    await withTransaction(async (tx) => {
      const existing = await tx.query<{ password: string }>(
        'SELECT password FROM users WHERE id = $1',
        [userId]
      );
      const effectivePassword = trimmedPassword
        ? hashPassword(trimmedPassword)
        : existing.rows[0]?.password || hashPassword(crypto.randomBytes(16).toString('hex'));

      await tx.query(
        `INSERT INTO users (id, username, password, full_name, email, role, assigned_plant, active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO UPDATE SET
           username = EXCLUDED.username,
           password = EXCLUDED.password,
           full_name = EXCLUDED.full_name,
           email = EXCLUDED.email,
           role = EXCLUDED.role,
           assigned_plant = EXCLUDED.assigned_plant,
           active = EXCLUDED.active`,
        [
          userId,
          String(username).trim(),
          effectivePassword,
          String(fullName).trim(),
          email ? String(email).trim() : '',
          role || 'Plant User',
          assignedPlant || 'ALL',
          active !== undefined ? Boolean(active) : true,
          createdAt
        ]
      );
    });

    res.json({ success: true, id: userId });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/users/:id', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    await dbQuery('DELETE FROM users WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PLANTS API
app.get('/api/plants', async (_req, res) => {
  if (!isDatabaseConfigured()) {
    return res.json(getPreviewSampleBundle().plants);
  }
  try {
    const raw = (
      await dbQuery('SELECT unit, plant_head, scm_head, coo, md FROM plants ORDER BY unit ASC')
    ).rows;
    const plants = raw.map((p: any) => ({
      unit: p.unit,
      plantHead: p.plant_head,
      scmHead: p.scm_head,
      coo: p.coo,
      md: p.md
    }));
    res.json(plants);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/plants', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    const { unit, plantHead, scmHead, coo, md } = req.body || {};
    if (!unit || !String(unit).trim()) {
      return res.status(400).json({ error: 'Plant Unit code is required' });
    }
    const unitCode = String(unit).trim();

    await dbQuery(
      `INSERT INTO plants (unit, plant_head, scm_head, coo, md)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (unit) DO UPDATE SET
         plant_head = EXCLUDED.plant_head,
         scm_head = EXCLUDED.scm_head,
         coo = EXCLUDED.coo,
         md = EXCLUDED.md`,
      [unitCode, plantHead || '', scmHead || '', coo || '', md || '']
    );

    res.json({ success: true, unit: unitCode });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/plants/:unit', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    await dbQuery('DELETE FROM plants WHERE unit = $1', [req.params.unit]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GATE ENTRIES API
app.get('/api/gate-entries', async (_req, res) => {
  if (!isDatabaseConfigured()) {
    return res.json(getPreviewSampleBundle().gateEntries);
  }
  try {
    const [entriesRes, itemsRes] = await Promise.all([
      dbQuery('SELECT * FROM gate_entries ORDER BY created_at DESC'),
      dbQuery('SELECT * FROM gate_entry_items ORDER BY line_no ASC, id ASC')
    ]);

    const itemsByEntry = new Map<string, any[]>();
    for (const item of itemsRes.rows) {
      const list = itemsByEntry.get(item.gate_entry_id) || [];
      list.push(item);
      itemsByEntry.set(item.gate_entry_id, list);
    }

    const result = entriesRes.rows.map((e: any) =>
      mapGateEntryRow(e, itemsByEntry.get(e.id) || [])
    );

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/gate-entries', (req, res) => handleSaveGateEntry(req, res));
app.put('/api/gate-entries/:id', (req, res) => handleSaveGateEntry(req, res, req.params.id));

// SAP RECONCILIATION & MATCHING ENGINE API
app.post('/api/sap/reconcile', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    const { rows, applyToDatabase } = req.body || {};
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Array of SAP rows is required' });
    }

    const data = await withTransaction(async (tx) => {
      const allPortalEntries = (await tx.query('SELECT * FROM gate_entries')).rows;
      const allItems = (
        await tx.query('SELECT * FROM gate_entry_items ORDER BY line_no ASC, id ASC')
      ).rows;

      const normalize = (str: string) => (str || '').toLowerCase().replace(/[^a-z0-9]/g, '');

      const results: any[] = [];
      const matchedPortalIds = new Set<string>();

      let exactMatchCount = 0;
      let discrepancyCount = 0;
      let unmatchedSapCount = 0;

      for (const sapRow of rows) {
        if (!sapRow.sapGateEntryNo && !sapRow.challanOrInvoiceNo) continue;

        const normSapDoc = normalize(sapRow.challanOrInvoiceNo);
        const sapPlant = sapRow.plant ? String(sapRow.plant).trim() : '';

        const matchedPortal = allPortalEntries.find((p: any) => {
          const normPortalInv = normalize(p.supplier_invoice_no);
          const normPortalGe = normalize(p.gate_entry_no);
          const plantMatch = !sapPlant || sapPlant === 'ALL' || p.plant === sapPlant;

          if (
            normPortalInv &&
            (normPortalInv === normSapDoc ||
              normPortalInv.includes(normSapDoc) ||
              normSapDoc.includes(normPortalInv)) &&
            plantMatch
          ) {
            return true;
          }

          if (
            normPortalGe &&
            normSapDoc &&
            (normPortalGe === normSapDoc || normSapDoc.includes(normPortalGe))
          ) {
            return true;
          }

          return false;
        });

        if (matchedPortal) {
          matchedPortalIds.add(matchedPortal.id);

          const portalTotal = Number(matchedPortal.grand_invoice || 0);
          const sapTotal = Number(sapRow.sapInvoiceAmt || 0);
          const difference = sapTotal > 0 ? Math.abs(portalTotal - sapTotal) : 0;
          const isDiscrepancy = sapTotal > 0 && difference > 2.0;

          const matchStatus = isDiscrepancy ? 'DISCREPANCY' : 'MATCHED';
          if (isDiscrepancy) discrepancyCount++;
          else exactMatchCount++;

          const portalItems = allItems.filter((i: any) => i.gate_entry_id === matchedPortal.id);
          const portalRecordObj = mapGateEntryRow(matchedPortal, portalItems);

          results.push({
            sapRow,
            portalRecord: portalRecordObj,
            matchStatus,
            differenceAmt: difference,
            matchKey: `Challan: ${matchedPortal.supplier_invoice_no} | Plant: ${matchedPortal.plant}`,
            matchDetails: isDiscrepancy
              ? `Challan matched, but Value discrepancy of ₹${difference.toFixed(2)} (Portal: ₹${portalTotal.toFixed(2)} vs SAP: ₹${sapTotal.toFixed(2)})`
              : `Exact Match with Gate Entry ${matchedPortal.gate_entry_no}`
          });

          if (applyToDatabase) {
            const newSapStatus = isDiscrepancy ? 'Amount Discrepancy' : 'Matched with SAP';
            const postingDate = sapRow.sapPostingDate || new Date().toISOString().split('T')[0];
            const matchedAt = new Date().toISOString();

            await tx.query(
              `UPDATE gate_entries
               SET sap_gate_entry_no = $1,
                   sap_status = $2,
                   sap_posting_date = $3,
                   sap_invoice_no = $4,
                   sap_invoice_amt = $5,
                   sap_remarks = $6,
                   sap_matched_at = $7,
                   updated_at = $8
               WHERE id = $9`,
              [
                sapRow.sapGateEntryNo || matchedPortal.sap_gate_entry_no,
                newSapStatus,
                postingDate,
                sapRow.challanOrInvoiceNo || matchedPortal.supplier_invoice_no,
                sapTotal > 0 ? sapTotal : matchedPortal.grand_invoice,
                sapRow.remarks || `Matched with SAP Doc #${sapRow.sapGateEntryNo}`,
                matchedAt,
                matchedAt,
                matchedPortal.id
              ]
            );
          }
        } else {
          unmatchedSapCount++;
          results.push({
            sapRow,
            portalRecord: null,
            matchStatus: 'UNMATCHED_SAP',
            differenceAmt: 0,
            matchKey: `Challan: ${sapRow.challanOrInvoiceNo}`,
            matchDetails:
              'No corresponding Gate Entry found in portal for this SAP invoice/challan number'
          });
        }
      }

      const unmatchedPortalCount = allPortalEntries.length - matchedPortalIds.size;

      return {
        success: true,
        applied: !!applyToDatabase,
        results,
        summary: {
          totalSapRows: rows.length,
          exactMatchCount,
          discrepancyCount,
          unmatchedSapCount,
          unmatchedPortalCount,
          totalPortalEntries: allPortalEntries.length
        }
      };
    });

    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Single Manual Link / Update SAP Gate Entry No
app.post('/api/sap/link-single', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    const { id, sapGateEntryNo, sapPostingDate, sapRemarks, sapInvoiceAmt } = req.body || {};
    if (!id || !sapGateEntryNo) {
      return res
        .status(400)
        .json({ error: 'Gate Entry ID and SAP Gate Entry Number are required' });
    }

    const matchedAt = new Date().toISOString();
    await dbQuery(
      `UPDATE gate_entries
       SET sap_gate_entry_no = $1,
           sap_status = $2,
           sap_posting_date = $3,
           sap_invoice_amt = $4,
           sap_remarks = $5,
           sap_matched_at = $6,
           updated_at = $7
       WHERE id = $8`,
      [
        String(sapGateEntryNo).trim(),
        'Matched with SAP',
        sapPostingDate || new Date().toISOString().split('T')[0],
        Number(sapInvoiceAmt || 0),
        sapRemarks || 'Manually reconciled by user',
        matchedAt,
        matchedAt,
        id
      ]
    );

    res.json({ success: true, id, sapGateEntryNo });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/gate-entries/:id', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    await dbQuery('DELETE FROM gate_entries WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Execute raw SQL endpoint for admin database queries
app.post('/api/sql/execute', async (req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  const startTime = Date.now();
  try {
    const { sql } = req.body || {};
    if (!sql || typeof sql !== 'string') {
      return res.status(400).json({ error: 'SQL query string is required' });
    }

    const queryResult = await dbQuery(sql);
    const executionTimeMs = Date.now() - startTime;

    if (queryResult.rows.length > 0 || (queryResult.fields && queryResult.fields.length > 0)) {
      const columns =
        queryResult.fields && queryResult.fields.length > 0
          ? queryResult.fields.map(f => f.name)
          : Object.keys(queryResult.rows[0] || {});
      return res.json({
        columns,
        rows: queryResult.rows,
        rowCount: queryResult.rows.length,
        executionTimeMs
      });
    }

    return res.json({
      columns: ['affected_rows'],
      rows: [{ affected_rows: queryResult.rowCount }],
      rowCount: queryResult.rowCount,
      executionTimeMs
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message, executionTimeMs: Date.now() - startTime });
  }
});

// Reset SQL DB
app.post('/api/sql/reset', async (_req, res) => {
  if (!requireDatabaseForWrite(res)) return;
  try {
    await resetDatabaseForTesting();
    res.json({ success: true, message: 'PostgreSQL Database reset and seeded successfully' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Vite middleware and static server
async function startServer() {
  if (isDatabaseConfigured()) {
    await ensureDatabaseReady();
  } else if (isAzureOrProductionRuntime()) {
    throw new Error(
      'Missing required DATABASE_URL environment variable in Azure/production mode. Configure DATABASE_URL to connect to PostgreSQL; in-memory fallback is disabled.'
    );
  } else {
    console.warn(
      '[PREVIEW ONLY] Starting with read-only sample data. Database writes are disabled (HTTP 503).'
    );
  }

  const cwdDist = path.join(process.cwd(), 'dist');
  const isBundledServer = Boolean(process.argv[1]?.endsWith('.cjs')) || typeof __filename !== 'undefined' && __filename.endsWith('.cjs');
  const useStaticDist =
    process.env.NODE_ENV === 'production' ||
    isAzureOrProductionRuntime() ||
    isBundledServer ||
    !fs.existsSync(path.join(process.cwd(), 'vite.config.ts'));

  if (!useStaticDist) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = fs.existsSync(path.join(cwdDist, 'index.html')) ? cwdDist : __dirname;
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
