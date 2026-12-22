import { useCallback, useEffect, useState } from 'react';
import { connectChat, fetchHistory } from './StudentChatService';

const readSeen = (key) => Number(localStorage.getItem(key)) || 0;

/**
 * Nombre de messages reçus des autres et pas encore lus dans une discussion (50 au plus : la taille de l'historique).
 * open : la discussion est à l'écran, tout ce qui arrive est donc lu.
 * La date du dernier message lu est gardée dans le navigateur, le compteur survit à un rechargement de la page.
 */
export default function useUnread({ projectId, teamId, channel, userId, open }) {
  const key = `smartcollab:seen:${userId}:${teamId}:${channel}`;
  const [received, setReceived] = useState({ key, list: [] });
  const [, setVersion] = useState(0); // force le recalcul après « lu »

  const add = useCallback(
    (incoming) => {
      setReceived((cur) => {
        const byId = new Map((cur.key === key ? cur.list : []).map((m) => [m.id, m]));
        incoming.forEach((m) => byId.set(m.id, m));
        return { key, list: [...byId.values()] };
      });
    },
    [key],
  );

  useEffect(() => {
    if (!projectId || !teamId || !userId) return undefined;
    let alive = true;
    const load = () =>
      fetchHistory(projectId, teamId, channel)
        .then((list) => alive && add(list))
        .catch(() => {});
    load();
    const chat = connectChat({
      projectId,
      teamId,
      channel,
      onMessage: (m) => alive && add([m]),
      onStatus: (up) => alive && up && load(),
    });
    return () => {
      alive = false;
      chat.disconnect();
    };
  }, [projectId, teamId, channel, userId, add]);

  const list = received.key === key ? received.list : [];
  const others = list.filter((m) => m.senderId !== userId && !m.deleted);
  const latest = others.reduce((max, m) => Math.max(max, Date.parse(m.createdAt)), 0);
  const seen = readSeen(key);

  useEffect(() => {
    if (open && latest > readSeen(key)) {
      localStorage.setItem(key, String(latest));
      setVersion((v) => v + 1);
    }
  }, [open, latest, key]);

  return open ? 0 : others.filter((m) => Date.parse(m.createdAt) > seen).length;
}
