import { useEffect, useState } from 'react';
import api from '../api/client';

/**
 * Activité et avancement du groupe. Rechargés tout de suite quand je change un statut,
 * et toutes les 10 s pour voir ce que font les autres membres.
 * null = chargement, false = erreur.
 */
export default function useActivity(projectId, teamId) {
  const [data, setData] = useState(null);

  useEffect(() => {
    setData(null);
    if (!teamId) return undefined;
    let alive = true;
    const load = () =>
      api
        .get(`/students/projects/${projectId}/teams/${teamId}/activity`)
        .then((res) => alive && setData(res.data))
        .catch(() => alive && setData((cur) => cur || false));
    load();
    const timer = setInterval(load, 10000);
    window.addEventListener('smartcollab:mini-status', load);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('smartcollab:mini-status', load);
    };
  }, [projectId, teamId]);

  return data;
}
