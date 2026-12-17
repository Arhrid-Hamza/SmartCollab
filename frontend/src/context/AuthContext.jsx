import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('emsicollab_token'));
  const [loading, setLoading] = useState(true);

  const clearSession = () => {
    localStorage.removeItem('emsicollab_token');
    localStorage.removeItem('emsicollab_user');
    setToken(null);
    setUser(null);
  };

  // Au chargement : on revalide le JWT auprès de auth-service (/users/me)
  useEffect(() => {
    const storedToken = localStorage.getItem('emsicollab_token');
    if (!storedToken) {
      setLoading(false);
      return;
    }
    api
      .get('/users/me')
      .then((response) => {
        setToken(storedToken);
        setUser(response.data);
      })
      .catch(() => clearSession())
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const response = await api.post('/auth/login', { email, password });
    const { token: jwtToken, user: userData } = response.data;

    // Auth OK -> on regarde le rôle : un ADMIN ou un CAMPUS_ADMIN passe aussi par le service admin (même JWT)
    if (userData.role === 'ADMIN' || userData.role === 'CAMPUS_ADMIN') {
      try {
        await api.get('/admin/session', { headers: { Authorization: `Bearer ${jwtToken}` } });
      } catch (err) {
        const adminError = new Error('admin-service');
        adminError.userMessage = !err.response
          ? 'Le service admin est injoignable. Lancez admin-service (et la gateway) puis réessayez.'
          : 'Accès refusé par le service admin.';
        throw adminError;
      }
    }

    localStorage.setItem('emsicollab_token', jwtToken);
    localStorage.setItem('emsicollab_user', JSON.stringify(userData));
    setToken(jwtToken);
    setUser(userData);
    return userData;
  };

  const register = async (formData) => {
    const response = await api.post('/auth/register', formData);
    const { token: jwtToken, user: userData } = response.data;
    localStorage.setItem('emsicollab_token', jwtToken);
    localStorage.setItem('emsicollab_user', JSON.stringify(userData));
    setToken(jwtToken);
    setUser(userData);
    return userData;
  };

  const logout = () => clearSession();

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, isAuthenticated: !!token }}>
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
