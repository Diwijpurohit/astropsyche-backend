import initSqlJs, { Database } from 'sql.js';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

dotenv.config();

const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, '../../astropsyche.db');

let db: Database;

function saveDB() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

export function getDB(): Database {
  return db;
}

// Wrap sql.js DB in a better-sqlite3-like sync API
export function run(sql: string, params: any[] = []) {
  db.run(sql, params);
  saveDB();
}

export function get(sql: string, params: any[] = []): any {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  if (stmt.step()) {
    const row = stmt.getAsObject();
    stmt.free();
    return row;
  }
  stmt.free();
  return undefined;
}

export function all(sql: string, params: any[] = []): any[] {
  const stmt = db.prepare(sql);
  const rows: any[] = [];
  stmt.bind(params);
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

export async function initDB() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`PRAGMA journal_mode = WAL;`);

  db.run(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'astrologer',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS clients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    date_of_birth TEXT,
    time_of_birth TEXT,
    place_of_birth TEXT,
    notes TEXT,
    kundli_pdf TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    duration INTEGER DEFAULT 60,
    type TEXT DEFAULT 'online',
    status TEXT DEFAULT 'scheduled',
    notes TEXT,
    reminder_sent INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS consultations (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    appointment_id TEXT,
    date TEXT NOT NULL,
    predictions TEXT,
    remedies TEXT,
    notes TEXT,
    audio_file TEXT,
    ai_notes TEXT,
    attachments TEXT DEFAULT '[]',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    consultation_id TEXT,
    amount REAL NOT NULL,
    status TEXT DEFAULT 'pending',
    method TEXT,
    description TEXT,
    invoice_number TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS followups (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    due_date TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    notification_sent INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    plan TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    amount REAL NOT NULL,
    status TEXT DEFAULT 'active',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  // Seed admin user
  const existing = get('SELECT id FROM users WHERE email = ?', ['admin@astropsyche.com']);
  if (!existing) {
    const hash = bcrypt.hashSync('admin123', 10);
    run('INSERT INTO users (id, name, email, password, role) VALUES (?, ?, ?, ?, ?)', [
      uuidv4(), 'Admin Astrologer', 'admin@astropsyche.com', hash, 'admin'
    ]);
  }

  // Seed sample data
  const countRow = get('SELECT COUNT(*) as count FROM clients', []);
  const clientCount = countRow ? Number(countRow['COUNT(*)'] ?? countRow.count ?? 0) : 0;

  if (clientCount === 0) {
    const sampleClients = [
      { name: 'Priya Sharma', phone: '+91 98765 43210', email: 'priya@example.com', dob: '1990-05-15', tob: '10:30', pob: 'Mumbai, Maharashtra' },
      { name: 'Rahul Verma', phone: '+91 87654 32109', email: 'rahul@example.com', dob: '1985-11-22', tob: '14:45', pob: 'Delhi, India' },
      { name: 'Anita Patel', phone: '+91 76543 21098', email: 'anita@example.com', dob: '1995-03-08', tob: '06:15', pob: 'Ahmedabad, Gujarat' },
      { name: 'Vikram Singh', phone: '+91 65432 10987', email: 'vikram@example.com', dob: '1988-07-30', tob: '22:00', pob: 'Jaipur, Rajasthan' },
      { name: 'Meera Nair', phone: '+91 54321 09876', email: 'meera@example.com', dob: '1992-12-01', tob: '08:20', pob: 'Kochi, Kerala' },
    ];
    const clientIds: string[] = [];
    for (const c of sampleClients) {
      const id = uuidv4();
      clientIds.push(id);
      run('INSERT INTO clients (id, name, phone, email, date_of_birth, time_of_birth, place_of_birth) VALUES (?,?,?,?,?,?,?)',
        [id, c.name, c.phone, c.email, c.dob, c.tob, c.pob]);
    }

    const now = new Date();
    const fmt = (d: Date) => d.toISOString().split('T')[0];
    const addDays = (d: Date, n: number) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };

    const sampleAppointments = [
      { client_id: clientIds[0], title: 'Annual Kundli Reading', date: fmt(addDays(now, 1)), time: '10:00', type: 'online', status: 'scheduled' },
      { client_id: clientIds[1], title: 'Career & Finance Consultation', date: fmt(addDays(now, 1)), time: '14:00', type: 'in-person', status: 'scheduled' },
      { client_id: clientIds[2], title: 'Marriage Compatibility Check', date: fmt(addDays(now, 2)), time: '11:00', type: 'online', status: 'scheduled' },
      { client_id: clientIds[3], title: 'Health & Wellbeing Reading', date: fmt(addDays(now, 3)), time: '16:00', type: 'online', status: 'scheduled' },
      { client_id: clientIds[4], title: 'Transit Analysis', date: fmt(addDays(now, -2)), time: '09:00', type: 'in-person', status: 'completed' },
    ];
    for (const a of sampleAppointments) {
      run('INSERT INTO appointments (id, client_id, title, date, time, type, status) VALUES (?,?,?,?,?,?,?)',
        [uuidv4(), a.client_id, a.title, a.date, a.time, a.type, a.status]);
    }

    const samplePayments = [
      { client_id: clientIds[0], amount: 2500, status: 'paid', method: 'UPI', description: 'Annual Kundli Reading' },
      { client_id: clientIds[1], amount: 1500, status: 'paid', method: 'Bank Transfer', description: 'Career Consultation' },
      { client_id: clientIds[2], amount: 3000, status: 'pending', method: null, description: 'Marriage Compatibility' },
      { client_id: clientIds[3], amount: 1200, status: 'paid', method: 'Cash', description: 'Health Reading' },
      { client_id: clientIds[4], amount: 2000, status: 'pending', method: null, description: 'Transit Analysis' },
    ];
    for (const p of samplePayments) {
      run('INSERT INTO payments (id, client_id, amount, status, method, description, invoice_number) VALUES (?,?,?,?,?,?,?)',
        [uuidv4(), p.client_id, p.amount, p.status, p.method, p.description, `INV-${Date.now()}-${Math.floor(Math.random() * 1000)}`]);
    }

    const sampleFollowups = [
      { client_id: clientIds[0], type: 'transit', title: 'Saturn Transit Update', description: 'Check Saturn transit effect on career', due_date: fmt(addDays(now, 5)) },
      { client_id: clientIds[1], type: 'annual', title: 'Annual Reading Due', description: 'Yearly comprehensive reading', due_date: fmt(addDays(now, -1)) },
      { client_id: clientIds[2], type: 'gemstone', title: 'Gemstone Follow-up', description: 'Check if Blue Sapphire is working', due_date: fmt(addDays(now, 7)) },
      { client_id: clientIds[3], type: 'pooja', title: 'Mangal Shanti Pooja', description: 'Schedule Mars pacification ritual', due_date: fmt(now) },
    ];
    for (const f of sampleFollowups) {
      run('INSERT INTO followups (id, client_id, type, title, description, due_date) VALUES (?,?,?,?,?,?)',
        [uuidv4(), f.client_id, f.type, f.title, f.description, f.due_date]);
    }

    run('INSERT INTO consultations (id, client_id, date, predictions, remedies, notes) VALUES (?,?,?,?,?,?)', [
      uuidv4(), clientIds[4], fmt(addDays(now, -2)),
      'Jupiter transiting 10th house — excellent career opportunities in next 3 months. Mars in 6th house gives energy for competitive work.',
      'Wear Yellow Sapphire on index finger. Offer water to Sun every morning. Donate yellow items on Thursdays.',
      'Client is going through Saturn Mahadasha. Need to monitor closely.'
    ]);

    saveDB();
  }

  console.log('✅ Database initialized');
}
