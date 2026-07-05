import type { VercelRequest, VercelResponse } from '@vercel/node';
import { turso } from '../db/turso';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    if (req.method === 'GET') {
      // Get all platform settings as a key-value map
      try {
        const r = await turso.execute('SELECT key, value FROM platform_settings');
        const map: Record<string, string> = {};
        for (const row of r.rows as any[]) {
          map[row.key] = row.value;
        }
        return res.status(200).json(map);
      } catch {
        // Table may not exist yet
        return res.status(200).json({});
      }
    }

    if (req.method === 'POST') {
      const settings = req.body as Record<string, string>;
      for (const [key, value] of Object.entries(settings)) {
        await turso.execute({
          sql: 'INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
          args: [key, String(value)]
        });
      }
      return res.status(200).json({ success: true });
    }

    return res.status(400).json({ error: 'Method not allowed' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}
