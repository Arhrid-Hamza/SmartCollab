import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { MessageSquare, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import useUnread from '../services/useUnread';
import GroupMessage from './GroupMessage';

const ACCENT = 'hsl(152 72% 62%)';

/** Côté professeur : bouton « Messages » d'un groupe (avec les non lus) et panneau de discussion à droite. */
const ProfTeamChat = ({ projectId, team }) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const unread = useUnread({ projectId, teamId: team.id, channel: 'prof', userId: user?.id, open });

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
      >
        <MessageSquare className="h-3.5 w-3.5" />
        Messages
        {unread > 0 && (
          <span
            className="absolute -right-2 -top-2 min-w-[18px] rounded-full border-2 border-white px-1 text-center text-[10px] font-bold leading-[14px] text-[#171719]"
            style={{ background: ACCENT }}
            aria-label={`${unread} messages non lus`}
          >
            {unread}
          </span>
        )}
      </button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.aside
              role="dialog"
              aria-label={`Discussion avec le groupe ${team.name}`}
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 210, damping: 28 }}
              className="fixed bottom-0 right-0 top-0 z-50 flex w-[580px] max-w-full flex-col overflow-hidden text-white"
              style={{ background: 'linear-gradient(150deg, #0e0e10 0%, #19191b 38%, #2c2d31 100%)' }}
            >
              <header className="flex flex-shrink-0 items-center justify-between gap-3 px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.09)' }}>
                <h3 className="m-0 min-w-0 truncate text-base font-bold text-white">{team.name}</h3>
                <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="rounded-full p-2 text-white/70 hover:bg-white/10 hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </header>
              <GroupMessage projectId={projectId} teamId={team.id} channel="prof" accent={ACCENT} emptyHint="Écrivez au groupe : tous ses membres pourront lire." />
            </motion.aside>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
};

export default ProfTeamChat;
