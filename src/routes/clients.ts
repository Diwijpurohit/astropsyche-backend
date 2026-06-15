import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { get, run, all } from '../db';
import { authenticate } from '../middleware/auth';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const router = Router();
const uploadDir = path.join(__dirname, '../../../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({ dest: uploadDir });

router.use(authenticate);

router.get('/', (req, res) => {
  const { search, page = '1', limit = '20' } = req.query as any;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const lim = parseInt(limit);

  let clients: any[];
  let total: number;

  if (search) {
    const s = `%${search}%`;
    clients = all('SELECT * FROM clients WHERE name LIKE ? OR email LIKE ? OR phone LIKE ? ORDER BY created_at DESC LIMIT ? OFFSET ?', [s, s, s, lim, offset]);
    const row = get('SELECT COUNT(*) as count FROM clients WHERE name LIKE ? OR email LIKE ? OR phone LIKE ?', [s, s, s]);
    total = row ? Number(row.count ?? row['COUNT(*)'] ?? 0) : 0;
  } else {
    clients = all('SELECT * FROM clients ORDER BY created_at DESC LIMIT ? OFFSET ?', [lim, offset]);
    const row = get('SELECT COUNT(*) as count FROM clients', []);
    total = row ? Number(row.count ?? row['COUNT(*)'] ?? 0) : 0;
  }

  res.json({ clients, total, page: parseInt(page), limit: lim });
});

router.get('/:id', (req, res) => {
  const client = get('SELECT * FROM clients WHERE id = ?', [req.params.id]);
  if (!client) return res.status(404).json({ error: 'Client not found' });

  const appointments = all('SELECT * FROM appointments WHERE client_id = ? ORDER BY date DESC', [req.params.id]);
  const consultations = all('SELECT * FROM consultations WHERE client_id = ? ORDER BY date DESC', [req.params.id]);
  const payments = all('SELECT * FROM payments WHERE client_id = ? ORDER BY created_at DESC', [req.params.id]);
  const followups = all('SELECT * FROM followups WHERE client_id = ? ORDER BY due_date ASC', [req.params.id]);

  res.json({ client, appointments, consultations, payments, followups });
});

router.post('/', (req, res) => {
  const { name, phone, email, date_of_birth, time_of_birth, place_of_birth, notes } = req.body;
  const id = uuidv4();
  run('INSERT INTO clients (id, name, phone, email, date_of_birth, time_of_birth, place_of_birth, notes) VALUES (?,?,?,?,?,?,?,?)',
    [id, name, phone || null, email || null, date_of_birth || null, time_of_birth || null, place_of_birth || null, notes || null]);
  const client = get('SELECT * FROM clients WHERE id = ?', [id]);
  res.json(client);
});

router.put('/:id', (req, res) => {
  const { name, phone, email, date_of_birth, time_of_birth, place_of_birth, notes } = req.body;
  run('UPDATE clients SET name=?, phone=?, email=?, date_of_birth=?, time_of_birth=?, place_of_birth=?, notes=? WHERE id=?',
    [name, phone || null, email || null, date_of_birth || null, time_of_birth || null, place_of_birth || null, notes || null, req.params.id]);
  const client = get('SELECT * FROM clients WHERE id = ?', [req.params.id]);
  res.json(client);
});

router.delete('/:id', (req, res) => {
  run('DELETE FROM clients WHERE id = ?', [req.params.id]);
  res.json({ message: 'Client deleted' });
});

router.post('/:id/upload-kundli', upload.single('kundli'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  run('UPDATE clients SET kundli_pdf = ? WHERE id = ?', [req.file.filename, req.params.id]);
  res.json({ filename: req.file.filename });
});

export default router;
