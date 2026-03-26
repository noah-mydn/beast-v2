import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiLogin, apiRegister, apiUpdatePublicKey } from '../utils/api';
import {
  generateAndStoreKeypair,
  loadKeyPairFromIDB,
} from '../utils/crypto';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(() => JSON.parse(localStorage.getItem('beast_user') || 'null'));
  const [keyPair, setKeyPair] = useState(null);

  // On mount or user change — load keypair from IndexedDB
  useEffect(() => {
    if (!user) return;
    loadKeyPairFromIDB().then((kp) => {
      if (kp) setKeyPair(kp);
    });
  }, [user]);

  const persist = (data) => {
    localStorage.setItem('beast_user', JSON.stringify(data));
    setUser(data);
  };

  const register = useCallback(async ({ username, email, password }) => {
    // 1. Generate keypair in browser
    const { publicKeyJwk } = await generateAndStoreKeypair();
    // 2. Send publicKey to server with registration
    const { data } = await apiRegister({ username, email, password, publicKey: publicKeyJwk });
    persist(data);
    // 3. Load keypair into state
    const kp = await loadKeyPairFromIDB();
    setKeyPair(kp);
    return data;
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const { data } = await apiLogin({ email, password });
    persist(data);

    // Check if we have a keypair in IndexedDB already
    let kp = await loadKeyPairFromIDB();

    if (!kp) {
      // New device — generate a fresh keypair and upload the new public key
      const { publicKeyJwk } = await generateAndStoreKeypair();
      await apiUpdatePublicKey(publicKeyJwk);
      // update stored user with new publicKey
      persist({ ...data, publicKey: publicKeyJwk });
      kp = await loadKeyPairFromIDB();
    } else if (!data.publicKey) {
      // Server has no public key yet — upload the one we have
      const { publicKeyJwk } = await generateAndStoreKeypair();
      await apiUpdatePublicKey(publicKeyJwk);
      persist({ ...data, publicKey: publicKeyJwk });
      kp = await loadKeyPairFromIDB();
    }

    setKeyPair(kp);
    return data;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('beast_user');
    setUser(null);
    setKeyPair(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, keyPair, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
