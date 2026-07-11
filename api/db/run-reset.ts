import { turso } from './turso';

async function reset() {
  const tables = [
    'push_subscriptions', 'support_tickets', 'tenant_invoices', 'tenant_payments',
    'platform_payment_methods', 'platform_coupons', 'platform_settings', 'audit_logs', 'debt_logs',
    'debts', 'return_items', 'product_returns', 'sale_items', 'sales',
    'inventory_movements', 'promotions', 'coupons', 'customers',
    'financial_costs', 'notifications', 'exchange_rates', 'products',
    'user_permissions', 'users', 'tenant_settings', 'tenants'
  ];
  for (const t of tables) {
    await turso.execute(`DROP TABLE IF EXISTS ${t}`);
  }
  console.log('[Reset] All tables dropped.');
}

reset()
  .then(() => process.exit(0))
  .catch((e) => { console.error('[Reset] Failed:', e); process.exit(1); });
