// src/ui/screens/LoginScreen.tsx
import React, { useState } from 'react';
import { useAuthStore } from '../../store/authStore';
import { strings } from '../../i18n';
import { Lock, Store, User } from 'lucide-react';

const LoginScreen: React.FC = () => {
  const { login, error, isLoading, clearError } = useAuthStore();

  const [storeCode, setStoreCode] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeCode || !username || !password) return;
    await login(storeCode, username, password);
  };

  return (
    <div className="login-screen" style={{
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      minHeight: '100vh',
      background: 'var(--login-bg)',
      padding: '2rem 1.25rem',
      position: 'relative',
      overflow: 'hidden',
      direction: 'rtl',
    }}>
      <style>{`
        .login-screen {
          --login-bg: var(--background);
          --login-surface: var(--surface);
          --login-surface-glass: rgba(255, 255, 255, 0.85);
          --login-text: var(--text);
          --login-text-muted: var(--text-muted);
          --login-text-light: var(--text-light);
          --login-primary: var(--primary);
          --login-primary-light: var(--primary-light);
          --login-primary-lighter: var(--primary-lighter);
          --login-primary-rgb: 5, 161, 127;
          --login-secondary: var(--secondary);
          --login-border: var(--border);
          --login-success: var(--success);
          font-family: var(--font-family);
        }
        [data-theme="dark"] .login-screen {
          --login-bg: #070f1e;
          --login-surface: var(--surface);
          --login-surface-glass: rgba(21, 34, 56, 0.7);
          --login-text: var(--text);
          --login-text-muted: var(--text-muted);
          --login-text-light: var(--text-light);
          --login-primary: var(--primary);
          --login-primary-light: var(--primary-light);
          --login-primary-lighter: var(--primary-lighter);
          --login-primary-rgb: 12, 209, 165;
          --login-secondary: var(--secondary);
          --login-border: var(--border);
          --login-success: var(--success);
        }
        @keyframes float-1 {
          0% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(40px, -60px) scale(1.2); }
          100% { transform: translate(0px, 0px) scale(1); }
        }
        @keyframes float-2 {
          0% { transform: translate(0px, 0px) scale(1.1); }
          50% { transform: translate(-50px, 40px) scale(0.9); }
          100% { transform: translate(0px, 0px) scale(1.1); }
        }
        .login-screen .glow-blob-1 {
          animation: float-1 18s infinite ease-in-out;
        }
        .login-screen .glow-blob-2 {
          animation: float-2 22s infinite ease-in-out;
        }
        .login-screen .login-logo-container {
          background: #ffffff;
          box-shadow: 0 12px 32px rgba(0, 42, 84, 0.08), 0 2px 8px rgba(0, 42, 84, 0.04);
          border: 1px solid rgba(0, 42, 84, 0.06);
          border-radius: 26px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 90px;
          height: 90px;
          padding: 8px;
          overflow: hidden;
          transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        }
        [data-theme="dark"] .login-screen .login-logo-container {
          background: #ffffff;
          box-shadow: 0 12px 36px rgba(0, 0, 0, 0.5), 0 2px 10px rgba(0, 0, 0, 0.3);
          border: 1px solid rgba(255, 255, 255, 0.15);
        }
        .login-screen .login-logo-container:hover {
          transform: translateY(-3px) scale(1.03);
          box-shadow: 0 16px 40px rgba(0, 42, 84, 0.12);
        }
        .login-screen .login-title {
          font-family: var(--font-family);
          font-weight: 900;
          color: var(--login-text);
          background: linear-gradient(135deg, var(--login-text) 30%, var(--login-primary) 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        [data-theme="dark"] .login-screen .login-title {
          background: linear-gradient(135deg, #ffffff 30%, var(--login-primary) 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        .login-screen .login-form-card {
          background: var(--login-surface-glass);
          border: 1px solid rgba(255, 255, 255, 0.4);
          backdrop-filter: blur(24px);
          -webkit-backdrop-filter: blur(24px);
          border-radius: 28px;
          padding: 2.25rem 2rem;
          box-shadow: 0 30px 60px -15px rgba(0, 20, 50, 0.12), 0 15px 30px -10px rgba(0, 20, 50, 0.08), inset 0 1px 1px rgba(255, 255, 255, 0.3);
          transition: all 0.3s ease;
        }
        [data-theme="dark"] .login-screen .login-form-card {
          border: 1px solid rgba(255, 255, 255, 0.08);
          box-shadow: 0 30px 60px -15px rgba(0, 0, 0, 0.5), inset 0 1px 0px rgba(255, 255, 255, 0.05);
        }
        .login-screen .input-group {
          margin-bottom: 1.25rem;
          display: flex;
          flex-direction: column;
          gap: 0.4rem;
        }
        .login-screen .login-label {
          font-family: var(--font-family);
          font-size: 0.8rem;
          font-weight: 700;
          color: var(--login-text-muted);
          margin-right: 0.25rem;
        }
        .login-screen .login-input {
          background: var(--login-surface);
          border: 1.5px solid var(--login-border);
          color: var(--login-text);
          font-family: var(--font-family);
          padding: 0.85rem 1rem 0.85rem 2.75rem;
          border-radius: 14px;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
          font-size: 0.92rem;
          font-weight: 500;
        }
        .login-screen .login-input:hover {
          border-color: rgba(var(--login-primary-rgb), 0.5);
        }
        .login-screen .login-input:focus {
          border-color: var(--login-primary);
          box-shadow: 0 0 0 4px var(--login-primary-lighter);
          background: var(--login-surface);
          outline: none;
        }
        .login-screen .login-btn {
          background: linear-gradient(135deg, var(--login-primary) 0%, var(--login-primary-light) 100%);
          color: #ffffff;
          font-family: var(--font-family);
          border-radius: 14px;
          font-weight: 800;
          font-size: 1rem;
          padding: 0.95rem;
          border: none;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
          box-shadow: 0 8px 24px rgba(var(--login-primary-rgb), 0.25);
        }
        .login-screen .login-btn:hover {
          transform: translateY(-2px);
          box-shadow: 0 12px 28px rgba(var(--login-primary-rgb), 0.35);
          filter: brightness(1.05);
        }
        .login-screen .login-btn:active {
          transform: translateY(0);
          box-shadow: 0 6px 16px rgba(var(--login-primary-rgb), 0.2);
        }
        .login-screen .login-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
          transform: none;
          box-shadow: none;
        }
        .login-screen .login-error {
          background: rgba(239, 68, 68, 0.08);
          border: 1px solid rgba(239, 68, 68, 0.2);
          color: #ef4444;
          padding: 0.9rem 1.25rem;
          border-radius: 14px;
          margin-bottom: 1.5rem;
          font-size: 0.85rem;
          font-weight: 700;
          text-align: center;
          animation: shake 0.4s ease-in-out;
        }
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-6px); }
          75% { transform: translateX(6px); }
        }
      `}</style>

      {/* Decorative Animated Background Glow Blobs */}
      <div className="glow-blob-1" style={{
        position: 'absolute',
        top: '-10%',
        left: '-10%',
        width: '600px',
        height: '600px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(var(--login-primary-rgb), 0.08) 0%, transparent 65%)',
        filter: 'blur(60px)',
        pointerEvents: 'none',
        zIndex: 0,
      }} />
      <div className="glow-blob-2" style={{
        position: 'absolute',
        bottom: '-10%',
        right: '-10%',
        width: '600px',
        height: '600px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(245, 158, 11, 0.06) 0%, transparent 65%)',
        filter: 'blur(70px)',
        pointerEvents: 'none',
        zIndex: 0,
      }} />

      <div style={{ width: '100%', maxWidth: '420px', position: 'relative', zIndex: 1 }}>
        {/* Header / Brand */}
        <div style={{ textAlign: 'center', marginBottom: '2.25rem' }}>
          <div className="login-logo-container">
            <img src="/favicon.svg" alt="دكّان" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>
          <h1 className="login-title" style={{ fontSize: '2.5rem', fontWeight: '900', letterSpacing: '-0.03em', marginTop: '1rem', marginBottom: '0.1rem' }}>
            دكّان
          </h1>
          <p style={{
            fontSize: '0.8rem',
            fontWeight: '800',
            letterSpacing: '0.1em',
            color: 'var(--login-primary)',
            textTransform: 'uppercase',
            marginBottom: '0.4rem',
            opacity: 0.9,
          }}>
            DUKKAN
          </p>
          <p style={{
            fontSize: '0.88rem',
            fontWeight: '600',
            color: 'var(--login-text-muted)',
            opacity: 0.9,
          }}>
            نظام سحابي متكامل لإدارة نقاط البيع والمخازن
          </p>
        </div>

        {/* Error State */}
        {error && (
          <div className="login-error">
            {error}
          </div>
        )}

        {/* Form Container */}
        <form onSubmit={handleSubmit} className="login-form-card">
          <div className="input-group">
            <label className="login-label">{strings.auth.tenantLabel}</label>
            <div style={{ position: 'relative' }}>
              <input type="text" className="login-input" placeholder={strings.auth.tenantPlaceholder}
                value={storeCode} onChange={(e) => { clearError(); setStoreCode(e.target.value); }}
                disabled={isLoading}
                style={{ width: '100%', paddingRight: '2.6rem' }} />
              <Store size={18} style={{ position: 'absolute', right: '0.95rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--login-text-muted)', opacity: 0.75 }} />
            </div>
          </div>

          <div className="input-group">
            <label className="login-label">{strings.auth.usernameLabel}</label>
            <div style={{ position: 'relative' }}>
              <input type="text" className="login-input" placeholder={strings.auth.usernamePlaceholder}
                value={username} onChange={(e) => { clearError(); setUsername(e.target.value); }}
                disabled={isLoading}
                style={{ width: '100%', paddingRight: '2.6rem' }} />
              <User size={18} style={{ position: 'absolute', right: '0.95rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--login-text-muted)', opacity: 0.75 }} />
            </div>
          </div>

          <div className="input-group" style={{ marginBottom: '1.75rem' }}>
            <label className="login-label">{strings.auth.passwordLabel}</label>
            <div style={{ position: 'relative' }}>
              <input type="password" className="login-input" placeholder="••••••"
                value={password} onChange={(e) => { clearError(); setPassword(e.target.value); }}
                disabled={isLoading}
                style={{ width: '100%', paddingRight: '2.6rem' }} />
              <Lock size={18} style={{ position: 'absolute', right: '0.95rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--login-text-muted)', opacity: 0.75 }} />
            </div>
          </div>

          <button type="submit" disabled={isLoading} className="login-btn" style={{ width: '100%' }}>
            {isLoading ? strings.common.loading : strings.auth.loginButton}
          </button>
        </form>
      </div>
    </div>
  );
};

export default LoginScreen;
