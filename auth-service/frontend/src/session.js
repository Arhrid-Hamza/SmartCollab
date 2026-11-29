// Le frontend de chaque service est une application séparée (origine différente => localStorage séparé).
// Le JWT est donc transmis d'une application à l'autre dans le fragment d'URL : http://app/#token=...
export const APPS = {
  auth: import.meta.env.VITE_AUTH_APP_URL || 'http://localhost:5173',
  admin: import.meta.env.VITE_ADMIN_APP_URL || 'http://localhost:5174',
  student: import.meta.env.VITE_STUDENT_APP_URL || 'http://localhost:5175',
  prof: import.meta.env.VITE_PROF_APP_URL || 'http://localhost:5176',
};

// ADMIN -> frontend admin ; PROFESSOR -> frontend prof ; STUDENT -> frontend étudiant
export const appUrlForRole = (role) => {
  if (role === 'ADMIN') return APPS.admin;
  if (role === 'PROFESSOR') return APPS.prof;
  return APPS.student;
};

export const goToApp = (role, token) => {
  window.location.replace(`${appUrlForRole(role)}/#token=${encodeURIComponent(token)}`);
};

export const redirectToLogin = () => {
  window.location.replace(`${APPS.auth}/login`);
};

// Lit #token=... dans l'URL, le range dans le localStorage de CETTE application puis efface le fragment
export const captureTokenFromHash = () => {
  const match = window.location.hash.match(/[#&]token=([^&]+)/);
  if (!match) return;
  try {
    localStorage.setItem('emsicollab_token', decodeURIComponent(match[1]));
    localStorage.removeItem('emsicollab_user');
  } catch {
    // stockage indisponible : l'utilisateur devra se reconnecter
  }
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
};
