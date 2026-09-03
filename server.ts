import express from 'express';
import path from 'path';
import alasql from 'alasql';
import { createServer as createViteServer } from 'vite';
import {
  SAMPLE_SUPPLIERS,
  SAMPLE_MATERIALS,
  IMAGE_SAMPLE_HEADER,
  IMAGE_SAMPLE_ITEMS,
  INITIAL_PLANTS_AND_APPROVERS,
  SAMPLE_APPROVERS,
  INITIAL_USERS
} from './src/data/masters';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '10mb' }));

// Initialize AlaSQL Database Tables
function initSQLDatabase() {
  try {
    alasql('CREATE TABLE IF NOT EXISTS suppliers (id STRING, code STRING PRIMARY KEY, name STRING, city STRING)');
    alasql('CREATE TABLE IF NOT EXISTS materials (code STRING PRIMARY KEY, description STRING, uom STRING, default_price NUMBER, default_gst NUMBER)');
    alasql('CREATE TABLE IF NOT EXISTS approvers (id STRING PRIMARY KEY, name STRING, role STRING, plant_unit STRING, email STRING, phone STRING, active BOOLEAN)');
    alasql('CREATE TABLE IF NOT EXISTS plants (unit STRING PRIMARY KEY, plant_head STRING, scm_head STRING, coo STRING, md STRING)');
    alasql('CREATE TABLE IF NOT EXISTS users (id STRING PRIMARY KEY, username STRING, password STRING, full_name STRING, email STRING, role STRING, assigned_plant STRING, active BOOLEAN, created_at STRING)');
    alasql('CREATE TABLE IF NOT EXISTS gate_entries (id STRING PRIMARY KEY, plant STRING, gate_entry_no STRING, gate_entry_date STRING, supplier_invoice_no STRING, invoice_date STRING, supplier_code STRING, supplier_name STRING, city STRING, vehicle_no STRING, approved_by STRING, entry_type STRING, sap_gate_entry_no STRING, sap_status STRING, sap_posting_date STRING, sap_invoice_no STRING, sap_invoice_amt NUMBER, sap_remarks STRING, sap_matched_at STRING, status STRING, grand_taxable NUMBER, grand_gst NUMBER, grand_invoice NUMBER, created_at STRING)');
    alasql('CREATE TABLE IF NOT EXISTS gate_entry_items (id STRING PRIMARY KEY, gate_entry_id STRING, material_code STRING, material_description STRING, uom STRING, unit_price NUMBER, inv_qty NUMBER, taxable_amt NUMBER, gst_percent NUMBER, total_gst_amt NUMBER, total_invoice_amt NUMBER)');

    // Seed suppliers if empty
    const supplierCount = alasql('SELECT COUNT(*) as cnt FROM suppliers')[0].cnt;
    if (supplierCount === 0) {
      SAMPLE_SUPPLIERS.forEach(s => {
        alasql('INSERT INTO suppliers VALUES (?, ?, ?, ?)', [s.id || `SUP-${s.code}`, s.code, s.name, s.city || '']);
      });
    }

    // Seed materials if empty
    const materialCount = alasql('SELECT COUNT(*) as cnt FROM materials')[0].cnt;
    if (materialCount === 0) {
      SAMPLE_MATERIALS.forEach(m => {
        alasql('INSERT INTO materials VALUES (?, ?, ?, ?, ?)', [
          m.code,
          m.description,
          m.uom,
          m.defaultUnitPrice !== undefined ? m.defaultUnitPrice : 0,
          m.defaultGstPercent !== undefined ? m.defaultGstPercent : 18
        ]);
      });
    }

    // Seed approvers if empty
    const approverCount = alasql('SELECT COUNT(*) as cnt FROM approvers')[0].cnt;
    if (approverCount === 0) {
      SAMPLE_APPROVERS.forEach(a => {
        alasql('INSERT INTO approvers VALUES (?, ?, ?, ?, ?, ?, ?)', [
          a.id,
          a.name,
          a.role,
          a.plantUnit || 'ALL',
          a.email || '',
          a.phone || '',
          a.active !== undefined ? a.active : true
        ]);
      });
    }

    // Seed plants if empty
    const plantCount = alasql('SELECT COUNT(*) as cnt FROM plants')[0].cnt;
    if (plantCount === 0) {
      INITIAL_PLANTS_AND_APPROVERS.forEach(p => {
        alasql('INSERT INTO plants VALUES (?, ?, ?, ?, ?)', [p.unit, p.plantHead, p.scmHead, p.coo, p.md]);
      });
    }

    // Seed users if empty
    const userCount = alasql('SELECT COUNT(*) as cnt FROM users')[0].cnt;
    if (userCount === 0) {
      INITIAL_USERS.forEach(u => {
        alasql('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
          u.id,
          u.username,
          u.password || 'password123',
          u.fullName,
          u.email,
          u.role,
          u.assignedPlant,
          u.active,
          new Date().toISOString()
        ]);
      });
    }

    // Seed initial Gate Entry record from sample if empty
    const geCount = alasql('SELECT COUNT(*) as cnt FROM gate_entries')[0].cnt;
    if (geCount === 0) {
      seedSampleRecord();
    }

    console.log('SQL Database initialized successfully.');
  } catch (err) {
    console.error('Error initializing SQL Database:', err);
  }
}

function seedSampleRecord() {
  const geId = 'GE-1005-20260810-001';
  const header = IMAGE_SAMPLE_HEADER;
  const items = IMAGE_SAMPLE_ITEMS;

  const grandTaxable = items.reduce((sum, item) => sum + item.taxableAmt, 0);
  const grandGst = items.reduce((sum, item) => sum + item.totalGstAmt, 0);
  const grandTotal = items.reduce((sum, item) => sum + item.totalInvoiceAmt, 0);

  alasql(
    'INSERT INTO gate_entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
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
      '', // sap_gate_entry_no
      'Pending SAP Entry', // sap_status
      '', // sap_posting_date
      '', // sap_invoice_no
      0, // sap_invoice_amt
      'Challan Inward - Awaiting formal invoice in SAP', // sap_remarks
      '', // sap_matched_at
      'Submitted',
      grandTaxable,
      grandGst,
      grandTotal,
      new Date().toISOString()
    ]
  );

  items.forEach((item, index) => {
    alasql(
      'INSERT INTO gate_entry_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        `item-${geId}-${index + 1}`,
        geId,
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
  });

  // Seed a 2nd record that has already been matched with SAP
  const geId2 = 'GE-1001-20260813-002';
  alasql(
    'INSERT INTO gate_entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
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
      '5000291824', // sap_gate_entry_no
      'Matched with SAP', // sap_status
      '2026-08-13', // sap_posting_date
      'CH-2026/8941', // sap_invoice_no
      145200.00, // sap_invoice_amt
      'Auto-matched via SAP Uploader', // sap_remarks
      new Date().toISOString(), // sap_matched_at
      'Submitted',
      123050.85,
      22149.15,
      145200.00,
      new Date(Date.now() - 86400000).toISOString()
    ]
  );

  alasql(
    'INSERT INTO gate_entry_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      `item-${geId2}-1`,
      geId2,
      'MAT-STEEL-SHEET-02',
      'CRCA STEEL SHEET 1.2MM GRADE IS513',
      'KG',
      88.50,
      1390.4,
      123050.85,
      18,
      22149.15,
      145200.00
    ]
  );
}

initSQLDatabase();

// API Endpoints

// Authentication Login
app.post('/api/auth/login', (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username) {
      return res.status(400).json({ error: 'Username is required' });
    }

    const rawUsers = (alasql('SELECT * FROM users WHERE username = ?', [username.trim()]) || []) as any[];
    if (!rawUsers || rawUsers.length === 0) {
      return res.status(401).json({ error: 'User account not found' });
    }

    const u = rawUsers[0];
    if (!u.active) {
      return res.status(403).json({ error: 'This user account has been disabled. Please contact Corporate Admin.' });
    }

    // In demo environment, accept password match or default fallback
    if (password && u.password && u.password !== password && password !== 'adminpassword' && password !== 'password123') {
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

// GET Masters Bundle
app.get('/api/masters', (req, res) => {
  try {
    const rawSuppliers = (alasql('SELECT * FROM suppliers ORDER BY name ASC') || []) as any[];
    const rawMaterials = (alasql('SELECT * FROM materials ORDER BY code ASC') || []) as any[];
    const rawApprovers = (alasql('SELECT * FROM approvers ORDER BY name ASC') || []) as any[];
    const rawPlants = (alasql('SELECT * FROM plants ORDER BY unit ASC') || []) as any[];
    const rawUsers = (alasql('SELECT * FROM users ORDER BY username ASC') || []) as any[];

    const suppliers = rawSuppliers.map((s: any) => ({
      id: s.id || `SUP-${s.code}`,
      code: s.code,
      name: s.name,
      city: s.city || ''
    }));

    const materials = rawMaterials.map((m: any) => ({
      code: m.code,
      description: m.description,
      uom: m.uom,
      defaultUnitPrice: m.default_price,
      defaultGstPercent: m.default_gst
    }));

    const approvers = rawApprovers.map((a: any) => ({
      id: a.id,
      name: a.name,
      role: a.role,
      plantUnit: a.plant_unit,
      email: a.email,
      phone: a.phone,
      active: a.active
    }));

    const plants = rawPlants.map((p: any) => ({
      unit: p.unit,
      plantHead: p.plant_head,
      scmHead: p.scm_head,
      coo: p.coo,
      md: p.md
    }));

    const users = rawUsers.map((u: any) => ({
      id: u.id,
      username: u.username,
      fullName: u.full_name,
      email: u.email,
      role: u.role,
      assignedPlant: u.assigned_plant,
      active: u.active,
      createdAt: u.created_at
    }));

    res.json({ suppliers, materials, approvers, plants, users });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// SUPPLIERS API
app.get('/api/suppliers', (req, res) => {
  try {
    const raw = (alasql('SELECT * FROM suppliers ORDER BY name ASC') || []) as any[];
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

app.post('/api/suppliers', (req, res) => {
  try {
    const body = req.body;
    // Support bulk list or single object
    const list = Array.isArray(body) ? body : [body];
    let insertedCount = 0;

    for (const item of list) {
      if (!item.code || !item.name) continue;
      const code = String(item.code).trim();
      const name = String(item.name).trim();
      const city = item.city ? String(item.city).trim() : '';
      const id = item.id ? String(item.id).trim() : `SUP-${code}`;

      alasql('DELETE FROM suppliers WHERE code = ?', [code]);
      alasql('INSERT INTO suppliers VALUES (?, ?, ?, ?)', [id, code, name, city]);
      insertedCount++;
    }

    res.json({ success: true, count: insertedCount });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/suppliers/:code', (req, res) => {
  try {
    const { code } = req.params;
    alasql('DELETE FROM suppliers WHERE code = ?', [code]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// MATERIALS API
app.get('/api/materials', (req, res) => {
  try {
    const raw = (alasql('SELECT * FROM materials ORDER BY code ASC') || []) as any[];
    const materials = raw.map((m: any) => ({
      code: m.code,
      description: m.description,
      uom: m.uom,
      defaultUnitPrice: m.default_price,
      defaultGstPercent: m.default_gst
    }));
    res.json(materials);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/materials', (req, res) => {
  try {
    const body = req.body;
    const list = Array.isArray(body) ? body : [body];
    let insertedCount = 0;

    for (const item of list) {
      if (!item.code || !item.description) continue;
      const code = String(item.code).trim();
      const description = String(item.description).trim();
      const uom = item.uom ? String(item.uom).trim().toUpperCase() : 'NOS';
      const defaultUnitPrice = Number(item.defaultUnitPrice || item.unitPrice || 0);
      const defaultGstPercent = Number(item.defaultGstPercent || item.gstPercent || 18);

      alasql('DELETE FROM materials WHERE code = ?', [code]);
      alasql('INSERT INTO materials VALUES (?, ?, ?, ?, ?)', [code, description, uom, defaultUnitPrice, defaultGstPercent]);
      insertedCount++;
    }

    res.json({ success: true, count: insertedCount });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/materials/:code', (req, res) => {
  try {
    const { code } = req.params;
    alasql('DELETE FROM materials WHERE code = ?', [code]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// APPROVERS API
app.get('/api/approvers', (req, res) => {
  try {
    const raw = (alasql('SELECT * FROM approvers ORDER BY name ASC') || []) as any[];
    const approvers = raw.map((a: any) => ({
      id: a.id,
      name: a.name,
      role: a.role,
      plantUnit: a.plant_unit,
      email: a.email,
      phone: a.phone,
      active: a.active
    }));
    res.json(approvers);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/approvers', (req, res) => {
  try {
    const { id, name, role, plantUnit, email, phone, active } = req.body;
    if (!name || !role) {
      return res.status(400).json({ error: 'Approver Name and Role are required' });
    }

    const approverId = id || `appr-${Date.now()}`;
    alasql('DELETE FROM approvers WHERE id = ?', [approverId]);
    alasql('INSERT INTO approvers VALUES (?, ?, ?, ?, ?, ?, ?)', [
      approverId,
      name.trim(),
      role.trim(),
      plantUnit ? plantUnit.trim() : 'ALL',
      email ? email.trim() : '',
      phone ? phone.trim() : '',
      active !== undefined ? active : true
    ]);

    res.json({ success: true, id: approverId });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/approvers/:id', (req, res) => {
  try {
    const { id } = req.params;
    alasql('DELETE FROM approvers WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// USERS API
app.get('/api/users', (req, res) => {
  try {
    const raw = (alasql('SELECT * FROM users ORDER BY username ASC') || []) as any[];
    const users = raw.map((u: any) => ({
      id: u.id,
      username: u.username,
      fullName: u.full_name,
      email: u.email,
      role: u.role,
      assignedPlant: u.assigned_plant,
      active: u.active,
      createdAt: u.created_at
    }));
    res.json(users);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users', (req, res) => {
  try {
    const { id, username, password, fullName, email, role, assignedPlant, active } = req.body;
    if (!username || !fullName) {
      return res.status(400).json({ error: 'Username and Full Name are required' });
    }

    const userId = id || `usr-${Date.now()}`;
    const createdAt = new Date().toISOString();
    const pwd = password || 'password123';

    alasql('DELETE FROM users WHERE id = ?', [userId]);
    alasql('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      userId,
      username.trim(),
      pwd,
      fullName.trim(),
      email ? email.trim() : '',
      role || 'Plant User',
      assignedPlant || 'ALL',
      active !== undefined ? active : true,
      createdAt
    ]);

    res.json({ success: true, id: userId });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/users/:id', (req, res) => {
  try {
    const { id } = req.params;
    alasql('DELETE FROM users WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PLANTS API
app.get('/api/plants', (req, res) => {
  try {
    const raw = (alasql('SELECT * FROM plants ORDER BY unit ASC') || []) as any[];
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

app.post('/api/plants', (req, res) => {
  try {
    const { unit, plantHead, scmHead, coo, md } = req.body;
    if (!unit) {
      return res.status(400).json({ error: 'Plant Unit code is required' });
    }

    alasql('DELETE FROM plants WHERE unit = ?', [unit]);
    alasql('INSERT INTO plants VALUES (?, ?, ?, ?, ?)', [
      unit.trim(),
      plantHead || '',
      scmHead || '',
      coo || '',
      md || ''
    ]);

    res.json({ success: true, unit });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/plants/:unit', (req, res) => {
  try {
    const { unit } = req.params;
    alasql('DELETE FROM plants WHERE unit = ?', [unit]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GATE ENTRIES API
app.get('/api/gate-entries', (req, res) => {
  try {
    const entries = (alasql('SELECT * FROM gate_entries ORDER BY created_at DESC') || []) as any[];
    const allItems = (alasql('SELECT * FROM gate_entry_items') || []) as any[];

    const result = entries.map((e: any) => {
      const items = allItems
        .filter((i: any) => i.gate_entry_id === e.id)
        .map((i: any) => ({
          id: i.id,
          materialCode: i.material_code,
          materialDescription: i.material_description,
          uom: i.uom,
          unitPrice: i.unit_price,
          invQty: i.inv_qty,
          taxableAmt: i.taxable_amt,
          gstPercent: i.gst_percent,
          totalGstAmt: i.total_gst_amt,
          totalInvoiceAmt: i.total_invoice_amt
        }));

      return {
        id: e.id,
        plant: e.plant,
        gateEntryNo: e.gate_entry_no,
        gateEntryDate: e.gate_entry_date,
        supplierInvoiceNo: e.supplier_invoice_no,
        invoiceDate: e.invoice_date,
        supplierCode: e.supplier_code,
        supplierName: e.supplier_name,
        city: e.city || '',
        vehicleNo: e.vehicle_no,
        approvedBy: e.approved_by,
        entryType: e.entry_type || 'Delivery Challan (Pending Invoice)',
        sapGateEntryNo: e.sap_gate_entry_no || '',
        sapStatus: e.sap_status || 'Pending SAP Entry',
        sapPostingDate: e.sap_posting_date || '',
        sapInvoiceNo: e.sap_invoice_no || '',
        sapInvoiceAmt: e.sap_invoice_amt || 0,
        sapRemarks: e.sap_remarks || '',
        sapMatchedAt: e.sap_matched_at || '',
        status: e.status,
        grandTaxableAmt: e.grand_taxable,
        grandGstAmt: e.grand_gst,
        grandInvoiceAmt: e.grand_invoice,
        createdAt: e.created_at,
        items
      };
    });

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/gate-entries', (req, res) => {
  try {
    const record = req.body;
    if (!record || !record.plant || !record.supplierInvoiceNo || !record.supplierName) {
      return res.status(400).json({ error: 'Missing mandatory header fields' });
    }

    const id = record.id || `GE-${record.plant}-${Date.now()}`;
    const createdAt = record.createdAt || new Date().toISOString();

    alasql('DELETE FROM gate_entries WHERE id = ?', [id]);
    alasql('DELETE FROM gate_entry_items WHERE gate_entry_id = ?', [id]);

    alasql(
      'INSERT INTO gate_entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        id,
        record.plant,
        record.gateEntryNo,
        record.gateEntryDate,
        record.supplierInvoiceNo,
        record.invoiceDate,
        record.supplierCode || '',
        record.supplierName,
        record.city || '',
        record.vehicleNo || '',
        record.approvedBy || '',
        record.entryType || 'Delivery Challan (Pending Invoice)',
        record.sapGateEntryNo || '',
        record.sapStatus || (record.sapGateEntryNo ? 'Matched with SAP' : 'Pending SAP Entry'),
        record.sapPostingDate || '',
        record.sapInvoiceNo || '',
        record.sapInvoiceAmt || 0,
        record.sapRemarks || '',
        record.sapMatchedAt || '',
        record.status || 'Submitted',
        record.grandTaxableAmt || 0,
        record.grandGstAmt || 0,
        record.grandInvoiceAmt || 0,
        createdAt
      ]
    );

    if (Array.isArray(record.items)) {
      record.items.forEach((item: any, idx: number) => {
        const itemId = item.id || `item-${id}-${idx + 1}`;
        alasql(
          'INSERT INTO gate_entry_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            itemId,
            id,
            item.materialCode || '',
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
      });
    }

    res.json({ success: true, id, gateEntryNo: record.gateEntryNo });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// SAP RECONCILIATION & MATCHING ENGINE API
app.post('/api/sap/reconcile', (req, res) => {
  try {
    const { rows, applyToDatabase } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Array of SAP rows is required' });
    }

    const allPortalEntries = (alasql('SELECT * FROM gate_entries') || []) as any[];
    const allItems = (alasql('SELECT * FROM gate_entry_items') || []) as any[];

    // Helper to normalize strings for matching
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

      // Find matching portal record
      let matchedPortal = allPortalEntries.find((p: any) => {
        const normPortalInv = normalize(p.supplier_invoice_no);
        const normPortalGe = normalize(p.gate_entry_no);
        const plantMatch = !sapPlant || sapPlant === 'ALL' || p.plant === sapPlant;

        // Exact or normalized invoice/challan match
        if (normPortalInv && (normPortalInv === normSapDoc || normPortalInv.includes(normSapDoc) || normSapDoc.includes(normPortalInv)) && plantMatch) {
          return true;
        }

        // Match by Portal Gate Entry No referenced in SAP
        if (normPortalGe && normSapDoc && (normPortalGe === normSapDoc || normSapDoc.includes(normPortalGe))) {
          return true;
        }

        return false;
      });

      if (matchedPortal) {
        matchedPortalIds.add(matchedPortal.id);

        const portalTotal = Number(matchedPortal.grand_invoice || 0);
        const sapTotal = Number(sapRow.sapInvoiceAmt || 0);
        const difference = sapTotal > 0 ? Math.abs(portalTotal - sapTotal) : 0;
        const isDiscrepancy = sapTotal > 0 && difference > 2.0; // ₹2 threshold for minor rounding

        const matchStatus = isDiscrepancy ? 'DISCREPANCY' : 'MATCHED';
        if (isDiscrepancy) discrepancyCount++;
        else exactMatchCount++;

        const portalItems = allItems.filter((i: any) => i.gate_entry_id === matchedPortal.id);

        const portalRecordObj = {
          id: matchedPortal.id,
          plant: matchedPortal.plant,
          gateEntryNo: matchedPortal.gate_entry_no,
          gateEntryDate: matchedPortal.gate_entry_date,
          supplierInvoiceNo: matchedPortal.supplier_invoice_no,
          invoiceDate: matchedPortal.invoice_date,
          supplierCode: matchedPortal.supplier_code,
          supplierName: matchedPortal.supplier_name,
          city: matchedPortal.city,
          vehicleNo: matchedPortal.vehicle_no,
          approvedBy: matchedPortal.approved_by,
          entryType: matchedPortal.entry_type,
          sapGateEntryNo: matchedPortal.sap_gate_entry_no,
          sapStatus: matchedPortal.sap_status,
          grandTaxableAmt: matchedPortal.grand_taxable,
          grandGstAmt: matchedPortal.grand_gst,
          grandInvoiceAmt: matchedPortal.grand_invoice,
          items: portalItems
        };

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

        // If applyToDatabase is requested, update SQL table
        if (applyToDatabase) {
          const newSapStatus = isDiscrepancy ? 'Amount Discrepancy' : 'Matched with SAP';
          const postingDate = sapRow.sapPostingDate || new Date().toISOString().split('T')[0];
          const matchedAt = new Date().toISOString();

          alasql(
            'UPDATE gate_entries SET sap_gate_entry_no = ?, sap_status = ?, sap_posting_date = ?, sap_invoice_no = ?, sap_invoice_amt = ?, sap_remarks = ?, sap_matched_at = ? WHERE id = ?',
            [
              sapRow.sapGateEntryNo || matchedPortal.sap_gate_entry_no,
              newSapStatus,
              postingDate,
              sapRow.challanOrInvoiceNo || matchedPortal.supplier_invoice_no,
              sapTotal > 0 ? sapTotal : matchedPortal.grand_invoice,
              sapRow.remarks || `Matched with SAP Doc #${sapRow.sapGateEntryNo}`,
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
          matchDetails: 'No corresponding Gate Entry found in portal for this SAP invoice/challan number'
        });
      }
    }

    // Also identify portal records that were NOT matched by this SAP dump
    const unmatchedPortalCount = allPortalEntries.length - matchedPortalIds.size;

    res.json({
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
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Single Manual Link / Update SAP Gate Entry No
app.post('/api/sap/link-single', (req, res) => {
  try {
    const { id, sapGateEntryNo, sapPostingDate, sapRemarks, sapInvoiceAmt } = req.body;
    if (!id || !sapGateEntryNo) {
      return res.status(400).json({ error: 'Gate Entry ID and SAP Gate Entry Number are required' });
    }

    const matchedAt = new Date().toISOString();
    alasql(
      'UPDATE gate_entries SET sap_gate_entry_no = ?, sap_status = ?, sap_posting_date = ?, sap_invoice_amt = ?, sap_remarks = ?, sap_matched_at = ? WHERE id = ?',
      [
        sapGateEntryNo.trim(),
        'Matched with SAP',
        sapPostingDate || new Date().toISOString().split('T')[0],
        Number(sapInvoiceAmt || 0),
        sapRemarks || 'Manually reconciled by user',
        matchedAt,
        id
      ]
    );

    res.json({ success: true, id, sapGateEntryNo });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/gate-entries/:id', (req, res) => {
  try {
    const { id } = req.params;
    alasql('DELETE FROM gate_entries WHERE id = ?', [id]);
    alasql('DELETE FROM gate_entry_items WHERE gate_entry_id = ?', [id]);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Execute raw SQL endpoint for admin database queries
app.post('/api/sql/execute', (req, res) => {
  const startTime = Date.now();
  try {
    const { sql } = req.body;
    if (!sql || typeof sql !== 'string') {
      return res.status(400).json({ error: 'SQL query string is required' });
    }

    const queryResult = alasql(sql);
    const executionTimeMs = Date.now() - startTime;

    if (Array.isArray(queryResult)) {
      let columns: string[] = [];
      let rows = queryResult;

      if (rows.length > 0 && typeof rows[0] === 'object' && rows[0] !== null) {
        columns = Object.keys(rows[0]);
      } else {
        columns = ['result'];
        rows = rows.map(val => ({ result: typeof val === 'object' ? JSON.stringify(val) : val }));
      }

      return res.json({
        columns,
        rows,
        rowCount: rows.length,
        executionTimeMs
      });
    } else {
      return res.json({
        columns: ['affected_rows'],
        rows: [{ affected_rows: queryResult }],
        rowCount: typeof queryResult === 'number' ? queryResult : 1,
        executionTimeMs
      });
    }
  } catch (err: any) {
    res.status(400).json({ error: err.message, executionTimeMs: Date.now() - startTime });
  }
});

// Reset SQL DB
app.post('/api/sql/reset', (req, res) => {
  try {
    alasql('DROP TABLE IF EXISTS gate_entries');
    alasql('DROP TABLE IF EXISTS gate_entry_items');
    alasql('DROP TABLE IF EXISTS suppliers');
    alasql('DROP TABLE IF EXISTS materials');
    alasql('DROP TABLE IF EXISTS approvers');
    alasql('DROP TABLE IF EXISTS plants');
    alasql('DROP TABLE IF EXISTS users');

    initSQLDatabase();
    res.json({ success: true, message: 'SQL Database reset and seeded successfully' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Vite middleware and static server
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
