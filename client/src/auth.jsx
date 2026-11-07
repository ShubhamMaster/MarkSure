import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, university: null, loading: !!getToken() });

  const refresh = useCallback(async () => {
    if (!getToken()) return setState({ user: null, university: null, loading: false });
    try {
      const { user, university } = await api('/auth/me');
      setState({ user, university, loading: false });
    } catch {
      setToken(null);
      setState({ user: null, university: null, loading: false });
    }
    return undefined;
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const login = async (username, password) => {
    const { token } = await api('/auth/login', { method: 'POST', body: { username, password } });
    setToken(token);
    await refresh();
  };
  const logout = () => {
    setToken(null);
    setState({ user: null, university: null, loading: false });
  };

  return <AuthCtx.Provider value={{ ...state, login, logout, refresh }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

export const homeFor = (role) => ({
  STUDENT: '/student', EXAMINER: '/examiner', FACULTY: '/staff/marks', HOD: '/staff', COE: '/staff', ADMIN: '/staff',
}[role] || '/login');
