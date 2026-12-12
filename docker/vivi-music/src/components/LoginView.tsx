import React, { useEffect, useState } from 'react';
import { MaterialIcon } from './MaterialIcon';

export interface UserSession {
  displayName: string;
  mode: 'google' | 'local';
  cookie?: string;
}

interface LoginViewProps {
  session: UserSession | null;
  onLogin: (session: UserSession) => void;
  onLogout: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ session, onLogin, onLogout }) => {
  const [nameInput, setNameInput] = useState('');
  const [extInstalled, setExtInstalled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.source !== window || !event.data || typeof event.data !== 'object') return;
      const msg = event.data as {
        type?: string;
        installed?: boolean;
        ok?: boolean;
        cookie?: string;
        error?: string;
      };

      if (msg.type === 'VIVI_EXT_READY' || (msg.type === 'VIVI_EXT_STATUS' && msg.installed)) {
        setExtInstalled(true);
      }

      if (msg.type === 'VIVI_GOOGLE_SIGN_IN_RESULT') {
        if (!msg.ok || !msg.cookie) {
          setLoading(false);
          setError(msg.error ?? 'Google sign-in was cancelled or failed.');
          return;
        }
        try {
          const res = await fetch('/api/ytm/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-ytm-cookie': msg.cookie },
            body: JSON.stringify({}),
          });
          const data = (await res.json()) as { ok?: boolean; accountName?: string; error?: string };
          if (!res.ok || !data.ok) {
            setError(data.error ?? 'Could not verify your YouTube Music session.');
            setLoading(false);
            return;
          }
          onLogin({
            displayName: nameInput.trim() || data.accountName || 'YouTube Music',
            mode: 'google',
            cookie: msg.cookie,
          });
        } catch {
          setError('Network error verifying YouTube Music account.');
        } finally {
          setLoading(false);
        }
      }
    };

    window.addEventListener('message', onMessage);
    window.postMessage({ type: 'VIVI_CHECK_EXTENSION' }, '*');
    const recheck = () => window.postMessage({ type: 'VIVI_CHECK_EXTENSION' }, '*');
    window.addEventListener('focus', recheck);

    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('focus', recheck);
    };
  }, [nameInput, onLogin]);

  const handleGoogleSignIn = () => {
    setError('');
    setLoading(true);
    window.postMessage({ type: 'VIVI_GOOGLE_SIGN_IN' }, '*');
  };

  const handleLocalSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const name = nameInput.trim();
    if (!name) {
      setError('Enter a display name for a local profile.');
      return;
    }
    onLogin({ displayName: name, mode: 'local' });
  };

  if (session) {
    return (
      <section className="m3e-login-wrap" aria-label="Account">
        <div className="m3e-login-card">
          <div className="m3e-login-avatar">
            <MaterialIcon name="person" size={32} filled />
          </div>
          <h2>{session.displayName}</h2>
          <p className="m3e-login-sub">
            {session.mode === 'google'
              ? 'Synced with your Google / YouTube Music account. Recommendations, Library, Playlists, and History are live.'
              : 'Signed in with a local profile. Liked songs and history are saved in your browser.'}
          </p>
          <div className="m3e-seg-list" style={{ width: '100%', textAlign: 'left' }}>
            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Account sync</strong>
                <span>{session.mode === 'google' ? 'YouTube Music Full Sync' : 'Local Profile'}</span>
              </div>
              <span className="m3-dynamic-badge header-live-pill">Connected</span>
            </div>
          </div>
          <button type="button" className="m3e-login-primary" onClick={onLogout}>
            <MaterialIcon name="logout" size={18} />
            <span>Sign out</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="m3e-login-wrap" aria-label="Sign in">
      <div className="m3e-login-grid">
        <div className="m3e-login-card">
          <div className="m3e-login-avatar">
            <MaterialIcon name="account_circle" size={32} filled />
          </div>
          <h2>Sign in with Google</h2>
          <p className="m3e-login-sub">
            Import your real YouTube Music algorithm, recommendations, library, playlists, and
            listening history with one click—no manual cookie copying.
          </p>

          {error && <div className="m3e-login-error">{error}</div>}

          {extInstalled ? (
            <div className="m3e-login-actions" style={{ justifyContent: 'center' }}>
              <button
                type="button"
                className="m3e-login-primary"
                onClick={handleGoogleSignIn}
                disabled={loading}
              >
                <MaterialIcon name="login" size={18} />
                <span>{loading ? 'Connecting to Google...' : 'Sign in with Google'}</span>
              </button>
            </div>
          ) : (
            <div className="m3e-oauth-box">
              <span className="m3e-oauth-label">
                1-minute one-time setup · VIVI YTM Connect Extension
              </span>
              <div className="m3e-login-actions" style={{ justifyContent: 'center' }}>
                <a
                  href="/vivi-ytm-connect.zip"
                  download="vivi-ytm-connect.zip"
                  className="m3e-login-primary"
                  style={{ textDecoration: 'none' }}
                >
                  <MaterialIcon name="download" size={18} />
                  <span>Download Extension (.zip)</span>
                </a>
                <button
                  type="button"
                  className="m3e-login-secondary"
                  onClick={() => window.postMessage({ type: 'VIVI_CHECK_EXTENSION' }, '*')}
                >
                  I&apos;ve installed it
                </button>
              </div>
            </div>
          )}

          <form className="m3e-login-form" onSubmit={handleLocalSignIn} style={{ marginTop: 8 }}>
            <label className="m3e-field">
              <span>Or use a local browser profile</span>
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  type="text"
                  placeholder="Display name"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                />
                <button type="submit" className="m3e-login-secondary" style={{ flexShrink: 0 }}>
                  Continue
                </button>
              </div>
            </label>
          </form>
        </div>

        {!extInstalled && (
          <div className="m3e-seg-list">
            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>1. Download &amp; unzip</strong>
                <span>Download the tiny 15 KB VIVI YTM Connect extension above and unzip it.</span>
              </div>
            </div>
            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>2. Load in Zen / Firefox (or Chrome)</strong>
                <span>
                  Zen / Firefox: open about:debugging#/runtime/this-firefox → Load Temporary Add-on
                  → pick manifest.json (or the .zip). Chrome: chrome://extensions → Load unpacked.
                </span>
              </div>
            </div>
            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>3. One-click Sign in with Google</strong>
                <span>Return here and click &ldquo;Sign in with Google&rdquo;—your full YouTube Music account syncs automatically.</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
