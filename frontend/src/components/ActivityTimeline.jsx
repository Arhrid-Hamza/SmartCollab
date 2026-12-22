import React from 'react';
import { motion } from 'motion/react';
import { Check, Loader } from 'lucide-react';
import { assetUrl } from '../api/client';
import { colorFor } from '../utils/memberColors';

const when = (at) => {
  const date = new Date(at);
  const time = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return date.toDateString() === new Date().toDateString()
    ? time
    : `${date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}, ${time}`;
};

const Note = ({ children }) => <p className="m-0 text-sm leading-relaxed text-white/60">{children}</p>;

/** Statistiques : la ligne du temps du groupe. Un point (photo) par tâche en cours ou finie, la plus récente en bas. */
const ActivityTimeline = ({ activity, members }) => {
  if (activity === false) return <Note>Impossible de charger l'activité du groupe pour le moment.</Note>;
  if (!activity) return <Note>Chargement…</Note>;
  if (!activity.events.length) return <Note>Aucune tâche en cours ni terminée. La première apparaîtra ici.</Note>;

  const byId = new Map((members || []).map((m) => [m.id, m]));
  return (
    <ol className="m-0 list-none p-0">
      {activity.events.map((e, i) => {
        const member = byId.get(e.userId);
        const name = `${member?.firstName || ''} ${member?.lastName || ''}`.trim() || 'Membre';
        const done = e.status === 'FINI';
        const color = done ? '#4ade80' : '#fbbf24';
        return (
          <motion.li
            key={`${e.userId}|${e.task}|${e.title}`}
            layout="position"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative flex gap-4 pb-7 last:pb-0"
          >
            {i < activity.events.length - 1 && <span aria-hidden="true" className="absolute bottom-1 left-[21px] top-12 w-px bg-white/25" />}
            <span
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold text-[#171719]"
              style={{ background: colorFor(e.userId) }}
            >
              {member?.avatarUrl ? (
                <img src={assetUrl(member.avatarUrl)} alt="" className="h-full w-full object-cover" />
              ) : (
                `${(member?.firstName || '?')[0]}${(member?.lastName || '')[0] || ''}`.toUpperCase()
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="m-0 flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-bold text-white">{name}</span>
                {e.at && <span className="flex-shrink-0 text-xs text-white/45">{when(e.at)}</span>}
              </p>
              <p className="m-0 mt-1 break-words text-sm text-white/80">{e.title}</p>
              <p className="m-0 mt-1 inline-flex items-center gap-1 text-xs font-semibold" style={{ color }}>
                {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <Loader className="h-3.5 w-3.5" />}
                {done ? 'Fini' : 'En cours'}
              </p>
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
};

export default ActivityTimeline;
