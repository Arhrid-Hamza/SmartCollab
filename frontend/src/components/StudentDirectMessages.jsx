import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { GraduationCap, MessageSquare, Paperclip, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { assetUrl } from '../api/client';
import GroupMessage from './GroupMessage';
import { fetchDirectSummaries } from '../services/chatService';

const seenStorageKey = (userId) => `smartcollab:student-direct-seen:${userId || 'anon'}`;
const readSeen = (userId) => {
  try { return JSON.parse(localStorage.getItem(seenStorageKey(userId)) || '{}') || {}; }
  catch { return {}; }
};
const writeSeen = (userId, map) => {
  try { localStorage.setItem(seenStorageKey(userId), JSON.stringify(map)); }
  catch { /* ignore */ }
};

/**
 * Tiroir « Messages des professeurs » (canal DIRECT) :
 * permet à TOUT étudiant (même sans groupe de projet) de recevoir les cours, TP, PDF, annonces et messages directs de ses professeurs et d'y répondre.
 */
export default function StudentDirectMessages({ professors = [], initialProfessorId = null }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [summaries, setSummaries] = useState({}); // professorId -> summary
  const [seen, setSeen] = useState(() => readSeen(user?.id));
  const [selectedProfId, setSelectedProfId] = useState(initialProfessorId || professors[0]?.id || '');

  const loadSummaries = useCallback(async () => {
    try {
      const list = await fetchDirectSummaries();
      const map = {};
      (list || []).forEach((s) => {
        map[String(s.projectId)] = s;
      });
      setSummaries(map);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (!user?.id) return undefined;
    loadSummaries();
    const timer = window.setInterval(loadSummaries, 15000);
    return () => window.clearInterval(timer);
  }, [user?.id, loadSummaries]);

  useEffect(() => {
    if (initialProfessorId) {
      setSelectedProfId(initialProfessorId);
    } else if (!selectedProfId && professors.length) {
      setSelectedProfId(professors[0].id);
    }
  }, [initialProfessorId, professors, selectedProfId]);

  const markSeen = useCallback((profId, iso) => {
    if (!profId) return;
    const key = String(profId);
    const stamp = iso || new Date().toISOString();
    setSeen((prev) => {
      if (prev[key] && new Date(prev[key]) >= new Date(stamp)) return prev;
      const next = { ...prev, [key]: stamp };
      writeSeen(user?.id, next);
      return next;
    });
  }, [user?.id]);

  useEffect(() => {
    if (open && selectedProfId) {
      markSeen(selectedProfId, summaries[String(selectedProfId)]?.lastMessage?.createdAt);
    }
  }, [open, selectedProfId, summaries, markSeen]);

  const unreadByProf = useMemo(() => {
    const out = {};
    professors.forEach((p) => {
      const s = summaries[String(p.id)];
      const last = s?.lastMessage;
      if (!last || last.senderId === user?.id) { out[p.id] = false; return; }
      const seenAt = seen[String(p.id)];
      out[p.id] = !seenAt || new Date(last.createdAt) > new Date(seenAt);
    });
    return out;
  }, [professors, summaries, seen, user?.id]);

  const unreadCount = useMemo(() => Object.values(unreadByProf).filter(Boolean).length, [unreadByProf]);
  const currentProf = professors.find((p) => String(p.id) === String(selectedProfId)) || professors[0] || null;

  const handleMessageReceived = useCallback((msg, isHistory) => {
    if (!msg) return;
    const pid = String(msg.projectId);
    setSummaries((prev) => {
      const existing = prev[pid];
      const existingTime = existing?.lastMessage ? new Date(existing.lastMessage.createdAt).getTime() : 0;
      const incomingTime = new Date(msg.createdAt).getTime();
      if (existing && incomingTime < existingTime) return prev;
      return {
        ...prev,
        [pid]: {
          projectId: msg.projectId,
          teamId: msg.teamId,
          messageCount: isHistory ? Math.max(existing?.messageCount || 0, 1) : (existing?.messageCount || 0) + 1,
          lastMessage: msg,
        },
      };
    });
    if (open && String(selectedProfId) === pid) markSeen(pid, msg.createdAt);
  }, [open, selectedProfId, markSeen]);

  if (!professors.length) return null;

  return createPortal(
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 left-6 z-40 inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#0c5d3e] to-[#0f766e] px-5 py-3 text-sm font-bold text-white shadow-xl ring-1 ring-white/25 transition hover:-translate-y-0.5 hover:brightness-110"
        aria-label="Ouvrir les messages des professeurs"
      >
        <MessageSquare className="h-4 w-4" />
        <span>Messages des profs</span>
        {unreadCount > 0 && (
          <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1.5 text-[11px] font-extrabold text-slate-950">
            {unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm"
            />
            <motion.aside
              key="drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Messages des professeurs"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 240, damping: 28 }}
              className="fixed inset-y-0 left-0 z-50 flex w-full max-w-[780px] flex-col overflow-hidden bg-[#101816] text-white shadow-2xl"
            >
              <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-white/[0.04] px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-400/20 text-emerald-300">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="m-0 text-base font-bold">Messages de vos professeurs</h2>
                    <p className="m-0 text-xs text-white/55">Cours, TP, PDF, annonces et discussions directes</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fermer"
                  className="rounded-xl p-2 text-white/60 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </header>

              <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)]">
                <nav className="max-h-40 overflow-y-auto border-b border-white/10 p-2 md:max-h-none md:border-b-0 md:border-r">
                  {professors.map((p) => {
                    const active = String(currentProf?.id) === String(p.id);
                    const last = summaries[String(p.id)]?.lastMessage;
                    const unread = unreadByProf[p.id];
                    const name = `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Professeur';
                    const initials = `${p.firstName?.[0] || ''}${p.lastName?.[0] || ''}`.toUpperCase() || 'PR';
                    return (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => setSelectedProfId(p.id)}
                        className={`flex w-full items-start gap-2.5 rounded-2xl p-2.5 text-left transition ${active ? 'bg-emerald-400/15 ring-1 ring-emerald-400/30' : 'hover:bg-white/[0.06]'}`}
                      >
                        <span className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-600/40 text-xs font-bold text-white">
                          {p.avatarUrl ? <img src={assetUrl(p.avatarUrl)} alt="" className="h-full w-full object-cover" /> : initials}
                          {unread && <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-[#101816]" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-bold text-white">Pr. {name}</span>
                          <span className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-white/55">
                            {last?.attachment && <Paperclip className="h-3 w-3 shrink-0" />}
                            <span className="truncate">{last ? (last.content || last.attachment?.name || last.title || 'Message') : (p.modules?.[0] || 'Professeur')}</span>
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </nav>

                <div className="flex min-h-0 flex-1 flex-col">
                  {currentProf ? (
                    <GroupMessage
                      key={`direct:${currentProf.id}:${user?.id}`}
                      projectId={currentProf.id}
                      teamId={user?.id}
                      channel="DIRECT"
                      onMessageReceived={handleMessageReceived}
                      emptyTitle={`Pr. ${currentProf.firstName || ''} ${currentProf.lastName || ''}`}
                      emptyDescription="Les notes de cours, TP, PDF et annonces envoyés par ce professeur apparaîtront ici en direct."
                    />
                  ) : null}
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>,
    document.body,
  );
}
