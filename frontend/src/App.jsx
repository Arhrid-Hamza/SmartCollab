import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute, Spinner } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { ProfDashboardPage } from './pages/ProfDashboardPage';
import { ModulePage } from './pages/ModulePage';
import AssignedProjectPage from './pages/AssignedProjectPage';

// Un seul frontend : la page d'accueil dépend du rôle lu dans le JWT / profil (ADMIN, CAMPUS_ADMIN, PROFESSOR, STUDENT)
const RoleHome = () => {
  const { user, logout } = useAuth();
  switch (user?.role) {
    case 'ADMIN':
    case 'CAMPUS_ADMIN': // même interface, limitée à son campus
      return <AdminDashboardPage />;
    case 'PROFESSOR':
      return <ProfDashboardPage />;
    case 'STUDENT':
      return <StudentDashboardPage />;
    default:
      // Connecté mais rôle inconnu : on ne renvoie PAS vers /login (/login renverrait vers / : boucle = page blanche)
      if (user) {
        return (
          <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-50 p-6 text-center">
            <p className="text-slate-700">Votre rôle (« {String(user.role)} ») n’est pas pris en charge par cette interface.</p>
            <button type="button" onClick={logout} className="px-5 py-2 rounded-lg bg-[#15885a] text-white font-semibold">Se déconnecter</button>
          </div>
        );
      }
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
          <Route path="/assigned-projects/:applicationId" element={<ProtectedRoute allowedRoles={['STUDENT']}><AssignedProjectPage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
