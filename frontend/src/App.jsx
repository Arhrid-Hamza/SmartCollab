import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute, Spinner } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { ProfDashboardPage } from './pages/ProfDashboardPage';
import { ModulePage } from './pages/ModulePage';

// Un seul frontend : la page d'accueil dépend du rôle lu dans le JWT / profil (ADMIN, PROFESSOR, STUDENT)
const RoleHome = () => {
  const { user } = useAuth();
  switch (user?.role) {
    case 'ADMIN':
      return <AdminDashboardPage />;
    case 'PROFESSOR':
      return <ProfDashboardPage />;
    case 'STUDENT':
      return <StudentDashboardPage />;
    default:
      return <Navigate to="/login" replace />;
  }
};

const LoginRoute = () => {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (isAuthenticated && user) return <Navigate to="/" replace />;
  return <LoginPage />;
};

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginRoute />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <RoleHome />
              </ProtectedRoute>
            }
          />
          <Route
            path="/modules/:professorId"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <ModulePage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
