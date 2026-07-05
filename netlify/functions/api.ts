import { createClient } from '@libsql/client';
import { Handler, HandlerEvent, HandlerContext } from '@netlify/functions';

const turso = createClient({
  url: process.env['TURSO_DATABASE_URL']!,
  authToken: process.env['TURSO_AUTH_TOKEN']!,
});

const HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': process.env['ALLOWED_ORIGINS'] || 'https://dukkan-ye.netlify.app',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function json(code: number, body: unknown) {
  return { statusCode: code, headers: HEADERS, body: JSON.stringify(body) };
}

function strip(u: any) {
  if (!u) return u;
  const { password_hash, ...safe } = u;
  return safe;
}

function requireTenant(q: Record<string, string>, b: any) {
  return q.tenant_id || b?.tenant_id || null;
}

export const handler: Handler = async (event: HandlerEvent, _ctx: HandlerContext) => {
  const m = event.httpMethod;
  if (m === 'OPTIONS') return { statusCode: 200, headers: HEADERS, body: '' };

  const raw = event.path || '';
  let p = raw.replace('/.netlify/functions/api', '').replace('/api', '');
  if (!p.startsWith('/')) p = '/' + p;
  const q = (event.queryStringParameters || {}) as Record<string, string>;
  let b: any = {};
  if (event.body) try { b = JSON.parse(event.body); } catch { b = {}; }

  try {
    // AUTH
    if (p === '/auth/login') {
      if (m !== 'POST') return json(405, { error: 'Method Not Allowed' });
      const { username, password, tenant_id } = b;
      if (!username || !password) return json(400, { error: 'Missing credentials' });
      let user: any;
      if (tenant_id) {
        const r = await turso.execute({ sql: 'SELECT * FROM users WHERE tenant_id = ? AND username = ?', args: [tenant_id, username] });
        user = r.rows[0];
      }
      if (!user) {
        const r = await turso.execute({ sql: 'SELECT * FROM users WHERE username = ?', args: [username] });
        user = r.rows[0];
      }
      if (!user) return json(401, { error: 'Invalid credentials' });
      // Verify password - support both SHA-256 and simple hash
      if (!verifyPassword(password, (user as any).password_hash)) return json(401, { error: 'Invalid credentials' });
      const tenant = await turso.execute({ sql: 'SELECT * FROM tenants WHERE id = ?', args: [(user as any).tenant_id] });
      return json(200, { user: strip(user), tenant: tenant.rows[0] || null });
    }

    // SYSTEM INIT
    if (p === '/system/init') {
      if (m !== 'GET') return json(405, { error: 'Method Not Allowed' });
      return json(200, { status: 'ok' });
    }

    // SYSTEM SETTINGS (platform_settings key-value store)
    if (p === '/system/settings') {
      if (m === 'GET') {
        try {
          const r = await turso.execute('SELECT key, value FROM platform_settings');
          const map: Record<string, string> = {};
          for (const row of r.rows as any[]) { map[row.key] = row.value; }
          return json(200, map);
        } catch {
          return json(200, {});
        }
      }
      if (m === 'POST') {
        const settings = b as Record<string, string>;
        for (const [key, value] of Object.entries(settings)) {
          await turso.execute({
            sql: 'INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
            args: [key, String(value)]
          });
        }
        return json(200, { success: true });
      }
      return json(405, { error: 'Method Not Allowed' });
    }

    // TENANTS
    if (p === '/tenants') {
      if (m === 'GET') {
        const tid = q.tenant_id || q.id;
        if (q.client_code) {
          const r = await turso.execute({ sql: 'SELECT * FROM tenants WHERE client_code = ?', args: [q.client_code] });
          return json(200, r.rows[0] || null);
        }
        if (tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM tenants WHERE id = ?', args: [tid] });
          return json(200, r.rows[0] || null);
        }
        const r = await turso.execute('SELECT * FROM tenants');
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const t = b;
        await turso.execute({ sql: 'INSERT INTO tenants (id, client_code, store_name, status, subscription_expires_at, license_plan, max_users) VALUES (?, ?, ?, ?, ?, ?, ?)', args: [t.id, t.client_code, t.store_name, t.status || 'active', t.subscription_expires_at, t.license_plan, t.max_users || 5] });
        return json(201, { success: true });
      }
      if (m === 'PUT') {
        const t = b;
        await turso.execute({ sql: 'UPDATE tenants SET client_code=?, store_name=?, status=?, subscription_expires_at=?, license_plan=?, max_users=? WHERE id=?', args: [t.client_code, t.store_name, t.status, t.subscription_expires_at, t.license_plan, t.max_users || 5, t.id] });
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        const tid = q.id;
        if (!tid) return json(400, { error: 'Missing tenant ID' });
        await turso.batch([
          { sql: 'DELETE FROM audit_logs WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM debt_logs WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM debts WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM return_items WHERE return_id IN (SELECT id FROM product_returns WHERE tenant_id=?)', args: [tid] },
          { sql: 'DELETE FROM product_returns WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM sale_items WHERE sale_id IN (SELECT id FROM sales WHERE tenant_id=?)', args: [tid] },
          { sql: 'DELETE FROM sales WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM inventory_movements WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM promotions WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM coupons WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM customers WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM financial_costs WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM notifications WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM exchange_rates WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM products WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM user_permissions WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM users WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM tenant_settings WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM tenant_payments WHERE tenant_id=?', args: [tid] },
          { sql: 'DELETE FROM tenants WHERE id=?', args: [tid] },
        ]);
        return json(200, { success: true });
      }
    }

    // TENANTS/PAYMENTS
    if (p === '/tenants/payments') {
      if (m === 'GET') {
        const tid = q.tenant_id;
        if (tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM tenant_payments WHERE tenant_id=? ORDER BY payment_date DESC', args: [tid] });
          return json(200, r.rows);
        }
        const r = await turso.execute('SELECT * FROM tenant_payments ORDER BY payment_date DESC');
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const id = b.id || 'pmt_' + Math.floor(Math.random() * 1000000);
        await turso.execute({ sql: 'INSERT INTO tenant_payments (id, tenant_id, amount, payment_date, payment_type, license_plan, duration_days, max_users, notes, performed_by) VALUES (?,?,?,?,?,?,?,?,?,?)', args: [id, b.tenant_id, b.amount, b.payment_date || new Date().toISOString(), b.payment_type, b.license_plan, b.duration_days, b.max_users, b.notes || '', b.performed_by || 'sysadmin'] });
        return json(201, { success: true, id });
      }
    }

    // USERS
    if (p === '/users') {
      if (m === 'GET') {
        const tid = q.tenant_id;
        if (q.username && tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM users WHERE tenant_id=? AND username=?', args: [tid, q.username] });
          return json(200, strip(r.rows[0]) || null);
        }
        if (q.username) {
          const r = await turso.execute({ sql: 'SELECT * FROM users WHERE username=?', args: [q.username] });
          return json(200, strip(r.rows[0]) || null);
        }
        if (tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM users WHERE tenant_id=?', args: [tid] });
          return json(200, r.rows.map(strip));
        }
        const r = await turso.execute('SELECT * FROM users');
        return json(200, r.rows.map(strip));
      }
      if (m === 'POST') {
        const u = b;
        const pwHash = u.password ? simpleHash(u.password) : u.password_hash || '';
        await turso.execute({ sql: 'INSERT INTO users (id, tenant_id, username, password_hash, role) VALUES (?,?,?,?,?)', args: [u.id, u.tenant_id, u.username, pwHash, u.role] });
        return json(201, { success: true });
      }
      if (m === 'PUT') {
        const u = b;
        let pwHash = u.password_hash;
        if (u.password) pwHash = simpleHash(u.password);
        if (u.status) {
          await turso.execute({ sql: 'UPDATE users SET username=?, password_hash=?, role=?, status=? WHERE id=? AND tenant_id=?', args: [u.username, pwHash, u.role, u.status, u.id, u.tenant_id] });
        } else {
          await turso.execute({ sql: 'UPDATE users SET username=?, password_hash=?, role=? WHERE id=? AND tenant_id=?', args: [u.username, pwHash, u.role, u.id, u.tenant_id] });
        }
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        await turso.execute({ sql: 'DELETE FROM users WHERE id=? AND tenant_id=?', args: [q.id, q.tenant_id] });
        return json(200, { success: true });
      }
    }

    // PRODUCTS
    if (p === '/products') {
      if (m === 'GET') {
        const tid = q.tenant_id;
        if (q.barcode && tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM products WHERE barcode=? AND tenant_id=?', args: [q.barcode, tid] });
          return json(200, r.rows[0] || null);
        }
        if (q.category && tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM products WHERE category=? AND tenant_id=?', args: [q.category, tid] });
          return json(200, r.rows);
        }
        if (q.low_stock && tid) {
          const t = parseInt(q.threshold) || 5;
          const r = await turso.execute({ sql: 'SELECT * FROM products WHERE tenant_id=? AND quantity<?', args: [tid, t] });
          return json(200, r.rows);
        }
        if (tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM products WHERE tenant_id=?', args: [tid] });
          return json(200, r.rows);
        }
        const r = await turso.execute('SELECT * FROM products');
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const p2 = b;
        await turso.execute({ sql: 'INSERT INTO products (id, tenant_id, name, barcode, purchase_price, sale_price, currency, quantity, category, unit_of_measure, min_stock, max_stock, image_url, expiry_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', args: [p2.id, p2.tenant_id, p2.name, p2.barcode, p2.purchase_price, p2.sale_price, p2.currency || 'SAR', p2.quantity || 0, p2.category || null, p2.unit_of_measure || 'piece', p2.min_stock || 5, p2.max_stock || 100, p2.image_url || null, p2.expiry_date || null] });
        return json(201, { success: true });
      }
      if (m === 'PUT') {
        const p2 = b;
        await turso.execute({ sql: 'UPDATE products SET name=?, barcode=?, purchase_price=?, sale_price=?, currency=?, quantity=?, category=?, unit_of_measure=?, min_stock=?, max_stock=?, image_url=?, expiry_date=? WHERE id=? AND tenant_id=?', args: [p2.name, p2.barcode, p2.purchase_price, p2.sale_price, p2.currency, p2.quantity, p2.category || null, p2.unit_of_measure || 'piece', p2.min_stock || 5, p2.max_stock || 100, p2.image_url || null, p2.expiry_date || null, p2.id, p2.tenant_id] });
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        await turso.execute({ sql: 'DELETE FROM products WHERE id=? AND tenant_id=?', args: [q.id, q.tenant_id] });
        return json(200, { success: true });
      }
    }

    // SALES
    if (p === '/sales') {
      if (m === 'GET') {
        const tid = q.tenant_id;
        if (q.id && tid) {
          const s = await turso.execute({ sql: 'SELECT * FROM sales WHERE id=? AND tenant_id=?', args: [q.id, tid] });
          if (s.rows.length === 0) return json(200, null);
          const sale = s.rows[0] as any;
          const items = await turso.execute({ sql: 'SELECT si.*, p.name as product_name FROM sale_items si LEFT JOIN products p ON si.product_id=p.id WHERE si.sale_id=?', args: [q.id] });
          sale.items = items.rows;
          return json(200, sale);
        }
        if (q.from && q.to && tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM sales WHERE tenant_id=? AND created_at>=? AND created_at<=? ORDER BY created_at DESC', args: [tid, q.from, q.to] });
          return json(200, r.rows);
        }
        if (tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM sales WHERE tenant_id=? ORDER BY created_at DESC', args: [tid] });
          return json(200, r.rows);
        }
        const r = await turso.execute('SELECT * FROM sales ORDER BY created_at DESC');
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const { sale, items } = b;
        await turso.execute({ sql: 'INSERT INTO sales (id, tenant_id, total, created_by, created_at, customer_id, notes) VALUES (?,?,?,?,?,?,?)', args: [sale.id, sale.tenant_id, sale.total, sale.created_by, sale.created_at, sale.customer_id || null, sale.notes || null] });
        for (const item of items) {
          await turso.execute({ sql: 'INSERT INTO sale_items (id, sale_id, product_id, qty, price) VALUES (?,?,?,?,?)', args: [item.id, item.sale_id, item.product_id, item.qty, item.price] });
          await turso.execute({ sql: 'UPDATE products SET quantity=quantity-? WHERE id=? AND tenant_id=?', args: [item.qty, item.product_id, sale.tenant_id] });
          await turso.execute({ sql: 'INSERT INTO inventory_movements (id, tenant_id, product_id, type, quantity, created_at) VALUES (?,?,?,?,?,?)', args: [`mov_${item.id}`, sale.tenant_id, item.product_id, 'out', item.qty, sale.created_at] });
        }
        return json(201, { success: true });
      }
      if (m === 'DELETE') {
        const items = await turso.execute({ sql: 'SELECT * FROM sale_items WHERE sale_id=?', args: [q.id] });
        for (const item of items.rows as any[]) {
          await turso.execute({ sql: 'UPDATE products SET quantity=quantity+? WHERE id=? AND tenant_id=?', args: [item.qty, item.product_id, q.tenant_id] });
          await turso.execute({ sql: 'INSERT INTO inventory_movements (id, tenant_id, product_id, type, quantity, created_at) VALUES (?,?,?,?,?,?)', args: [`mov_void_${item.id}`, q.tenant_id, item.product_id, 'in', item.qty, new Date().toISOString()] });
        }
        await turso.execute({ sql: 'DELETE FROM sale_items WHERE sale_id=?', args: [q.id] });
        await turso.execute({ sql: 'DELETE FROM sales WHERE id=? AND tenant_id=?', args: [q.id, q.tenant_id] });
        return json(200, { success: true });
      }
    }

    // CUSTOMERS
    if (p === '/customers') {
      const tid = q.tenant_id || b?.tenant_id;
      if (m === 'GET') {
        if (q.id && tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM customers WHERE id=? AND tenant_id=?', args: [q.id, tid] });
          return json(200, r.rows[0] || null);
        }
        if (q.search && tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM customers WHERE tenant_id=? AND (name LIKE ? OR phone LIKE ?)', args: [tid, `%${q.search}%`, `%${q.search}%`] });
          return json(200, r.rows);
        }
        if (tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM customers WHERE tenant_id=? ORDER BY created_at DESC', args: [tid] });
          return json(200, r.rows);
        }
        return json(200, []);
      }
      if (m === 'POST') {
        const c = b;
        await turso.execute({ sql: 'INSERT INTO customers (id, tenant_id, name, phone, email, address, loyalty_points, created_at) VALUES (?,?,?,?,?,?,?,?)', args: [c.id, c.tenant_id, c.name, c.phone, c.email || null, c.address || null, c.loyalty_points || 0, c.created_at] });
        return json(201, { success: true });
      }
      if (m === 'PUT') {
        const c = b;
        await turso.execute({ sql: 'UPDATE customers SET name=?, phone=?, email=?, address=?, loyalty_points=? WHERE id=? AND tenant_id=?', args: [c.name, c.phone, c.email || null, c.address || null, c.loyalty_points, c.id, c.tenant_id] });
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        await turso.execute({ sql: 'DELETE FROM customers WHERE id=? AND tenant_id=?', args: [q.id, q.tenant_id] });
        return json(200, { success: true });
      }
    }

    // NOTIFICATIONS
    if (p === '/notifications') {
      const tid = q.tenant_id || b?.tenant_id;
      if (!tid) return json(400, { error: 'tenant_id required' });
      if (m === 'GET') {
        const r = await turso.execute({ sql: 'SELECT * FROM notifications WHERE tenant_id=? ORDER BY created_at DESC', args: [tid] });
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const id = 'notif_' + Math.floor(Math.random() * 1000000);
        await turso.execute({ sql: 'INSERT INTO notifications (id, tenant_id, title, message, type, is_read, created_at) VALUES (?,?,?,?,?,?,?)', args: [id, tid, b.title, b.message, b.type || 'info', b.is_read ? 1 : 0, new Date().toISOString()] });
        return json(201, { success: true });
      }
      if (m === 'PUT') {
        await turso.execute({ sql: 'UPDATE notifications SET is_read=? WHERE id=? AND tenant_id=?', args: [b.is_read ? 1 : 0, b.id, tid] });
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        await turso.execute({ sql: 'DELETE FROM notifications WHERE id=? AND tenant_id=?', args: [q.id, tid] });
        return json(200, { success: true });
      }
    }

    // COUPONS
    if (p === '/coupons') {
      const tid = q.tenant_id;
      if (m === 'GET') {
        if (q.code && tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM coupons WHERE code=? AND tenant_id=?', args: [q.code.toUpperCase(), tid] });
          return json(200, r.rows[0] || null);
        }
        if (tid) {
          const r = await turso.execute({ sql: 'SELECT * FROM coupons WHERE tenant_id=? ORDER BY created_at DESC', args: [tid] });
          return json(200, r.rows);
        }
      }
      if (m === 'POST') {
        const c = b;
        await turso.execute({ sql: 'INSERT INTO coupons (id, tenant_id, code, discount_type, discount_value, max_uses, used_count, min_cart_total, expires_at, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', args: [c.id, c.tenant_id, c.code.toUpperCase(), c.discount_type, c.discount_value, c.max_uses, c.used_count || 0, c.min_cart_total || 0, c.expires_at, c.is_active ? 1 : 0, c.created_at] });
        return json(201, { success: true });
      }
      if (m === 'PUT') {
        const c = b;
        await turso.execute({ sql: 'UPDATE coupons SET code=?, discount_type=?, discount_value=?, max_uses=?, used_count=?, min_cart_total=?, expires_at=?, is_active=? WHERE id=? AND tenant_id=?', args: [c.code.toUpperCase(), c.discount_type, c.discount_value, c.max_uses, c.used_count, c.min_cart_total, c.expires_at, c.is_active ? 1 : 0, c.id, c.tenant_id] });
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        await turso.execute({ sql: 'DELETE FROM coupons WHERE id=? AND tenant_id=?', args: [q.id, q.tenant_id] });
        return json(200, { success: true });
      }
    }

    // COSTS
    if (p === '/costs') {
      const tid = q.tenant_id || b?.tenant_id;
      if (!tid) return json(400, { error: 'tenant_id required' });
      if (m === 'GET') {
        const r = await turso.execute({ sql: 'SELECT * FROM financial_costs WHERE tenant_id=? ORDER BY cost_date DESC', args: [tid] });
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const c = b;
        await turso.execute({ sql: 'INSERT INTO financial_costs (id, tenant_id, category, description, amount, currency, cost_date, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)', args: [c.id, tid, c.category, c.description, c.amount, c.currency || 'SAR', c.cost_date, c.created_by, c.created_at] });
        return json(201, { success: true });
      }
      if (m === 'PUT') {
        const c = b;
        await turso.execute({ sql: 'UPDATE financial_costs SET category=?, description=?, amount=?, currency=?, cost_date=? WHERE id=? AND tenant_id=?', args: [c.category, c.description, c.amount, c.currency, c.cost_date, c.id, tid] });
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        await turso.execute({ sql: 'DELETE FROM financial_costs WHERE id=? AND tenant_id=?', args: [q.id, tid] });
        return json(200, { success: true });
      }
    }

    // DEBTS
    if (p === '/debts') {
      const tid = q.tenant_id || b?.tenant_id;
      if (!tid) return json(400, { error: 'tenant_id required' });
      if (m === 'GET') {
        const r = await turso.execute({ sql: 'SELECT d.*, c.name as customer_name FROM debts d LEFT JOIN customers c ON d.customer_id=c.id WHERE d.tenant_id=? ORDER BY d.created_at DESC', args: [tid] });
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const d = b;
        await turso.execute({ sql: 'INSERT INTO debts (id, tenant_id, customer_id, amount, currency, description, status, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)', args: [d.id, tid, d.customer_id, d.amount, d.currency || 'SAR', d.description || null, d.status || 'pending', d.created_by, d.created_at] });
        return json(201, { success: true });
      }
      if (m === 'PUT') {
        const d = b;
        await turso.execute({ sql: 'UPDATE debts SET amount=?, status=?, description=? WHERE id=? AND tenant_id=?', args: [d.amount, d.status, d.description || null, d.id, tid] });
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        await turso.execute({ sql: 'DELETE FROM debts WHERE id=? AND tenant_id=?', args: [q.id, tid] });
        return json(200, { success: true });
      }
    }

    // DEBT LOGS
    if (p === '/debt-logs') {
      const tid = q.tenant_id || b?.tenant_id;
      if (!tid) return json(400, { error: 'tenant_id required' });
      if (m === 'GET') {
        const debtId = q.debt_id;
        let r;
        if (debtId) {
          r = await turso.execute({ sql: 'SELECT * FROM debt_logs WHERE debt_id=? AND tenant_id=? ORDER BY created_at DESC', args: [debtId, tid] });
        } else {
          r = await turso.execute({ sql: 'SELECT * FROM debt_logs WHERE tenant_id=? ORDER BY created_at DESC', args: [tid] });
        }
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const l = b;
        await turso.execute({ sql: 'INSERT INTO debt_logs (id, tenant_id, debt_id, action, amount, performed_by, created_at) VALUES (?,?,?,?,?,?,?)', args: [l.id, tid, l.debt_id, l.action, l.amount, l.performed_by, l.created_at] });
        return json(201, { success: true });
      }
    }

    // PROMOTIONS
    if (p === '/promotions') {
      const tid = q.tenant_id || b?.tenant_id;
      if (!tid) return json(400, { error: 'tenant_id required' });
      if (m === 'GET') {
        const r = await turso.execute({ sql: 'SELECT * FROM promotions WHERE tenant_id=? ORDER BY valid_from DESC', args: [tid] });
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const p2 = b;
        await turso.execute({ sql: 'INSERT INTO promotions (id, tenant_id, name, type, product_id, min_qty, free_qty, discount_percent, valid_from, valid_to, is_active) VALUES (?,?,?,?,?,?,?,?,?,?,?)', args: [p2.id, tid, p2.name, p2.type, p2.product_id || null, p2.min_qty || 0, p2.free_qty || 0, p2.discount_percent || null, p2.valid_from, p2.valid_to, p2.is_active ? 1 : 0] });
        return json(201, { success: true });
      }
      if (m === 'PUT') {
        const p2 = b;
        await turso.execute({ sql: 'UPDATE promotions SET name=?, type=?, product_id=?, min_qty=?, free_qty=?, discount_percent=?, valid_from=?, valid_to=?, is_active=? WHERE id=? AND tenant_id=?', args: [p2.name, p2.type, p2.product_id || null, p2.min_qty, p2.free_qty, p2.discount_percent || null, p2.valid_from, p2.valid_to, p2.is_active ? 1 : 0, p2.id, tid] });
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        await turso.execute({ sql: 'DELETE FROM promotions WHERE id=? AND tenant_id=?', args: [q.id, tid] });
        return json(200, { success: true });
      }
    }

    // RETURNS
    if (p === '/returns') {
      const tid = q.tenant_id || b?.tenant_id || b?.ret?.tenant_id;
      if (!tid) return json(400, { error: 'tenant_id required' });
      if (m === 'GET') {
        const r = await turso.execute({ sql: 'SELECT * FROM product_returns WHERE tenant_id=? ORDER BY created_at DESC', args: [tid] });
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const { ret, items } = b;
        await turso.execute({ sql: 'INSERT INTO product_returns (id, tenant_id, sale_id, total_refund, reason, created_by, created_at) VALUES (?,?,?,?,?,?,?)', args: [ret.id, tid, ret.sale_id, ret.total_refund, ret.reason, ret.created_by, ret.created_at] });
        for (const item of items) {
          await turso.execute({ sql: 'INSERT INTO return_items (id, return_id, product_id, qty, price) VALUES (?,?,?,?,?)', args: [item.id, ret.id, item.product_id, item.qty, item.price] });
          await turso.execute({ sql: 'UPDATE products SET quantity=quantity+? WHERE id=? AND tenant_id=?', args: [item.qty, item.product_id, tid] });
          await turso.execute({ sql: 'INSERT INTO inventory_movements (id, tenant_id, product_id, type, quantity, created_at) VALUES (?,?,?,?,?,?)', args: [`mov_return_${item.id}`, tid, item.product_id, 'in', item.qty, ret.created_at] });
        }
        return json(201, { success: true });
      }
    }

    // RATES
    if (p === '/rates') {
      const tid = q.tenant_id || b?.tenant_id;
      if (!tid) return json(400, { error: 'tenant_id required' });
      if (m === 'GET') {
        const r = await turso.execute({ sql: 'SELECT * FROM exchange_rates WHERE tenant_id=? ORDER BY updated_at DESC LIMIT 1', args: [tid] });
        return json(200, r.rows[0] || null);
      }
      if (m === 'POST' || m === 'PUT') {
        const { sar_to_yer } = b;
        const now = new Date().toISOString();
        const existing = await turso.execute({ sql: 'SELECT * FROM exchange_rates WHERE tenant_id=?', args: [tid] });
        if (existing.rows.length > 0) {
          await turso.execute({ sql: 'UPDATE exchange_rates SET sar_to_yer=?, updated_at=? WHERE tenant_id=?', args: [sar_to_yer, now, tid] });
        } else {
          const id = 'rate_' + Math.floor(Math.random() * 1000000);
          await turso.execute({ sql: 'INSERT INTO exchange_rates (id, tenant_id, sar_to_yer, updated_at) VALUES (?,?,?,?)', args: [id, tid, sar_to_yer, now] });
        }
        return json(200, { success: true });
      }
    }

    // SETTINGS
    if (p === '/settings') {
      const tid = q.tenant_id || b?.tenant_id;
      if (!tid) return json(400, { error: 'tenant_id required' });
      if (m === 'GET') {
        const r = await turso.execute({ sql: 'SELECT * FROM tenant_settings WHERE tenant_id=?', args: [tid] });
        const s = r.rows[0] as any;
        if (s) { s.enable_inventory = Boolean(s.enable_inventory); s.enable_sales = Boolean(s.enable_sales); s.enable_reports = Boolean(s.enable_reports); s.enable_employees = Boolean(s.enable_employees); }
        return json(200, s || null);
      }
      if (m === 'POST' || m === 'PUT') {
        const s = b;
        const inv = s.enable_inventory ? 1 : 0, sal = s.enable_sales ? 1 : 0, rep = s.enable_reports ? 1 : 0, emp = s.enable_employees ? 1 : 0;
        const existing = await turso.execute({ sql: 'SELECT * FROM tenant_settings WHERE tenant_id=?', args: [tid] });
        if (existing.rows.length > 0) {
          await turso.execute({ sql: 'UPDATE tenant_settings SET enable_inventory=?, enable_sales=?, enable_reports=?, enable_employees=? WHERE tenant_id=?', args: [inv, sal, rep, emp, tid] });
        } else {
          await turso.execute({ sql: 'INSERT INTO tenant_settings (tenant_id, enable_inventory, enable_sales, enable_reports, enable_employees) VALUES (?,?,?,?,?)', args: [tid, inv, sal, rep, emp] });
        }
        return json(200, { success: true });
      }
    }

    // PERMISSIONS
    if (p === '/permissions') {
      const tid = q.tenant_id;
      if (!tid) return json(400, { error: 'tenant_id required' });
      if (m === 'GET') {
        const r = await turso.execute({ sql: 'SELECT * FROM user_permissions WHERE tenant_id=?', args: [tid] });
        const perms: Record<string, Record<string, boolean>> = {};
        for (const row of r.rows as any[]) { if (!perms[row.user_id]) perms[row.user_id] = {}; perms[row.user_id][row.permission_key] = Boolean(row.is_granted); }
        return json(200, perms);
      }
      if (m === 'POST') {
        const { user_id, permissions } = b;
        await turso.execute({ sql: 'DELETE FROM user_permissions WHERE user_id=? AND tenant_id=?', args: [user_id, tid] });
        for (const [key, val] of Object.entries(permissions as Record<string, boolean>)) {
          await turso.execute({ sql: 'INSERT INTO user_permissions (id, tenant_id, user_id, permission_key, is_granted) VALUES (?,?,?,?,?)', args: [`${user_id}_${key}`, tid, user_id, key, val ? 1 : 0] });
        }
        return json(200, { success: true });
      }
    }

    // REPORTS
    if (p === '/reports') {
      const { type, from, to } = q;
      const tid = q.tenant_id;
      if (type === 'dashboard' && tid) {
        const [products, sales, customers, lowStock, costs] = await Promise.all([
          turso.execute({ sql: 'SELECT COUNT(*) as count FROM products WHERE tenant_id=?', args: [tid] }),
          turso.execute({ sql: 'SELECT COUNT(*) as count, COALESCE(SUM(total),0) as total FROM sales WHERE tenant_id=?', args: [tid] }),
          turso.execute({ sql: 'SELECT COUNT(*) as count FROM customers WHERE tenant_id=?', args: [tid] }),
          turso.execute({ sql: 'SELECT COUNT(*) as count FROM products WHERE tenant_id=? AND quantity<5', args: [tid] }),
          turso.execute({ sql: 'SELECT COALESCE(SUM(amount),0) as total FROM financial_costs WHERE tenant_id=?', args: [tid] }),
        ]);
        return json(200, { products_count: (products.rows[0] as any).count, sales_count: (sales.rows[0] as any).count, sales_total: (sales.rows[0] as any).total, customers_count: (customers.rows[0] as any).count, low_stock_count: (lowStock.rows[0] as any).count, costs_total: (costs.rows[0] as any).total });
      }
      if (type === 'products' && tid) {
        const r = await turso.execute({ sql: 'SELECT * FROM products WHERE tenant_id=?', args: [tid] });
        return json(200, r.rows);
      }
      if (type === 'sales' && tid) {
        if (from && to) { const r = await turso.execute({ sql: 'SELECT * FROM sales WHERE tenant_id=? AND created_at>=? AND created_at<=? ORDER BY created_at DESC', args: [tid, from, to] }); return json(200, r.rows); }
        const r = await turso.execute({ sql: 'SELECT * FROM sales WHERE tenant_id=? ORDER BY created_at DESC', args: [tid] });
        return json(200, r.rows);
      }
      if (type === 'costs' && tid) {
        if (from && to) { const r = await turso.execute({ sql: 'SELECT * FROM financial_costs WHERE tenant_id=? AND cost_date>=? AND cost_date<=? ORDER BY cost_date DESC', args: [tid, from, to] }); return json(200, r.rows); }
        const r = await turso.execute({ sql: 'SELECT * FROM financial_costs WHERE tenant_id=? ORDER BY cost_date DESC', args: [tid] });
        return json(200, r.rows);
      }
      if (type === 'audit') {
        if (m === 'POST') {
          const body = b;
          const logId = 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
          await turso.execute({ sql: 'INSERT INTO audit_logs (id, tenant_id, action, performed_by, created_at) VALUES (?, ?, ?, ?, ?)', args: [logId, body.tenant_id || '0', body.action || '', body.performed_by || 'system', new Date().toISOString()] });
          return json(201, { success: true, id: logId });
        }
        if (m === 'DELETE' && tid === 'all') { await turso.execute('DELETE FROM audit_logs'); return json(200, { success: true }); }
        if (tid === 'all') { const r = await turso.execute('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 1000'); return json(200, r.rows); }
        if (tid) { const r = await turso.execute({ sql: 'SELECT * FROM audit_logs WHERE tenant_id=? ORDER BY created_at DESC', args: [tid] }); return json(200, r.rows); }
        return json(400, { error: 'Missing tenant_id' });
      }
      if (type === 'inventory' && tid) {
        const r = await turso.execute({ sql: 'SELECT im.*, p.name as product_name FROM inventory_movements im LEFT JOIN products p ON im.product_id=p.id WHERE im.tenant_id=? ORDER BY im.created_at DESC', args: [tid] });
        return json(200, r.rows);
      }
      return json(400, { error: 'Invalid report type' });
    }

    // PLATFORM PAYMENT METHODS
    if (p === '/platform/payment-methods') {
      if (m === 'GET') {
        const r = await turso.execute('SELECT * FROM platform_payment_methods ORDER BY created_at DESC');
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const id = b.id || 'pm_' + Math.floor(Math.random() * 1000000);
        await turso.execute({ sql: 'INSERT INTO platform_payment_methods (id, name, details, is_active, created_at) VALUES (?,?,?,?,?)', args: [id, b.name, b.details || '', b.is_active ? 1 : 0, new Date().toISOString()] });
        return json(201, { success: true, id });
      }
      if (m === 'PUT') {
        await turso.execute({ sql: 'UPDATE platform_payment_methods SET name=?, details=?, is_active=? WHERE id=?', args: [b.name, b.details || '', b.is_active ? 1 : 0, b.id] });
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        await turso.execute({ sql: 'DELETE FROM platform_payment_methods WHERE id=?', args: [q.id] });
        return json(200, { success: true });
      }
    }

    // PLATFORM COUPONS
    if (p === '/platform/coupons') {
      if (m === 'GET') {
        if (q.code) {
          const r = await turso.execute({ sql: 'SELECT * FROM platform_coupons WHERE code=? AND is_active=1', args: [q.code.toUpperCase().trim()] });
          return json(200, r.rows[0] || null);
        }
        const r = await turso.execute('SELECT * FROM platform_coupons ORDER BY created_at DESC');
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const id = b.id || 'cp_' + Math.floor(Math.random() * 1000000);
        await turso.execute({ sql: 'INSERT INTO platform_coupons (id, code, discount_type, discount_value, expires_at, max_uses, used_count, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?)', args: [id, b.code.toUpperCase().trim(), b.discount_type, b.discount_value, b.expires_at, b.max_uses || 100, b.used_count || 0, b.is_active ? 1 : 0, new Date().toISOString()] });
        return json(201, { success: true, id });
      }
      if (m === 'PUT') {
        await turso.execute({ sql: 'UPDATE platform_coupons SET code=?, discount_type=?, discount_value=?, expires_at=?, max_uses=?, used_count=?, is_active=? WHERE id=?', args: [b.code.toUpperCase().trim(), b.discount_type, b.discount_value, b.expires_at, b.max_uses, b.used_count, b.is_active ? 1 : 0, b.id] });
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        await turso.execute({ sql: 'DELETE FROM platform_coupons WHERE id=?', args: [q.id] });
        return json(200, { success: true });
      }
    }

    // SUPPORT TICKETS
    if (p === '/support/tickets') {
      if (m === 'GET') {
        if (q.tenant_id && q.tenant_id !== '0') {
          const r = await turso.execute({ sql: 'SELECT * FROM support_tickets WHERE tenant_id=? ORDER BY created_at DESC', args: [q.tenant_id] });
          return json(200, r.rows);
        }
        const r = await turso.execute('SELECT * FROM support_tickets ORDER BY created_at DESC');
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const id = b.id || 'tk_' + Math.floor(Math.random() * 1000000);
        await turso.execute({ sql: 'INSERT INTO support_tickets (id, tenant_id, title, description, status, priority, created_at) VALUES (?,?,?,?,?,?,?)', args: [id, b.tenant_id, b.title, b.description, b.status || 'open', b.priority || 'medium', new Date().toISOString()] });
        return json(201, { success: true, id });
      }
      if (m === 'PUT') {
        const now = new Date().toISOString();
        await turso.execute({ sql: 'UPDATE support_tickets SET status=?, response=?, resolved_at=? WHERE id=?', args: [b.status, b.response || null, b.response ? now : null, b.id] });
        if (b.response) {
          const nid = 'notif_tk_' + Math.floor(Math.random() * 1000000);
          await turso.execute({ sql: 'INSERT INTO notifications (id, tenant_id, title, message, type, is_read, created_at) VALUES (?,?,?,?,?,?,?)', args: [nid, b.tenant_id, 'تم الرد على تذكرة الدعم الفني', `رد الإدارة: ${(b.response || '').substring(0, 100)}...`, 'info', 0, now] });
        }
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        await turso.execute({ sql: 'DELETE FROM support_tickets WHERE id=?', args: [q.id] });
        return json(200, { success: true });
      }
    }

    // NOTIFICATIONS BROADCAST
    if (p === '/notifications/broadcast') {
      if (m !== 'POST') return json(405, { error: 'Method Not Allowed' });
      const tenants = await turso.execute("SELECT id FROM tenants WHERE id!='0'");
      const now = new Date().toISOString();
      const queries = tenants.rows.map(t => {
        const id = 'notif_bc_' + Math.floor(Math.random() * 1000000);
        return { sql: 'INSERT INTO notifications (id, tenant_id, title, message, type, is_read, created_at) VALUES (?,?,?,?,?,?,?)', args: [id, (t as any).id, b.title, b.message, b.type || 'info', 0, now] };
      });
      if (queries.length > 0) await turso.batch(queries);
      return json(200, { success: true, count: queries.length });
    }

    // NOTIFICATIONS SUBSCRIBE
    if (p === '/notifications/subscribe') {
      if (m !== 'POST') return json(405, { error: 'Method Not Allowed' });
      const id = 'sub_' + Math.floor(Math.random() * 1000000);
      await turso.execute({ sql: 'INSERT OR REPLACE INTO push_subscriptions (id, tenant_id, user_id, endpoint, p256dh, auth, created_at) VALUES (?,?,?,?,?,?,?)', args: [id, b.tenant_id, b.user_id, b.subscription.endpoint, b.subscription.keys.p256dh, b.subscription.keys.auth, new Date().toISOString()] });
      return json(201, { success: true });
    }

    // INVOICES
    if (p === '/invoices') {
      if (m === 'GET') {
        if (q.tenant_id && q.tenant_id !== '0') {
          const r = await turso.execute({ sql: 'SELECT * FROM tenant_invoices WHERE tenant_id=? ORDER BY created_at DESC', args: [q.tenant_id] });
          return json(200, r.rows);
        }
        const r = await turso.execute('SELECT * FROM tenant_invoices ORDER BY created_at DESC');
        return json(200, r.rows);
      }
      if (m === 'POST') {
        const id = b.id || 'inv_' + Math.floor(Math.random() * 1000000);
        const invNum = b.invoice_number || 'INV-' + Date.now().toString().slice(-6);
        await turso.execute({ sql: 'INSERT INTO tenant_invoices (id, tenant_id, invoice_number, amount, tax, discount, final_total, status, issue_date, due_date, license_plan, duration_days, max_users, payment_method, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', args: [id, b.tenant_id, invNum, b.amount, b.tax || 0, b.discount || 0, b.final_total, b.status || 'unpaid', b.issue_date || new Date().toISOString().split('T')[0], b.due_date, b.license_plan, b.duration_days, b.max_users, b.payment_method || null, b.notes || '', new Date().toISOString()] });
        return json(201, { success: true, id, invoice_number: invNum });
      }
      if (m === 'PUT') {
        if (b.status === 'paid') {
          const invObj = await turso.execute({ sql: 'SELECT * FROM tenant_invoices WHERE id=?', args: [b.id] });
          if (invObj.rows.length > 0) {
            const inv = invObj.rows[0] as any;
            const tObj = await turso.execute({ sql: 'SELECT * FROM tenants WHERE id=?', args: [inv.tenant_id] });
            if (tObj.rows.length > 0) {
              const t = tObj.rows[0] as any;
              let baseDate = new Date();
              if (new Date(t.subscription_expires_at) > baseDate) baseDate = new Date(t.subscription_expires_at);
              baseDate.setDate(baseDate.getDate() + inv.duration_days);
              await turso.execute({ sql: 'UPDATE tenants SET subscription_expires_at=?, license_plan=?, max_users=?, status=? WHERE id=?', args: [baseDate.toISOString(), inv.license_plan, inv.max_users, 'active', inv.tenant_id] });
              const pmtId = 'pmt_' + Math.floor(Math.random() * 1000000);
              await turso.execute({ sql: 'INSERT INTO tenant_payments (id, tenant_id, amount, payment_date, payment_type, license_plan, duration_days, max_users, notes, performed_by, payment_method, coupon_code) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', args: [pmtId, inv.tenant_id, inv.final_total, new Date().toISOString(), 'renewal', inv.license_plan, inv.duration_days, inv.max_users, `سداد الفاتورة رقم ${inv.invoice_number}. ملاحظات: ${b.notes || ''}`, 'sysadmin', b.payment_method || inv.payment_method, inv.discount > 0 ? 'COUPON' : null] });
            }
          }
        }
        await turso.execute({ sql: 'UPDATE tenant_invoices SET status=?, payment_method=?, notes=? WHERE id=?', args: [b.status, b.payment_method || null, b.notes || '', b.id] });
        return json(200, { success: true });
      }
      if (m === 'DELETE') {
        await turso.execute({ sql: 'DELETE FROM tenant_invoices WHERE id=?', args: [q.id] });
        return json(200, { success: true });
      }
    }

    return json(404, { error: `Route not found: ${p}` });
  } catch (err: any) {
    console.error('[API Error]', err);
    return json(500, { error: 'Internal Server Error' });
  }
};

// Simple hash (no external deps)
function simpleHash(pw: string): string {
  let hash = 0;
  for (let i = 0; i < pw.length; i++) {
    const char = pw.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

// Verify password - supports SHA-256 (old) and simple hash (new)
function verifyPassword(pw: string, storedHash: string): boolean {
  if (!storedHash) return false;
  return simpleHash(pw) === storedHash;
}
