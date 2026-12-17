import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { CAMPUSES, BACKEND_CAMPUS } from './AdminCampusPanel';

// Rôles qui accèdent au tableau de bord d'administration
export const ADMIN_ROLES = ['ADMIN', 'CAMPUS_ADMIN'];
export const isAdminRole = (role) => ADMIN_ROLES.includes(role);

// Code backend d'un campus (ex. ORANGERS) -> id du sélecteur (ex. ORANGER)
export const campusIdOf = (code) => Object.keys(BACKEND_CAMPUS).find((k) => BACKEND_CAMPUS[k] === code) || null;

/**
 * Portée de l'administrateur connecté :
 *  - ADMIN (super admin)  : tous les campus, peut gérer les administrateurs de campus ;
 *  - CAMPUS_ADMIN         : UN seul campus (celui de son compte), jamais de gestion d'admins.
 * `campuses` = liste des campus que l'utilisateur peut voir / choisir.
 */
export const useCampusScope = () => {
  const { user } = useAuth();
  return useMemo(() => {
    const isCampusAdmin = user?.role === 'CAMPUS_ADMIN';
    const isSuperAdmin = user?.role === 'ADMIN';
    const lockedCampusId = isCampusAdmin ? campusIdOf(user?.campus) : null;
    const campuses = isCampusAdmin ? CAMPUSES.filter((c) => c.id === lockedCampusId) : CAMPUSES;
    return { user, isCampusAdmin, isSuperAdmin, lockedCampusId, campuses };
  }, [user]);
};
