import React, { createContext, useContext } from 'react';
import api from '../api/client';

// Application de connexion : elle ne garde AUCUNE session. Elle authentifie, puis le LoginPage
// envoie l'utilisateur (avec son JWT) vers le frontend du bon service selon son rôle.
const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const login = async (email, password) => {
    const response = await api.post('/auth/login', { email, password });
    const { token, user } = response.data;

    // Auth OK -> on regarde le rôle : un ADMIN doit passer par le service admin (même JWT)
    if (user.role === 'ADMIN') {
      try {
        await api.get('/admin/session', { headers: { Authorization: `Bearer ${token}` } });
      } catch (err) {
        const adminError = new Error('admin-service');
        adminError.userMessage = !err.response
          ? 'Le service admin est injoignable. Lancez admin-service (et la gateway) puis réessayez.'
          : 'Accès refusé par le service admin.';
        throw adminError;
      }
    }
    return { token, user };
  };

  const register = async (formData) => {
    const response = await api.post('/auth/register', formData);
    return { token: response.data.token, user: response.data.user };
  };

  return <AuthContext.Provider value={{ login, register }}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
