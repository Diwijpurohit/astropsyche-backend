import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { get, run, all } from '../db';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get('/', (req, res) => {
  const { status, client_id, type } = req.query as any;
  let sql = `SELECT f.*, c.name as client_name, c.phone as client_phone, c.email as client_email
             FROM followups f JOIN clients c ON f.client_id = c.id WHERE 1=1`;
  const params: any[] = [];
  if (status) { sql += ` AND f.status = ?`; params.push(status); }
  if (client_id) { sql += ` AND f.client_id = ?`; params.push(client_id); }
  if (type) { sql += ` AND f.type = ?`; params.push(type); }
  sql += ' ORDER BY f.due_date ASC';
  res.json(all(sql, params));
});

router.post('/', (req, res) => {
  const { client_id, type, title, description, due_date } = req.body;
  const id = uuidv4();
  run('INSERT INTO followups (id, client_id, type, title, description, due_date) VALUES (?,?,?,?,?,?)',
    [id, client_id, type, title, description || null, due_date]);
  res.json(get(`SELECT f.*, c.name as client_name FROM followups f JOIN clients c ON f.client_id = c.id WHERE f.id = ?`, [id]));
});

router.put('/:id', (req, res) => {
  const { type, title, description, due_date, status } = req.body;
  run('UPDATE followups SET type=?, title=?, description=?, due_date=?, status=? WHERE id=?',
    [type, title, description || null, due_date, status, req.params.id]);
  res.json(get(`SELECT f.*, c.name as client_name FROM followups f JOIN clients c ON f.client_id = c.id WHERE f.id = ?`, [req.params.id]));
});

router.delete('/:id', (req, res) => {
  run('DELETE FROM followups WHERE id = ?', [req.params.id]);
  res.json({ message: 'Deleted' });
});

router.post('/:id/send-notification', (req, res) => {
  const f = get(`SELECT f.*, c.name as client_name, c.phone FROM followups f JOIN clients c ON f.client_id = c.id WHERE f.id = ?`, [req.params.id]);
  if (!f) return res.status(404).json({ error: 'Not found' });
  run('UPDATE followups SET notification_sent = 1 WHERE id = ?', [req.params.id]);
  console.log(`[NOTIFICATION] Sent to ${f.client_name} (${f.phone}): ${f.title}`);
  res.json({ message: `Notification sent to ${f.client_name}` });
});

export default router;
