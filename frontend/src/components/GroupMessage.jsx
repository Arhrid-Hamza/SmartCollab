import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Download, FileText, FlaskConical, GraduationCap, Megaphone, MessagesSquare, Paperclip, Send, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { connectChat, deleteProfMessage, downloadAttachment, editProfMessage, fetchHistory, sendAttachment } from '../services/chatService';
import MessageMenu from './MessageMenu';
import { colorFor } from '../utils/memberColors';

const MAX_BYTES = 20 * 1024 * 1024; // 20 Mo
const ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation';
const EXTENSIONS = ['pdf', 'doc', 'docx', 'ppt', 'pptx'];

const TYPE_META = {
  MESSAGE: { label: 'Message', badge: null, Icon: null },
  COURSE_NOTE: { label: 'Note de projet', badge: 'bg-sky-400/20 text-sky-200 border-sky-400/35', Icon: BookOpen },
  TP_NOTE: { label: 'TP', badge: 'bg-amber-400/20 text-amber-200 border-amber-400/35', Icon: FlaskConical },
  ANNOUNCEMENT: { label: 'Annonce', badge: 'bg-emerald-400/20 text-emerald-200 border-emerald-400/35', Icon: Megaphone },
};

const QUICK_TEMPLATES = [
  { type: 'COURSE_NOTE', title: 'Support de projet', label: 'Projet', text: 'Bonjour, vous trouverez ci-joint la note / le support du projet. Bonne lecture !' },
  { type: 'TP_NOTE', title: 'Consigne TP', label: 'TP', text: 'Bonjour, voici la fiche du TP. Merci de préparer les livrables pour la prochaine séance.' },
  { type: 'ANNOUNCEMENT', title: 'Rappel échéance', label: 'Rappel', text: 'Bonjour à tous, petit rappel concernant la date limite de livraison du projet.' },
];

const sizeLabel = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`);
const timeLabel = (date) => date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const dayLabel = (date) => {
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return "Aujourd'hui";
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Hier';
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
};

// Vérifie le vrai contenu du fichier (pas seulement son extension)
const looksLikeAllowedFile = async (file) => {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (!EXTENSIONS.includes(ext)) return false;
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const startsWith = (...bytes) => bytes.every((b, i) => head[i] === b);
  if (ext === 'pdf') return startsWith(0x25, 0x50, 0x44, 0x46); // %PDF
  if (ext === 'docx' || ext === 'pptx') return startsWith(0x50, 0x4b); // PK (zip)
  return startsWith(0xd0, 0xcf, 0x11, 0xe0); // doc / ppt : OLE2
};

/**
 * Discussion temps réel :
 *  - channel="TEAM"      : discussion privée entre étudiants membres du groupe
 *  - channel="PROF_TEAM" : discussion dédiée entre le professeur et les membres de cette équipe
 */
const GroupMessage = ({
  projectId,
  teamId,
  channel = 'TEAM',
  emptyTitle,
  emptyDescription,
  showProfTools = false,
  onMessageReceived,
  externalRefreshKey = 0,
}) => {
  const { user } = useAuth();
  const isProfChannel = channel === 'PROF_TEAM';
  const isDirectChannel = channel === 'DIRECT';
  const isStaffChannel = isProfChannel || isDirectChannel;
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [messageType, setMessageType] = useState('MESSAGE');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState(null); // { id, text } du message en cours de modification
  const [messages, setMessages] = useState([]);
  const [online, setOnline] = useState(false);
  const fileRef = useRef(null);
  const endRef = useRef(null);
  const chatRef = useRef(null);
  const [typers, setTypers] = useState({});
  const typerTimers = useRef({});
  const lastTypingSent = useRef(0);
  const idleTimer = useRef(null);

  const removeTyper = useCallback((id) => {
    clearTimeout(typerTimers.current[id]);
    setTypers((cur) => {
      if (!(id in cur)) return cur;
      const next = { ...cur };
      delete next[id];
      return next;
    });
  }, []);

  const handleTyping = useCallback((event) => {
    if (event.userId === user?.id) return;
    if (!event.typing) {
      removeTyper(event.userId);
      return;
    }
    clearTimeout(typerTimers.current[event.userId]);
    typerTimers.current[event.userId] = setTimeout(() => removeTyper(event.userId), 4000);
    const baseName = `${event.firstName || ''} ${event.lastName || ''}`.trim() || (event.role === 'PROFESSOR' ? 'Professeur' : 'Membre');
    setTypers((cur) => ({ ...cur, [event.userId]: event.role === 'PROFESSOR' ? `Pr. ${baseName}` : baseName }));
  }, [user?.id, removeTyper]);

  const stopTyping = () => {
    clearTimeout(idleTimer.current);
    if (lastTypingSent.current) chatRef.current?.typing(false);
    lastTypingSent.current = 0;
  };

  const changeText = (value) => {
    setText(value);
    if (!value.trim()) {
      stopTyping();
      return;
    }
    if (Date.now() - lastTypingSent.current > 2000) {
      chatRef.current?.typing(true);
      lastTypingSent.current = Date.now();
    }
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(stopTyping, 3000);
  };

  const addMessages = useCallback((incoming) => {
    setMessages((cur) => {
      const byId = new Map(cur.map((m) => [m.id, m]));
      // un message du professeur supprimé disparaît ; celui d'un étudiant laisse « … a supprimé un message »
      incoming.forEach((m) => (m.deleted && m.senderRole === 'PROFESSOR' ? byId.delete(m.id) : byId.set(m.id, m)));
      return [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    });
  }, []);

  useEffect(() => {
    if (!projectId || !teamId) return undefined;
    let alive = true;
    const loadHistory = () =>
      fetchHistory(projectId, teamId, channel)
        .then((list) => {
          if (!alive) return;
          addMessages(list);
          if (list.length) onMessageReceived?.(list[list.length - 1], true);
        })
        .catch((err) => alive && setError(err?.response?.data?.message || "L'historique n'a pas pu être chargé."));

    loadHistory();
    chatRef.current = connectChat({
      projectId,
      teamId,
      channel,
      onMessage: (m) => {
        if (!alive) return;
        removeTyper(m.senderId);
        addMessages([m]);
        if (!m.deleted) onMessageReceived?.(m, false);
      },
      onTyping: (event) => alive && handleTyping(event),
      onError: (msg) => alive && setError(msg),
      onStatus: (up) => {
        if (!alive) return;
        setOnline(up);
        if (!up) setTypers({});
        if (up) loadHistory();
      },
    });
    return () => {
      alive = false;
      clearTimeout(idleTimer.current);
      Object.values(typerTimers.current).forEach(clearTimeout);
      chatRef.current?.disconnect();
      chatRef.current = null;
    };
  }, [projectId, teamId, channel, addMessages, handleTyping, removeTyper, onMessageReceived]);

  useEffect(() => {
    if (!externalRefreshKey || !projectId || !teamId) return;
    fetchHistory(projectId, teamId, channel)
      .then((list) => addMessages(list))
      .catch(() => {});
  }, [externalRefreshKey, projectId, teamId, channel, addMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, Object.keys(typers).length]);

  const download = (attachment) => downloadAttachment(attachment).catch(() => setError("Le fichier n'a pas pu être téléchargé."));

  // Modification / suppression de mes messages (la réponse remplace ou retire le message de même id)
  const change = async (request, fallback) => {
    setError('');
    try {
      addMessages([await request]);
      return true;
    } catch (err) {
      setError(err?.response?.data?.message || fallback);
      return false;
    }
  };
  const remove = (m) => change(deleteProfMessage(projectId, teamId, m.id), "Le message n'a pas pu être supprimé.");
  const saveEdit = async (event) => {
    event.preventDefault();
    const { id, text: value } = editing;
    if (await change(editProfMessage(projectId, teamId, id, value.trim()), "Le message n'a pas pu être modifié.")) setEditing(null);
  };

  const pickFile = async (event) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    setError('');
    if (chosen.size > MAX_BYTES) {
      setError('Le fichier dépasse 20 Mo.');
      return;
    }
    if (!(await looksLikeAllowedFile(chosen))) {
      setError('Seuls les fichiers PDF, Word (.doc, .docx) et PowerPoint (.ppt, .pptx) sont acceptés.');
      return;
    }
    setFile(chosen);
  };

  const applyTemplate = (tpl) => {
    setMessageType(tpl.type);
    setTitle(tpl.title);
    setText(tpl.text);
  };

  const canSend = (text.trim() || file) && !sending && !!teamId;

  const send = async (event) => {
    event?.preventDefault();
    if (!canSend) return;
    setSending(true);
    stopTyping();
    setError('');
    try {
      const meta = { channel, messageType: showProfTools ? messageType : 'MESSAGE', title: showProfTools ? title.trim() : '' };
      const saved = file
        ? await sendAttachment(projectId, teamId, file, text.trim(), meta)
        : await chatRef.current?.send(text.trim(), meta);
      if (saved) {
        addMessages([saved]);
        onMessageReceived?.(saved, false);
      }
      setText('');
      setTitle('');
      setMessageType('MESSAGE');
      setFile(null);
    } catch (err) {
      setError(err?.response?.data?.message || "Le message n'a pas pu être envoyé.");
    } finally {
      setSending(false);
    }
  };

  let lastDay = '';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* messages */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-5" style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.25) transparent' }}>
        {messages.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full" style={{ background: 'rgba(47,212,160,0.14)', border: '1px solid rgba(47,212,160,0.3)' }}>
              {isStaffChannel ? <GraduationCap className="h-7 w-7" style={{ color: '#2fd4a0' }} strokeWidth={1.8} /> : <MessagesSquare className="h-7 w-7" style={{ color: '#2fd4a0' }} strokeWidth={1.8} />}
            </span>
            <p className="m-0 text-sm font-semibold text-white/80">{emptyTitle || 'Aucun message pour le moment'}</p>
            <p className="m-0 max-w-[290px] text-xs leading-relaxed text-white/45">
              {emptyDescription || (isDirectChannel ? 'Conversation directe entre le professeur et l’étudiant.' : isProfChannel ? 'Échangez directement entre le professeur et les membres de cette équipe.' : 'Écrivez le premier message du groupe.')}
            </p>
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            <AnimatePresence initial={false}>
              {messages.map((m) => {
                const mine = m.senderId === user?.id;
                const fromProf = m.senderRole === 'PROFESSOR';
                const created = new Date(m.createdAt);
                const day = dayLabel(created);
                const showDay = day !== lastDay;
                lastDay = day;
                const meta = TYPE_META[m.messageType] || TYPE_META.MESSAGE;
                const TypeIcon = meta.Icon;
                const senderName = `${m.senderFirstName || ''} ${m.senderLastName || ''}`.trim() || (fromProf ? 'Professeur' : 'Membre');

                return (
                  <React.Fragment key={m.id}>
                    {showDay && (
                      <li className="my-1 flex justify-center">
                        <span className="rounded-full bg-white/[0.07] px-3 py-1 text-[10px] font-semibold text-white/50">{day}</span>
                      </li>
                    )}
                    <motion.li
                      initial={{ opacity: 0, y: 12, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.25 }}
                      className={`flex max-w-[85%] items-start gap-1 ${mine ? 'self-end' : 'self-start'}`}
                    >
                      {mine && isProfChannel && !m.deleted && (
                        <MessageMenu onEdit={() => setEditing({ id: m.id, text: m.content || '' })} onDelete={() => remove(m)} />
                      )}
                    <div
                      className={`min-w-0 rounded-2xl px-4 py-2.5 ${mine ? 'rounded-br-md' : 'rounded-bl-md'}`}
                      style={
                        mine
                          ? { background: 'rgba(47,212,160,0.16)', border: '1px solid rgba(47,212,160,0.32)' }
                          : fromProf
                            ? { background: 'linear-gradient(135deg, rgba(16,185,129,0.2), rgba(14,165,233,0.12))', border: '1px solid rgba(52,211,153,0.35)' }
                            : { background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)' }
                      }
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-1.5">
                        {!mine && (
                          <span className="text-[11px] font-bold" style={{ color: fromProf ? '#6ee7b7' : colorFor(m.senderId) }}>
                            {fromProf ? `Pr. ${senderName}` : senderName}
                          </span>
                        )}
                        {fromProf && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-200">
                            <GraduationCap className="h-2.5 w-2.5" /> Prof
                          </span>
                        )}
                        {meta.badge && TypeIcon && (
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${meta.badge}`}>
                            <TypeIcon className="h-2.5 w-2.5" /> {meta.label}
                          </span>
                        )}
                      </div>
                      {m.title && <p className="m-0 mb-1 text-xs font-bold text-white">{m.title}</p>}
                      {m.deleted && (
                        <p className="m-0 text-sm italic text-white/55">{mine ? 'Vous avez supprimé un message' : `${senderName} a supprimé un message`}</p>
                      )}
                      {editing?.id === m.id ? (
                        <form onSubmit={saveEdit} className="flex flex-col gap-2">
                          <input
                            autoFocus
                            value={editing.text}
                            maxLength={2000}
                            aria-label="Modifier le message"
                            onChange={(e) => setEditing({ id: m.id, text: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key !== 'Escape') return;
                              e.stopPropagation();
                              setEditing(null);
                            }}
                            className="w-72 max-w-full rounded-lg border border-white/25 bg-black/20 px-3 py-1.5 text-sm text-white outline-none focus:border-white/60"
                          />
                          <span className="flex justify-end gap-3 text-xs font-bold">
                            <button type="button" onClick={() => setEditing(null)} className="text-white/60 hover:text-white">Annuler</button>
                            <button type="submit" disabled={!editing.text.trim() && !m.attachment} className="text-emerald-300 disabled:opacity-40">Enregistrer</button>
                          </span>
                        </form>
                      ) : (
                        m.content && <p className="m-0 whitespace-pre-wrap break-words text-sm leading-relaxed text-white/95">{m.content}</p>
                      )}
                      {m.attachment && (
                        <button
                          type="button"
                          onClick={() => download(m.attachment)}
                          className={`flex max-w-full items-center gap-2 rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-xs text-white/90 transition hover:bg-black/30 hover:text-white ${m.content ? 'mt-2' : ''}`}
                        >
                          <FileText className="h-4 w-4 flex-shrink-0 text-emerald-300" />
                          <span className="min-w-0 truncate font-medium">{m.attachment.name}</span>
                          <span className="flex-shrink-0 text-white/45">{sizeLabel(m.attachment.size)}</span>
                          <Download className="h-3.5 w-3.5 flex-shrink-0 text-emerald-300" />
                        </button>
                      )}
                      <p className="m-0 mt-1 text-right text-[10px] text-white/40">{m.edited && !m.deleted && 'modifié · '}{timeLabel(created)}</p>
                    </div>
                    </motion.li>
                  </React.Fragment>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
        <AnimatePresence>
          {Object.entries(typers).map(([id, name]) => (
            <motion.div
              key={id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="mt-3 flex flex-shrink-0 items-center gap-2 self-start rounded-2xl rounded-bl-md border border-white/10 bg-white/[0.07] px-4 py-2.5"
              role="status"
              aria-label={`${name} est en train d'écrire`}
            >
              <span className="text-[11px] font-bold" style={{ color: colorFor(id) }}>{name}</span>
              <span className="flex items-center gap-1" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: colorFor(id) }}
                    animate={{ y: [0, -5, 0], opacity: [0.4, 1, 0.4] }}
                    transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }}
                  />
                ))}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
        <div ref={endRef} />
      </div>

      {/* barre de saisie */}
      <form onSubmit={send} className="flex-shrink-0 px-4 pb-4 pt-3" style={{ borderTop: '1px solid rgba(255,255,255,0.09)', background: 'rgba(255,255,255,0.03)' }}>
        {showProfTools && (
          <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
            {Object.entries(TYPE_META).map(([key, cfg]) => {
              const active = messageType === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMessageType(key)}
                  className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold transition ${active ? 'border-emerald-400/60 bg-emerald-400/20 text-emerald-100' : 'border-white/10 bg-white/[0.04] text-white/55 hover:text-white/85'}`}
                >
                  {cfg.label}
                </button>
              );
            })}
            <span className="mx-1 h-3 w-px bg-white/15" aria-hidden="true" />
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="rounded-full border border-dashed border-white/15 px-2.5 py-1 text-[10px] font-medium text-white/60 transition hover:border-emerald-300/40 hover:text-emerald-200"
              >
                + {tpl.label}
              </button>
            ))}
          </div>
        )}

        {showProfTools && messageType !== 'MESSAGE' && (
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
            placeholder="Objet / titre de la note ou du TP (facultatif)…"
            className="mb-2 w-full rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs text-white placeholder-white/40 outline-none focus:border-emerald-400/50"
          />
        )}

        <AnimatePresence initial={false}>
          {file && (
            <motion.div
              key="chip"
              initial={{ opacity: 0, height: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: 'auto', marginBottom: 8 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              className="overflow-hidden"
            >
              <div className="inline-flex max-w-full items-center gap-2 rounded-xl border border-white/15 bg-white/[0.07] py-1.5 pl-3 pr-1.5 text-xs text-white">
                <FileText className="h-4 w-4 flex-shrink-0 text-[#77d5a5]" />
                <span className="min-w-0 truncate">{file.name}</span>
                <span className="flex-shrink-0 text-white/45">{sizeLabel(file.size)}</span>
                <button type="button" onClick={() => setFile(null)} aria-label="Retirer le fichier" className="rounded-full p-1 text-white/55 hover:bg-white/10 hover:text-white">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {!online && (
          <p className="m-0 mb-2 text-xs text-white/45">{teamId ? 'Connexion au chat…' : "Vous n'avez pas encore de groupe."}</p>
        )}
        {error && <p role="alert" className="m-0 mb-2 text-xs text-red-300">{error}</p>}

        <div className="flex items-center gap-3">
          <div className="relative min-w-0 flex-1">
            <input
              value={text}
              onChange={(e) => changeText(e.target.value)}
              maxLength={2000}
              placeholder={isDirectChannel ? 'Écrire un message direct…' : isProfChannel ? 'Écrire dans la discussion Prof ↔ Équipe…' : 'Écrire un message…'}
              aria-label="Message"
              className="w-full rounded-full border border-white/20 bg-white/[0.07] py-2.5 pl-4 pr-12 text-sm text-white placeholder-white/40 outline-none transition focus:border-white/50"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Joindre un fichier PDF, Word ou PowerPoint"
              title="Joindre un fichier (PDF, Word, PowerPoint — 20 Mo max)"
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"
            >
              <Paperclip className="h-[18px] w-[18px]" />
            </button>
            <input ref={fileRef} type="file" accept={ACCEPT} onChange={pickFile} className="hidden" tabIndex={-1} />
          </div>
          <button
            type="submit"
            disabled={!canSend}
            className="inline-flex flex-shrink-0 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold text-[#0e0e10] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            style={{ background: '#77d5a5' }}
          >
            Envoi
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
};

export default GroupMessage;
