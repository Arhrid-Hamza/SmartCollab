import { useEffect, useState } from 'react';
import api from '../api/client';
import { fetchHistory } from './StudentChatService';

const latest = (dates) => dates.filter(Boolean).sort((a, b) => Date.parse(b) - Date.parse(a))[0];

/**
 * Ma dernière activité par professeur : { professorId: date ISO }.
 * Compte : une de MES tâches / mini-tâches passée à « Fini », ou un message que J'AI envoyé au professeur
 * (discussion privée du groupe). Ouvrir une carte ne compte pas, les diffusions du professeur non plus.
 */
export default function useLastActivity(userId) {
  const [byProfessor, setByProfessor] = useState({});

  useEffect(() => {
    if (!userId) return undefined;
    let alive = true;

    const ofProject = async (project) => {
      const teams = (await api.get(`/students/projects/${project.id}/teams`)).data || [];
      const mine = teams.find((t) => (t.memberIds || []).includes(userId));
      if (!mine) return undefined;
      const [events, messages] = await Promise.all([
        api.get(`/students/projects/${project.id}/teams/${mine.id}/activity`).then((r) => r.data.events).catch(() => []),
        fetchHistory(project.id, mine.id, 'prof').catch(() => []),
      ]);
      return latest([
        ...events.filter((e) => e.userId === userId && e.status === 'FINI').map((e) => e.at),
        ...messages.filter((m) => m.senderId === userId && !m.deleted && !m.broadcast).map((m) => m.createdAt),
      ]);
    };

    (async () => {
      const projects = (await api.get('/projects/published')).data || [];
      const dates = await Promise.all(projects.map((p) => ofProject(p).catch(() => undefined)));
      const result = {};
      projects.forEach((p, i) => {
        result[p.professorId] = latest([result[p.professorId], dates[i]]);
      });
      if (alive) setByProfessor(result);
    })().catch(() => {});

    return () => {
      alive = false;
    };
  }, [userId]);

  return byProfessor;
}
