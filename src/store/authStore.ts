// src/store/authStore.ts
import { create } from 'zustand';
import type { User, Tenant, TenantSettings } from '../core/repositories/interfaces';
import { tenantRepo, userRepo, settingsRepo, auditRepo } from '../core/repositories/turso';
import { api } from '../core/api/client';

interface AuthState {
  user: User | null;
  tenant: Tenant | null;
  settings: TenantSettings | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  
  login: (clientCode: string, username: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  checkSession: () => Promise<void>;
  clearError: () => void;
  hasPermission: (permissionOrRole: string) => boolean;
  isModuleEnabled: (module: 'inventory' | 'sales' | 'reports' | 'employees') => boolean;
  reloadSettings: () => Promise<void>;
  impersonate: (tenantId: string) => Promise<void>;
  stopImpersonating: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  tenant: null,
  settings: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,

  clearError: () => set({ error: null }),

  login: async (clientCode: string, username: string, password: string): Promise<boolean> => {
    set({ isLoading: true, error: null });
    try {
      // 1. Determine tenant_id for login
      const isSysAdminAttempt = clientCode.toUpperCase() === 'SYS' && username === 'sysadmin';
      let tenantId: string | undefined;

      if (!isSysAdminAttempt) {
        // Normal store user - find tenant by client code
        let cleanCode = clientCode.toLowerCase().trim();
        if (cleanCode === 'hadhramout' || cleanCode === 'hadramaut' || cleanCode === 'hadramout') {
          cleanCode = 'hadhramaut';
        }
        const targetTenant = await tenantRepo.getByClientCode(cleanCode);
        if (!targetTenant) {
          set({ error: 'رمز العميل (المتجر) غير صحيح', isLoading: false });
          return false;
        }
        if (targetTenant.status === 'suspended') {
          set({ error: 'حساب هذا المتجر موقوف حالياً', isLoading: false });
          return false;
        }
        const expiryDate = new Date(targetTenant.subscription_expires_at);
        if (new Date() > expiryDate) {
          set({ error: 'عذراً، لقد انتهت فترة اشتراك هذا المتجر. يرجى التواصل مع إدارة النظام لتجديد الترخيص.', isLoading: false });
          return false;
        }
        tenantId = targetTenant.id;
      }

      // 2. Call /auth/login endpoint to verify password and get JWT token
      const loginResponse = await api.auth.login(username, password, tenantId);
      const { user: loginUser, tenant: loginTenant, token } = loginResponse;

      if (!loginUser || !token) {
        set({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة', isLoading: false });
        return false;
      }

      // 3. Store JWT token in localStorage FIRST (needed for subsequent API calls)
      localStorage.setItem('grocery_saas_session', JSON.stringify({
        userId: loginUser.id,
        tenantId: loginTenant?.id || loginUser.tenant_id,
        token: token
      }));

      // 4. Load Tenant settings (if not SysAdmin)
      let targetSettings: TenantSettings | null = null;
      if (loginUser.role !== 'sysadmin' && loginTenant) {
        try {
          targetSettings = await settingsRepo.getByTenantId(loginTenant.id);
          if (!targetSettings) {
            targetSettings = {
              tenant_id: loginTenant.id,
              enable_inventory: true,
              enable_sales: true,
              enable_reports: true,
              enable_employees: true
            };
            await settingsRepo.upsert(targetSettings);
          }
        } catch (e) {
          console.warn('Failed to load settings:', e);
        }
      }

      // 5. Load user permissions (if not SysAdmin)
      let finalUser = loginUser as User;
      if (loginUser.role !== 'sysadmin') {
        try {
          const userPerms = await userRepo.getPermissions(loginUser.id);
          finalUser = { ...loginUser, permissions: userPerms } as any;
        } catch (e) {
          console.warn('Failed to load permissions:', e);
        }
      }

      // 6. Save Session state
      set({
        user: finalUser,
        tenant: loginTenant as Tenant,
        settings: targetSettings,
        isAuthenticated: true,
        isLoading: false
      });

      // 7. Log audit (non-blocking)
      auditRepo.create({
        tenant_id: loginTenant?.id || loginUser.tenant_id,
        action: `تم تسجيل الدخول بنجاح لدور: ${loginUser.role === 'sysadmin' ? 'مدير النظام' : loginUser.role === 'admin' ? 'مدير المتجر' : 'موظف'}`,
        performed_by: loginUser.username
      }).catch(console.error);

      return true;
    } catch (err: any) {
      console.error('Login error:', err);
      const errorMsg = err.message || 'حدث خطأ في النظام أثناء تسجيل الدخول';
      set({ error: errorMsg, isLoading: false });
      return false;
    }
  },

  logout: async () => {
    const { user, tenant } = get();
    if (user && tenant) {
      await auditRepo.create({
        tenant_id: tenant.id,
        action: 'تسجيل خروج من النظام',
        performed_by: user.username
      });
    }
    localStorage.removeItem('grocery_saas_session');
    set({
      user: null,
      tenant: null,
      settings: null,
      isAuthenticated: false,
      error: null
    });
  },

  checkSession: async () => {
    set({ isLoading: true });
    try {
      const sessionStr = localStorage.getItem('grocery_saas_session');
      if (!sessionStr) {
        set({ isAuthenticated: false, isLoading: false });
        return;
      }

      const { userId, tenantId } = JSON.parse(sessionStr);
      const tenant = await tenantRepo.getById(tenantId);
      
      let user: User | null = null;
      if (tenantId === '0') {
        user = await userRepo.getByUsernameGlobal('sysadmin');
      } else {
        const users = await userRepo.getByTenant(tenantId);
        user = users.find(u => u.id === userId) || null;
      }

      if (!tenant || !user) {
        localStorage.removeItem('grocery_saas_session');
        set({ isAuthenticated: false, isLoading: false });
        return;
      }

      // Check if tenant is suspended or expired
      if (tenantId !== '0') {
        if (tenant.status === 'suspended') {
          localStorage.removeItem('grocery_saas_session');
          set({ isAuthenticated: false, isLoading: false, error: 'حساب هذا المتجر موقوف حالياً' });
          return;
        }
        const expiryDate = new Date(tenant.subscription_expires_at);
        if (new Date() > expiryDate) {
          localStorage.removeItem('grocery_saas_session');
          set({ isAuthenticated: false, isLoading: false, error: 'عذراً، لقد انتهت فترة اشتراك هذا المتجر. يرجى التواصل مع إدارة النظام لتجديد الترخيص.' });
          return;
        }
      }

      let settings: TenantSettings | null = null;
      if (user.role !== 'sysadmin') {
        settings = await settingsRepo.getByTenantId(tenantId);
        const userPerms = await userRepo.getPermissions(user.id);
        user = { ...user, permissions: userPerms } as any;
      }

      set({
        user,
        tenant,
        settings,
        isAuthenticated: true,
        isLoading: false
      });
    } catch (err) {
      console.error('Session restoration failed', err);
      localStorage.removeItem('grocery_saas_session');
      set({ isAuthenticated: false, isLoading: false });
    }
  },

  hasPermission: (permissionOrRole: string): boolean => {
    const { user } = get();
    if (!user) return false;
    
    // SysAdmin and Store Admin bypass all checks
    if (user.role === 'sysadmin' || user.role === 'admin') return true;

    // Backward compatibility for standard role checking
    if (permissionOrRole === 'sysadmin') return false;
    if (permissionOrRole === 'admin') return false;
    if (permissionOrRole === 'employee') return true;

    // Granular permission check
    const userPermissions = (user as any).permissions || {};
    if (userPermissions[permissionOrRole] !== undefined) {
      return Boolean(userPermissions[permissionOrRole]);
    }

    // Default permission rules for employees
    const defaults: Record<string, boolean> = {
      'dashboard.read': true,
      'sales.read': true,
      'sales.create': true,
      'sales.delete': false,
      'inventory.read': true,
      'inventory.add': false,
      'inventory.edit': false,
      'inventory.delete': false,
      'customers.read': true,
      'customers.add': true,
      'customers.edit': false,
      'customers.delete': false,
      'debts.read': true,
      'debts.add': true,
      'debts.edit': false,
      'debts.delete': false,
      'returns.read': true,
      'returns.add': true,
      'costs.read': false,
      'costs.add': false,
      'costs.edit': false,
      'costs.delete': false,
      'reports.read': false,
      'rates.read': true,
      'rates.edit': false,
      'printSettings.read': false,
      'backup.read': false,
      'promotions.read': true,
      'promotions.add': false,
      'promotions.delete': false,
    };

    return defaults[permissionOrRole] ?? false;
  },

  isModuleEnabled: (module: 'inventory' | 'sales' | 'reports' | 'employees'): boolean => {
    const { user, tenant, settings } = get();
    if (!user) return false;
    if (user.role === 'sysadmin') return true; // SysAdmin sees everything
    if (!tenant) return false;

    const plan = tenant.license_plan || '6_gold';

    // Enforce Plan Presets
    if (plan === '1_inventory') {
      return module === 'inventory';
    }
    if (plan === '2_sales') {
      return module === 'sales';
    }
    if (plan === '3_standard') {
      return module === 'inventory' || module === 'sales';
    }
    if (plan === '4_business') {
      return module === 'inventory' || module === 'sales' || module === 'employees';
    }
    if (plan === '5_pro') {
      return module === 'inventory' || module === 'sales' || module === 'reports';
    }
    if (plan === '6_gold') {
      return true; // Gold Plan has all modules
    }

    // Custom Plan Toggles
    if (!settings) return false;
    switch (module) {
      case 'inventory': return settings.enable_inventory;
      case 'sales': return settings.enable_sales;
      case 'reports': return settings.enable_reports;
      case 'employees': return settings.enable_employees;
      default: return false;
    }
  },

  reloadSettings: async () => {
    const { tenant, user } = get();
    if (tenant && user && user.role !== 'sysadmin') {
      const settings = await settingsRepo.getByTenantId(tenant.id);
      set({ settings });
    }
  },

  impersonate: async (tenantId: string) => {
    set({ isLoading: true });
    try {
      const tenant = await tenantRepo.getById(tenantId);
      if (!tenant) {
        set({ isLoading: false, error: 'المتجر غير موجود' });
        return;
      }
      
      const users = await userRepo.getByTenant(tenantId);
      // Try to find an admin, or default to the first user
      const user = users.find(u => u.role === 'admin') || users[0];
      if (!user) {
        // Fallback: If no users in tenant, construct a virtual user
        const virtualUser = {
          id: 'virtual_admin',
          tenant_id: tenantId,
          username: 'مدير المتجر',
          role: 'admin'
        } as any;
        
        const currentSession = localStorage.getItem('grocery_saas_session');
        if (currentSession) {
          localStorage.setItem('impersonator_original_session', currentSession);
        }
        localStorage.setItem('grocery_saas_session', JSON.stringify({
          userId: virtualUser.id,
          tenantId: tenant.id
        }));

        const settings = await settingsRepo.getByTenantId(tenant.id);
        set({
          user: virtualUser,
          tenant,
          settings,
          isAuthenticated: true,
          isLoading: false
        });
        window.location.hash = '#/dashboard';
        return;
      }

      // Save the current real session
      const currentSession = localStorage.getItem('grocery_saas_session');
      if (currentSession) {
        localStorage.setItem('impersonator_original_session', currentSession);
      }

      // Save mock session for the impersonated store
      localStorage.setItem('grocery_saas_session', JSON.stringify({
        userId: user.id,
        tenantId: tenant.id
      }));

      // Load Settings
      const settings = await settingsRepo.getByTenantId(tenant.id);

      set({
        user,
        tenant,
        settings,
        isAuthenticated: true,
        isLoading: false
      });

      // Force route to dashboard
      window.location.hash = '#/dashboard';
    } catch (err: any) {
      console.error(err);
      set({ isLoading: false, error: 'فشل تفعيل وضع محاكاة دخول المتجر' });
    }
  },

  stopImpersonating: async () => {
    set({ isLoading: true });
    try {
      const originalSessionStr = localStorage.getItem('impersonator_original_session');
      if (!originalSessionStr) {
        set({ isLoading: false });
        return;
      }

      localStorage.removeItem('impersonator_original_session');
      localStorage.setItem('grocery_saas_session', originalSessionStr);

      const { userId, tenantId } = JSON.parse(originalSessionStr);
      const tenant = await tenantRepo.getById(tenantId);
      
      let user: User | null = null;
      if (tenantId === '0') {
        user = await userRepo.getByUsernameGlobal('sysadmin');
      } else {
        const users = await userRepo.getByTenant(tenantId);
        user = users.find(u => u.id === userId) || null;
      }

      set({
        user,
        tenant,
        settings: null,
        isAuthenticated: true,
        isLoading: false
      });

      window.location.hash = '#/sysadmin';
    } catch (err: any) {
      console.error(err);
      set({ isLoading: false, error: 'فشل إلغاء وضع المحاكاة' });
    }
  }
}));
