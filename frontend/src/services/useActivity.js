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

/**
 * Nombre de nouveautés des AUTRES membres pas encore vues dans Statistiques.
 * open : Statistiques est à l'écran, tout est donc vu (la date est gardée dans le navigateur).
 */
export function useUnseenActivity(activity, { userId, teamId, open }) {
  const key = `smartcollab:seen:${userId}:${teamId}:activity`;
  const times = activity ? activity.events.filter((e) => e.userId !== userId && e.at).map((e) => Date.parse(e.at)) : [];
  const latest = Math.max(0, ...times);

  useEffect(() => {
    if (open && latest > (Number(localStorage.getItem(key)) || 0)) localStorage.setItem(key, String(latest));
  }, [open, latest, key]);

  if (open) return 0;
  const seen = Number(localStorage.getItem(key)) || 0;
  return times.filter((t) => t > seen).length;
}
