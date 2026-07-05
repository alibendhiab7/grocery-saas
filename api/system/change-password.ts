import type { VercelRequest, VercelResponse } from '@vercel/node';
import { turso } from '../db/turso';
import bcrypt from 'bcryptjs';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Missing fields' });
    }

    // Get sysadmin user
    const r = await turso.execute({
      sql: `SELECT * FROM users WHERE role = 'sysadmin' LIMIT 1`,
      args: []
    });

    if (r.rows.length === 0) {
      return res.status(404).json({ error: 'No sysadmin found' });
    }

    const admin = r.rows[0] as any;

    // Verify current password
    const isMatch = await bcrypt.compare(currentPassword, admin.password_hash).catch(() => false);
    // Fallback for SHA-256 hash (client-side hashed)
    const sha256Match = admin.password_hash === currentPassword;

    if (!isMatch && !sha256Match) {
      return res.status(403).json({ error: 'كلمة المرور الحالية غير صحيحة' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await turso.execute({
      sql: 'UPDATE users SET password_hash = ? WHERE id = ?',
      args: [newHash, admin.id]
    });

    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}
