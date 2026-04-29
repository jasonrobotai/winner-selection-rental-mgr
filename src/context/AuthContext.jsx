import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  loadGapi, loadGis, initTokenClient, requestToken,
  revokeToken, getUserInfo, waitForReady,
  signInWithRedirect, handleRedirectCallback,
} from '../services/auth';
import { clearSpreadsheetCache } from '../services/sheets';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apisReady, setApisReady] = useState(false);

  useEffect(() => {
    async function init() {
      // Must parse redirect fragment before any navigation clears it
      const redirectToken = handleRedirectCallback();

      await Promise.all([loadGapi(), loadGis()]);
      await waitForReady();

      // PWA redirect-flow: access_token returned in URL hash after redirect
      if (redirectToken) {
        window.gapi.client.setToken(redirectToken);
        try {
          const info = await getUserInfo();
          setUser(info);
        } catch (e) {
          console.error('[auth] PWA redirect getUserInfo 失敗:', e);
        }
      }

      initTokenClient(async () => {
        try {
          const info = await getUserInfo();
          setUser(info);
        } catch (e) {
          console.error('[auth] getUserInfo 失敗:', e);
        }
      });
      setApisReady(true);
      setLoading(false);
    }
    init();
  }, []);

  const signIn = useCallback(() => {
    const isPWA = window.navigator.standalone === true;
    if (isPWA) {
      signInWithRedirect();
    } else {
      requestToken('consent');
    }
  }, []);

  const signOut = useCallback(() => {
    revokeToken();
    clearSpreadsheetCache();
    localStorage.removeItem('rms_root_folder_id');
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, apisReady, signIn, signOut, isAuthed: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
