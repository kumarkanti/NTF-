import React, { useState } from 'react';
import { Download, Database, Server, Terminal, CheckCircle2, ShieldCheck, FileCode, Copy } from 'lucide-react';

export const HostingerDeploymentModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const [copiedSection, setCopiedSection] = useState<string | null>(null);

  if (!isOpen) return null;

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(id);
    setTimeout(() => setCopiedSection(null), 2500);
  };

  const sqlSchema = `-- ==========================================================
-- NTF INDIA PVT. LTD. - COMPLETE POSTGRESQL DATABASE SCHEMA
-- Compatible with Hostinger VPS / Ubuntu 24.04 PostgreSQL
-- ==========================================================

CREATE USER ntf_user WITH ENCRYPTED PASSWORD '<SET_STRONG_PASSWORD>';
CREATE DATABASE ntf_db OWNER ntf_user;
GRANT ALL PRIVILEGES ON DATABASE ntf_db TO ntf_user;

\\c ntf_db;

-- 1. Plants Master
CREATE TABLE IF NOT EXISTS plant_masters (
    id SERIAL PRIMARY KEY,
    unit VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL,
    state VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Users & RBAC Master
CREATE TABLE IF NOT EXISTS portal_users (
    id VARCHAR(50) PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL,
    assigned_plant VARCHAR(50) NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Supplier Master
CREATE TABLE IF NOT EXISTS supplier_masters (
    id SERIAL PRIMARY KEY,
    vendor_code VARCHAR(100) UNIQUE NOT NULL,
    vendor_name VARCHAR(255) NOT NULL,
    gst_number VARCHAR(50),
    city VARCHAR(100),
    state VARCHAR(100),
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Material Master
CREATE TABLE IF NOT EXISTS material_masters (
    id SERIAL PRIMARY KEY,
    item_code VARCHAR(100) UNIQUE NOT NULL,
    item_description TEXT NOT NULL,
    hsn_code VARCHAR(50),
    unit VARCHAR(20),
    gst_rate NUMERIC(5,2),
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Approver Master
CREATE TABLE IF NOT EXISTS approver_masters (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    designation VARCHAR(150) NOT NULL,
    plant VARCHAR(50),
    email VARCHAR(255),
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. Gate Entry Transactions Table
CREATE TABLE IF NOT EXISTS gate_entries (
    id VARCHAR(100) PRIMARY KEY,
    gate_entry_no VARCHAR(100) UNIQUE NOT NULL,
    financial_year VARCHAR(20) NOT NULL,
    plant VARCHAR(50) NOT NULL,
    entry_date DATE NOT NULL,
    entry_time VARCHAR(20) NOT NULL,
    entry_type VARCHAR(50) DEFAULT 'Tax Invoice',
    supplier_code VARCHAR(100),
    supplier_name VARCHAR(255) NOT NULL,
    supplier_invoice_no VARCHAR(100) NOT NULL,
    invoice_date DATE NOT NULL,
    po_number VARCHAR(100),
    vehicle_no VARCHAR(50),
    transporter_name VARCHAR(255),
    lr_no VARCHAR(100),
    lr_date DATE,
    grand_taxable_amt NUMERIC(15,2) DEFAULT 0,
    grand_gst_amt NUMERIC(15,2) DEFAULT 0,
    grand_invoice_amt NUMERIC(15,2) DEFAULT 0,
    approved_by VARCHAR(255),
    sap_gate_entry_no VARCHAR(100),
    sap_posting_date DATE,
    sap_status VARCHAR(100) DEFAULT 'Pending SAP Entry',
    remarks TEXT,
    items JSONB NOT NULL DEFAULT '[]',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Default NTF Plants Insertion
INSERT INTO plant_masters (unit, name, location, state) VALUES
('1001', 'NTF (India) Pvt. Ltd. - Plant 1', 'Plot No. 1, Sector 3, IMT Manesar, Gurugram', 'Haryana'),
('1002', 'NTF (India) Pvt. Ltd. - Plant 2', 'Plot No. 24, Industrial Area, Dharuhera', 'Haryana'),
('1003', 'NTF (India) Pvt. Ltd. - Plant 3', 'Bawal Industrial Area, Rewari', 'Haryana'),
('1005', 'NTF (India) Pvt. Ltd. - Plant 5', 'Sector 8, IMT Manesar, Gurugram', 'Haryana'),
('1006', 'NTF (India) Pvt. Ltd. - Plant 6', 'Sri City, Tada', 'Andhra Pradesh')
ON CONFLICT (unit) DO NOTHING;
`;

  const hostingerCommands = `# ==========================================================
# 1-CLICK HOSTINGER VPS SETUP COMMANDS FOR NTF INDIA PORTAL
# ==========================================================

# 1. Update system & Install Node.js 20, PostgreSQL, Nginx, PM2
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs git unzip nginx postgresql postgresql-contrib
sudo npm install -g pm2

# 2. Setup PostgreSQL Database
sudo -u postgres psql -f /var/www/ntf-gate-entry/ntf_schema.sql

# 3. Setup Application Directory
mkdir -p /var/www/ntf-gate-entry
cd /var/www/ntf-gate-entry

# 4. Unzip Application Package (uploaded via File Manager / SCP)
unzip ntf-gate-entry-portal-source.zip -d /var/www/ntf-gate-entry

# 5. Install Dependencies & Build
npm install
npm run build

# 6. Start Application 24/7 with PM2
pm2 start dist/server.cjs --name ntf-portal
pm2 startup
pm2 save

# 7. Configure Nginx Reverse Proxy (Accessible via IP or Domain without VPN)
cat << 'EOF' | sudo tee /etc/nginx/sites-available/ntf-portal
server {
    listen 80;
    server_name _;
    client_max_body_size 50M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF

sudo ln -sf /etc/nginx/sites-available/ntf-portal /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl restart nginx
`;

  const downloadSqlFile = () => {
    const blob = new Blob([sqlSchema], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ntf_postgres_schema.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadGuide = () => {
    const blob = new Blob([hostingerCommands], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hostinger_setup_commands.sh';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-sky-200 max-w-3xl w-full p-6 max-h-[90vh] flex flex-col my-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Download App ZIP & Hostinger Package</h2>
              <p className="text-xs text-slate-500">NTF India Multi-Plant Gate Entry Portal Deployment Suite</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-2 rounded-lg hover:bg-slate-100 transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Content Body */}
        <div className="space-y-6 py-4 overflow-y-auto flex-1 pr-1 text-sm text-slate-700">
          {/* Main 1-Click Source ZIP Download */}
          <div className="p-4 bg-gradient-to-r from-blue-50 to-sky-50 rounded-xl border border-blue-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold text-blue-900 uppercase tracking-wider block mb-0.5">
                📦 Complete Source Code Package
              </span>
              <h3 className="font-bold text-slate-900 text-base">ntf-gate-entry-portal-source.zip</h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Includes all frontend forms, multi-plant routing, SAP uploader, backend server, and configurations.
              </p>
            </div>
            <a
              href="/ntf-gate-entry-portal-source.zip"
              download="ntf-gate-entry-portal-source.zip"
              className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-md hover:shadow-lg transition-all shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download ZIP File
            </a>
          </div>

          {/* Database SQL Exporter */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-emerald-600" />
                <h4 className="font-bold text-slate-900">PostgreSQL Database Schema (`ntf_db`)</h4>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyToClipboard(sqlSchema, 'sql')}
                  className="px-3 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedSection === 'sql' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700 font-bold">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy SQL
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={downloadSqlFile}
                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .SQL
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-500 mb-2">
              Creates `plant_masters`, `portal_users`, `supplier_masters`, `material_masters`, `approver_masters`, and `gate_entries` tables.
            </p>
            <pre className="bg-slate-900 text-slate-200 p-3 rounded-lg text-[11px] font-mono overflow-x-auto max-h-36 border border-slate-800">
              {sqlSchema.slice(0, 500)}...
            </pre>
          </div>

          {/* Hostinger Linux Terminal Commands */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-purple-600" />
                <h4 className="font-bold text-slate-900">Hostinger Mumbai VPS 1-Click Terminal Script</h4>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyToClipboard(hostingerCommands, 'sh')}
                  className="px-3 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedSection === 'sh' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700 font-bold">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Commands
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={downloadGuide}
                  className="px-3 py-1 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .SH
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-500 mb-2">
              Run these commands in Hostinger's web terminal to install Node.js 20, PostgreSQL, PM2, and Nginx.
            </p>
            <pre className="bg-slate-900 text-emerald-400 p-3 rounded-lg text-[11px] font-mono overflow-x-auto max-h-36 border border-slate-800">
              {hostingerCommands.slice(0, 450)}...
            </pre>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <span>Ready for Hostinger India (Mumbai Server) • No VPN required</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
