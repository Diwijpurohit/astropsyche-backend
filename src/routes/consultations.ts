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
  const { client_id, page = '1', limit = '20' } = req.query as any;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  let sql = `SELECT c.*, cl.name as client_name FROM consultations c JOIN clients cl ON c.client_id = cl.id WHERE 1=1`;
  const params: any[] = [];
  if (client_id) { sql += ` AND c.client_id = ?`; params.push(client_id); }
  sql += ' ORDER BY c.date DESC LIMIT ? OFFSET ?';
  params.push(parseInt(limit), offset);
  res.json(all(sql, params));
});

router.get('/:id', (req, res) => {
  const c = get(`SELECT c.*, cl.name as client_name FROM consultations c JOIN clients cl ON c.client_id = cl.id WHERE c.id = ?`, [req.params.id]);
  if (!c) return res.status(404).json({ error: 'Not found' });
  res.json(c);
});

router.post('/', (req, res) => {
  const { client_id, appointment_id, date, predictions, remedies, notes, ai_notes } = req.body;
  const id = uuidv4();
  run('INSERT INTO consultations (id, client_id, appointment_id, date, predictions, remedies, notes, ai_notes) VALUES (?,?,?,?,?,?,?,?)',
    [id, client_id, appointment_id || null, date, predictions || null, remedies || null, notes || null, ai_notes || null]);
  res.json(get(`SELECT c.*, cl.name as client_name FROM consultations c JOIN clients cl ON c.client_id = cl.id WHERE c.id = ?`, [id]));
});

router.put('/:id', (req, res) => {
  const { date, predictions, remedies, notes, ai_notes } = req.body;
  run('UPDATE consultations SET date=?, predictions=?, remedies=?, notes=?, ai_notes=? WHERE id=?',
    [date, predictions || null, remedies || null, notes || null, ai_notes || null, req.params.id]);
  res.json(get(`SELECT c.*, cl.name as client_name FROM consultations c JOIN clients cl ON c.client_id = cl.id WHERE c.id = ?`, [req.params.id]));
});

router.delete('/:id', (req, res) => {
  run('DELETE FROM consultations WHERE id = ?', [req.params.id]);
  res.json({ message: 'Deleted' });
});

router.post('/:id/transcribe', upload.single('audio'), (req, res) => {
  const mockTranscription = `[AI Transcribed Notes]\n\nClient is going through a significant Saturn return period. Key planetary positions:\n\n• Saturn in 7th house causing delays in marriage/partnership\n• Jupiter transiting 10th house - career opportunities expected in next 3 months\n• Rahu-Ketu axis affecting health - advised to strengthen Mars\n\nRemedies suggested:\n• Wear Blue Sapphire (Neelam) after testing\n• Donate black sesame seeds on Saturdays\n• Chant Shani Beej Mantra 108 times daily\n\nNext consultation recommended in 3 months.`;

  if (req.file) {
    run('UPDATE consultations SET audio_file = ?, ai_notes = ? WHERE id = ?', [req.file.filename, mockTranscription, req.params.id]);
  } else {
    run('UPDATE consultations SET ai_notes = ? WHERE id = ?', [mockTranscription, req.params.id]);
  }
  res.json({ transcription: mockTranscription });
});

export default router;
