import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FileText, MessagesSquare, Paperclip, Send, X } from 'lucide-react';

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
 * Discussion du groupe (menu « Groupe message ») : liste des messages + barre de saisie en bas :
 * champ texte, icône trombone (pièce jointe : PDF ou Word uniquement) et bouton « Envoi ».
 * onSend({ text, file }) : à brancher sur l'API ; s'il n'est pas fourni, le message reste affiché localement (non enregistré).
 */
const GroupMessage = ({ onSend }) => {
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([]);
  const fileRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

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

  const canSend = (text.trim() || file) && !sending;

  const send = async (event) => {
    event?.preventDefault();
    if (!canSend) return;
    const payload = { text: text.trim(), file };
    setSending(true);
    setError('');
    try {
      await onSend?.(payload);
      setMessages((cur) => [
        ...cur,
        { id: Date.now(), text: payload.text, fileName: file?.name, fileSize: file?.size, at: new Date() },
      ]);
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
            <span className="flex h-14 w-14 items-center justify-center rounded-full" style={{ background: 'rgba(47,212,160,0.14)', border: '1px solid rgba(47,212,160,0.3)' }}>
              <MessagesSquare className="h-7 w-7" style={{ color: '#2fd4a0' }} strokeWidth={1.8} />
            </span>
            <p className="m-0 text-sm font-semibold text-white/80">Aucun message pour le moment</p>
            <p className="m-0 max-w-[260px] text-xs leading-relaxed text-white/45">Écrivez le premier message du groupe.</p>
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col items-end gap-3 p-0">
            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <motion.li
                  key={m.id}
                  initial={{ opacity: 0, y: 12, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.25 }}
                  className="max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5"
                  style={{ background: 'rgba(47,212,160,0.16)', border: '1px solid rgba(47,212,160,0.3)' }}
                >
                  {m.text && <p className="m-0 whitespace-pre-wrap break-words text-sm text-white">{m.text}</p>}
                  {m.fileName && (
                    <p className={`m-0 flex items-center gap-2 text-xs text-white/80 ${m.text ? 'mt-2' : ''}`}>
                      <FileText className="h-4 w-4 flex-shrink-0" />
                      <span className="min-w-0 truncate">{m.fileName}</span>
                      <span className="flex-shrink-0 text-white/45">{sizeLabel(m.fileSize)}</span>
                    </p>
                  )}
                  <p className="m-0 mt-1 text-right text-[10px] text-white/40">{timeLabel(m.at)}</p>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        <div ref={endRef} />
      </div>

      {/* barre de saisie */}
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

        {error && <p role="alert" className="m-0 mb-2 text-xs text-red-300">{error}</p>}

        <div className="flex items-center gap-3">
          <div className="relative min-w-0 flex-1">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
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
