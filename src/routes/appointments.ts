import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { get, run, all } from '../db';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get('/', (req, res) => {
  const { month, year, client_id, status } = req.query as any;

  let sql = `SELECT a.id, a.client_id, a.title, a.date, a.time, a.duration, a.type, a.status, a.notes, a.reminder_sent, a.created_at,
             c.name as client_name, c.phone as client_phone, c.email as client_email
             FROM appointments a JOIN clients c ON a.client_id = c.id WHERE 1=1`;
  const params: any[] = [];

  if (month && year) {
    sql += ` AND substr(a.date, 1, 7) = ?`;
    params.push(`${year}-${String(month).padStart(2, '0')}`);
  }
  if (client_id) { sql += ` AND a.client_id = ?`; params.push(client_id); }
  if (status) { sql += ` AND a.status = ?`; params.push(status); }
  sql += ' ORDER BY a.date ASC, a.time ASC';

  res.json(all(sql, params));
});

router.post('/', (req, res) => {
  const { client_id, title, date, time, duration, type, notes } = req.body;
  const id = uuidv4();
  run('INSERT INTO appointments (id, client_id, title, date, time, duration, type, notes) VALUES (?,?,?,?,?,?,?,?)',
    [id, client_id, title, date, time, duration || 60, type || 'online', notes || null]);
  const appt = get(`SELECT a.*, c.name as client_name, c.phone as client_phone FROM appointments a JOIN clients c ON a.client_id = c.id WHERE a.id = ?`, [id]);
  res.json(appt);
});

router.put('/:id', (req, res) => {
  const { title, date, time, duration, type, status, notes } = req.body;
  run('UPDATE appointments SET title=?, date=?, time=?, duration=?, type=?, status=?, notes=? WHERE id=?',
    [title, date, time, duration, type, status, notes || null, req.params.id]);
  const appt = get(`SELECT a.*, c.name as client_name FROM appointments a JOIN clients c ON a.client_id = c.id WHERE a.id = ?`, [req.params.id]);
  res.json(appt);
});

router.delete('/:id', (req, res) => {
  run('DELETE FROM appointments WHERE id = ?', [req.params.id]);
  res.json({ message: 'Appointment deleted' });
});

router.post('/:id/send-reminder', (req, res) => {
  const appt = get(`SELECT a.*, c.name as client_name, c.phone, c.email FROM appointments a JOIN clients c ON a.client_id = c.id WHERE a.id = ?`, [req.params.id]);
  if (!appt) return res.status(404).json({ error: 'Not found' });
  run('UPDATE appointments SET reminder_sent = 1 WHERE id = ?', [req.params.id]);
  console.log(`[REMINDER] Sent to ${appt.client_name} (${appt.phone}) for ${appt.date} at ${appt.time}`);
  res.json({ message: `Reminder sent to ${appt.client_name}` });
});

export default router;
