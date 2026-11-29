import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createApi } from './api';

const Session = createContext(null);
const key = 'nexcart.session';

export function decodeToken(token) {
  if (!token) return null;
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload), char => char.charCodeAt(0))));
    if (!claims.sub || !Number.isFinite(claims.exp) || claims.exp * 1000 <= Date.now()) return null;
    return { email: claims.sub, role: claims.role, expiresAt: claims.exp * 1000 };
  } catch { return null; }
}

export function SessionProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(key));
  const user = useMemo(() => decodeToken(token), [token]);
  const api = useMemo(() => createApi(user ? token : null), [token, user]);

  useEffect(() => {
    if (!user) {
      localStorage.removeItem(key);
      return;
    }
    const expiry = setTimeout(() => setToken(current => current === token ? null : current), user.expiresAt - Date.now());
    const unauthorized = event => setToken(current => current === event.detail ? null : current);
    const sync = event => { if (event.key === key) setToken(event.newValue); };
    window.addEventListener('nexcart:unauthorized', unauthorized);
    window.addEventListener('storage', sync);
    return () => {
      clearTimeout(expiry);
      window.removeEventListener('nexcart:unauthorized', unauthorized);
      window.removeEventListener('storage', sync);
    };
  }, [token, user]);

  function signIn(value) {
    if (!decodeToken(value)) throw new Error('The server returned an invalid session.');
    localStorage.setItem(key, value);
    setToken(value);
  }

  function signOut() {
    localStorage.removeItem(key);
    setToken(null);
  }

  return <Session.Provider value={{ user, token, api, signIn, signOut }}>{children}</Session.Provider>;
}

export const useSession = () => useContext(Session);
