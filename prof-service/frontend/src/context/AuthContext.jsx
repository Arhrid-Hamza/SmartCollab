import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/client';
import { captureTokenFromHash, goToApp, redirectToLogin } from '../session';

// Reçoit le JWT de l'application de connexion (#token=...) avant tout le reste
captureTokenFromHash();

const AuthContext = createContext(null);

// Rôles acceptés dans ce frontend (PROFESSOR). Un autre rôle est renvoyé vers son propre frontend.
const accepts = (role) => role === 'PROFESSOR';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('emsicollab_token'));
  const [loading, setLoading] = useState(true);

  const logout = () => {
    localStorage.removeItem('emsicollab_token');
    localStorage.removeItem('emsicollab_user');
    setToken(null);
    setUser(null);
    redirectToLogin();
  };

  useEffect(() => {
    const storedToken = localStorage.getItem('emsicollab_token');
    if (!storedToken) {
      redirectToLogin();
      return;
    }
    api
      .get('/users/me')
      .then((response) => {
        const me = response.data;
        if (!accepts(me.role)) {
          // Mauvais frontend pour ce rôle : on bascule vers le bon, avec le même JWT
          localStorage.removeItem('emsicollab_token');
          goToApp(me.role, storedToken);
          return;
        }
        setToken(storedToken);
        setUser(me);
        setLoading(false);
      })
      .catch(() => {
        // 401 déjà géré par l'intercepteur ; autre erreur (auth-service / gateway arrêtés) : retour au login
        logout();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, logout, isAuthenticated: !!token }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
