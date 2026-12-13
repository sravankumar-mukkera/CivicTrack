import { useCallback, useEffect, useState } from 'react';
import {
  authApi,
  clearAuthStorage,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from '../api/api';
import { AuthContext } from './useAuth';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isUserLoaded, setIsUserLoaded] = useState(() =>
    !getAccessToken() && !getRefreshToken()
  );
  const [authNotice, setAuthNotice] = useState('');

  const clearSessionState = useCallback((notice = '') => {
    clearAuthStorage();
    setUser(null);
    setIsUserLoaded(true);
    setAuthNotice(notice);
  }, []);

  const logout = useCallback(
    async (notice = '') => {
      const refresh = getRefreshToken();
      if (refresh) {
        try {
          await authApi.logout(refresh);
        } catch {
          // Even if the token was already expired/blacklisted, still clear local cookies
        }
      }
      clearSessionState(notice);
    },
    [clearSessionState]
  );

  const refreshProfile = useCallback(async () => {
    const profile = await authApi.getProfile();
    setUser(profile);
    setIsUserLoaded(true);
    return profile;
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      if (!getAccessToken() && !getRefreshToken()) {
        if (active) setIsUserLoaded(true);
        return;
      }

      try {
        const profile = await authApi.getProfile();
        if (active) {
          setUser(profile);
        }
      } catch {
        if (active) {
          clearAuthStorage();
          setUser(null);
        }
      } finally {
        if (active) setIsUserLoaded(true);
      }
    }

    bootstrapSession();

    const handleAuthExpired = () => {
      clearSessionState('Your session has expired. Please log in again.');
    };

    window.addEventListener('civictrack:auth-expired', handleAuthExpired);
    return () => {
      active = false;
      window.removeEventListener('civictrack:auth-expired', handleAuthExpired);
    };
  }, [clearSessionState]);

  const login = useCallback(async (identifier, password) => {
    const data = await authApi.login({
      username: identifier.trim(),
      password,
    });
    setTokens(data.access, data.refresh);
    const profile = await authApi.getProfile();
    setUser(profile);
    setIsUserLoaded(true);
    setAuthNotice('');
    return profile;
  }, []);

  const register = useCallback(async (payload) => {
    return authApi.register(payload);
  }, []);

  const clearAuthNotice = useCallback(() => setAuthNotice(''), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isOfficer: Boolean(user?.is_officer || user?.role === 'officer' || user?.user_type === 'officer'),
        isUserLoaded,
        isInitializing: !isUserLoaded,
        authNotice,
        setAuthNotice,
        clearAuthNotice,
        login,
        register,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
