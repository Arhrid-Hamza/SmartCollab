import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FileText, MessagesSquare, Paperclip, Send, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import MessageMenu from './MessageMenu';
import { connectChat, deleteMessage, downloadAttachment, editMessage, fetchHistory, sendAttachment } from '../services/StudentChatService';
import { colorFor } from '../utils/memberColors';

const MAX_BYTES = 10 * 1024 * 1024; // 10 Mo
const ACCEPT = '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const EXTENSIONS = ['pdf', 'doc', 'docx'];

const sizeLabel = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`);
const timeLabel = (date) => date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

// Vérifie le VRAI contenu du fichier (pas seulement son nom) : PDF (%PDF), Word 2007+ (zip « PK ») ou ancien Word (OLE)
const looksLikeAllowedFile = async (file) => {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (!EXTENSIONS.includes(ext)) return false;
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const startsWith = (...bytes) => bytes.every((b, i) => head[i] === b);
  if (ext === 'pdf') return startsWith(0x25, 0x50, 0x44, 0x46); // %PDF
  if (ext === 'docx') return startsWith(0x50, 0x4b); // PK (zip)
  return startsWith(0xd0, 0xcf, 0x11, 0xe0); // doc : OLE2
};

/**
 * Discussion (menus « Groupe message » et « Prof ») : historique (REST), messages en direct (WebSocket) et barre de saisie.
 * channel : 'group' ou 'prof'. canWrite = false : lecture seule (membres non leaders dans la discussion avec le professeur).
 * accent : couleur de la discussion (bulles, bouton d'envoi, état vide).
 */
const GroupMessage = ({ projectId, teamId, channel = 'group', canWrite = true, accent = '#2fd4a0', emptyHint = 'Écrivez le premier message du groupe.' }) => {
  const tint = (percent) => `color-mix(in srgb, ${accent} ${percent}%, transparent)`;
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState(null); // { id, text } du message en cours de modification
  const [messages, setMessages] = useState([]);
  const [online, setOnline] = useState(false);
  const fileRef = useRef(null);
  const endRef = useRef(null);
  const chatRef = useRef(null);
  const [typers, setTypers] = useState({}); // userId -> nom des membres en train d'écrire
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
    typerTimers.current[event.userId] = setTimeout(() => removeTyper(event.userId), 4000); // si l'onglet se ferme
    setTypers((cur) => ({ ...cur, [event.userId]: `${event.firstName} ${event.lastName}`.trim() || 'Membre' }));
  }, [user?.id, removeTyper]);

  const stopTyping = () => {
    clearTimeout(idleTimer.current);
    if (lastTypingSent.current) chatRef.current?.typing(false);
    lastTypingSent.current = 0;
  };

  // Un signal toutes les 2 s au plus pendant la frappe ; « stop » après 3 s sans rien taper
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

  // Fusion sans doublon (historique + WebSocket + réponse REST), triée par date
  const addMessages = useCallback((incoming) => {
    const visible = (incoming || []).filter((message) => channel !== 'prof' || !message.broadcast);
    setMessages((cur) => {
      const byId = new Map(cur.map((m) => [m.id, m]));
      // un message du professeur supprimé disparaît (il est effacé de la base)
      visible.forEach((m) => (m.deleted && m.senderRole === 'PROFESSOR' ? byId.delete(m.id) : byId.set(m.id, m)));
      return [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    });
  }, [channel]);

  useEffect(() => {
    if (!projectId || !teamId) return undefined;
    let alive = true;
    const loadHistory = () =>
      fetchHistory(projectId, teamId, channel)
        .then((list) => alive && addMessages(list))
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
      },
      onTyping: (event) => alive && handleTyping(event),
      onError: (msg) => alive && setError(msg),
      onStatus: (up) => {
        if (!alive) return;
        setOnline(up);
        if (!up) setTypers({});
        if (up) loadHistory(); // rattrape les messages manqués pendant la coupure
      },
    });
    return () => {
      alive = false;
      clearTimeout(idleTimer.current);
      Object.values(typerTimers.current).forEach(clearTimeout);
      chatRef.current?.disconnect();
      chatRef.current = null;
    };
  }, [projectId, teamId, channel, addMessages, handleTyping, removeTyper]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, Object.keys(typers).length]);

  const download = (attachment) => downloadAttachment(attachment).catch(() => setError("Le fichier n'a pas pu être téléchargé."));

  // Modification / suppression : la réponse (et le WebSocket) remplacent le message de même id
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
  const remove = (m) => change(deleteMessage(projectId, teamId, channel, m.id), "Le message n'a pas pu être supprimé.");
  const saveEdit = async (event) => {
    event.preventDefault();
    const { id, text: value } = editing;
    if (await change(editMessage(projectId, teamId, channel, id, value.trim()), "Le message n'a pas pu être modifié.")) setEditing(null);
  };

  const pickFile = async (event) => {
    const chosen = event.target.files?.[0];
    event.target.value = ''; // permet de re-choisir le même fichier
    if (!chosen) return;
    setError('');
    if (chosen.size > MAX_BYTES) {
      setError('Le fichier dépasse 10 Mo.');
      return;
    }
    if (!(await looksLikeAllowedFile(chosen))) {
      setError('Seuls les fichiers PDF et Word (.pdf, .doc, .docx) sont acceptés.');
      return;
    }
    setFile(chosen);
  };

  const canSend = (text.trim() || file) && !sending && !!teamId;

  const send = async (event) => {
    event?.preventDefault();
    if (!canSend) return;
    setSending(true);
    stopTyping();
    setError('');
    try {
      const saved = file
        ? await sendAttachment(projectId, teamId, file, text.trim(), channel)
        : await chatRef.current?.send(text.trim());
      if (saved) addMessages([saved]);
      setText('');
      setFile(null);
    } catch (err) {
      setError(err?.response?.data?.message || "Le message n'a pas pu être envoyé.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* messages */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5" style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.25) transparent' }}>
        {messages.length === 0 ? (
          // état vide : icône + texte, centrés dans la page
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full" style={{ background: tint(14), border: `1px solid ${tint(30)}` }}>
              <MessagesSquare className="h-7 w-7" style={{ color: accent }} strokeWidth={1.8} />
            </span>
            <p className="m-0 text-sm font-semibold text-white/80">Aucun message pour le moment</p>
            <p className="m-0 max-w-[260px] text-xs leading-relaxed text-white/45">{emptyHint}</p>
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            <AnimatePresence initial={false}>
              {messages.map((m) => {
                const mine = m.senderId === user?.id;
                return (
                  <motion.li
                    key={m.id}
                    initial={{ opacity: 0, y: 12, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.25 }}
                    className={`flex max-w-[85%] items-start gap-1 ${mine ? 'self-end' : 'self-start'}`}
                  >
                    {mine && canWrite && !m.deleted && (
                      <MessageMenu onEdit={() => setEditing({ id: m.id, text: m.content || '' })} onDelete={() => remove(m)} />
                    )}
                  <div
                    className={`min-w-0 rounded-2xl px-4 py-2.5 ${mine ? 'rounded-br-md' : 'rounded-bl-md'}`}
                    style={
                      mine
                        ? { background: tint(16), border: `1px solid ${tint(30)}` }
                        : { background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)' }
                    }
                  >
                    {!mine && !m.deleted && (
                      <p className="m-0 mb-1 text-[11px] font-bold" style={{ color: m.senderRole === 'PROFESSOR' ? accent : colorFor(m.senderId) }}>
                        {`${m.senderFirstName || ''} ${m.senderLastName || ''}`.trim() || 'Membre'}
                        {m.senderRole === 'PROFESSOR' && ' (professeur)'}
                      </p>
                    )}
                    {m.deleted && (
                      <p className="m-0 text-sm italic text-white/55">
                        {mine ? 'Vous avez supprimé un message' : `${`${m.senderFirstName || ''} ${m.senderLastName || ''}`.trim() || 'Un membre'} a supprimé un message`}
                      </p>
                    )}
                    {editing?.id === m.id && !m.deleted ? (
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
                          <button type="submit" disabled={!editing.text.trim() && !m.attachment} className="disabled:opacity-40" style={{ color: accent }}>Enregistrer</button>
                        </span>
                      </form>
                    ) : (
                      m.content && <p className="m-0 whitespace-pre-wrap break-words text-sm text-white">{m.content}</p>
                    )}
                    {m.attachment && (
                      <button
                        type="button"
                        onClick={() => download(m.attachment)}
                        className={`flex max-w-full items-center gap-2 text-xs text-white/80 hover:text-white ${m.content ? 'mt-2' : ''}`}
                      >
                        <FileText className="h-4 w-4 flex-shrink-0" />
                        <span className="min-w-0 truncate underline">{m.attachment.name}</span>
                        <span className="flex-shrink-0 text-white/45">{sizeLabel(m.attachment.size)}</span>
                      </button>
                    )}
                    <p className="m-0 mt-1 text-right text-[10px] text-white/40">{m.edited && !m.deleted && 'modifié · '}{timeLabel(new Date(m.createdAt))}</p>
                  </div>
                  </motion.li>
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

      {/* barre de saisie (absente en lecture seule) */}
      {!canWrite && (
        <div className="flex-shrink-0 px-4 py-3 text-center text-xs text-white/55" style={{ borderTop: '1px solid rgba(255,255,255,0.09)' }}>
          {error && <p role="alert" className="m-0 mb-1 text-red-300">{error}</p>}
          Lecture seule : seul le leader du groupe peut écrire au professeur.
        </div>
      )}
      {canWrite && (
      <form onSubmit={send} className="flex-shrink-0 px-4 pb-4 pt-3" style={{ borderTop: '1px solid rgba(255,255,255,0.09)', background: 'rgba(255,255,255,0.03)' }}>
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
              placeholder="Écrire un message…"
              aria-label="Message"
              className="w-full rounded-full border border-white/20 bg-white/[0.07] py-2.5 pl-4 pr-12 text-sm text-white placeholder-white/40 outline-none transition focus:border-white/50"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Joindre un fichier PDF ou Word"
              title="Joindre un fichier (PDF ou Word)"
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
            style={{ background: channel === 'prof' ? accent : '#77d5a5' }}
          >
            Envoi
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
      )}
    </div>
  );
};

export default GroupMessage;
