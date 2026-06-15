import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { get, run, all } from '../db';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get('/', (req, res) => {
  const { status, client_id, month, year } = req.query as any;
  let sql = `SELECT p.*, c.name as client_name FROM payments p JOIN clients c ON p.client_id = c.id WHERE 1=1`;
  const params: any[] = [];
  if (status) { sql += ` AND p.status = ?`; params.push(status); }
  if (client_id) { sql += ` AND p.client_id = ?`; params.push(client_id); }
  if (month && year) {
    sql += ` AND substr(p.created_at, 1, 7) = ?`;
    params.push(`${year}-${String(month).padStart(2, '0')}`);
  }
  sql += ' ORDER BY p.created_at DESC';
  res.json(all(sql, params));
});

router.get('/summary', (req, res) => {
  const paid = get('SELECT SUM(amount) as total FROM payments WHERE status = ?', ['paid']);
  const pending = get('SELECT SUM(amount) as total FROM payments WHERE status = ?', ['pending']);
  const thisMonth = (() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return get('SELECT SUM(amount) as total FROM payments WHERE status = ? AND substr(created_at,1,7) = ?', ['paid', ym]);
  })();
  res.json({
    totalPaid: Number(paid?.total ?? 0),
    totalPending: Number(pending?.total ?? 0),
    thisMonth: Number(thisMonth?.total ?? 0),
  });
});

router.post('/', (req, res) => {
  const { client_id, consultation_id, amount, status, method, description } = req.body;
  const id = uuidv4();
  const invoiceNum = `INV-${Date.now()}`;
  run('INSERT INTO payments (id, client_id, consultation_id, amount, status, method, description, invoice_number) VALUES (?,?,?,?,?,?,?,?)',
    [id, client_id, consultation_id || null, amount, status || 'pending', method || null, description || null, invoiceNum]);
  res.json(get(`SELECT p.*, c.name as client_name FROM payments p JOIN clients c ON p.client_id = c.id WHERE p.id = ?`, [id]));
});

router.put('/:id', (req, res) => {
  const { status, amount, method, description } = req.body;
  run('UPDATE payments SET status=?, amount=?, method=?, description=? WHERE id=?',
    [status, amount, method || null, description || null, req.params.id]);
  res.json(get(`SELECT p.*, c.name as client_name FROM payments p JOIN clients c ON p.client_id = c.id WHERE p.id = ?`, [req.params.id]));
});

router.delete('/:id', (req, res) => {
  run('DELETE FROM payments WHERE id = ?', [req.params.id]);
  res.json({ message: 'Deleted' });
});

router.get('/reports/monthly', (req, res) => {
  // Generate last 6 months of data
  const rows: any[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const paid = get('SELECT SUM(amount) as total, COUNT(*) as count FROM payments WHERE status = ? AND substr(created_at,1,7) = ?', ['paid', ym]);
    const pending = get('SELECT SUM(amount) as total FROM payments WHERE status = ? AND substr(created_at,1,7) = ?', ['pending', ym]);
    rows.push({
      month: ym,
      paid: Number(paid?.total ?? 0),
      pending: Number(pending?.total ?? 0),
      total_invoices: Number(paid?.count ?? 0),
    });
  }
  res.json(rows);
});

export default router;
