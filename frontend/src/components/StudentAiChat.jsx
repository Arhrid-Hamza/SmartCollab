import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Paperclip, SendHorizontal, X } from 'lucide-react';
import api from '../api/client';

const MAX_PDF = 5 * 1024 * 1024;
const ERRORS = {
  403: 'Vous devez être membre d’un groupe de ce projet.',
  429: 'Quota Gemini atteint : réessayez dans un moment.',
  503: 'La clé API Gemini n’est pas configurée sur le serveur.',
  400: 'Message ou PDF refusé (PDF de 5 Mo maximum).',
};

const readBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const SUGGESTIONS = ['Explique-moi le sujet', 'Propose une architecture', 'Comment répartir les tâches ?'];

// Discussion avec l'IA à propos du projet (le sujet et son PDF sont joints automatiquement côté serveur)
const StudentAiChat = ({ projectId }) => {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [file, setFile] = useState(null); // { name, data } : reste joint tant qu'on ne l'enlève pas
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, busy]);

  const send = async (value) => {
    const text = value.trim();
    if (!text || busy) return;
    const history = [...messages, { role: 'user', text }];
    setMessages(history);
    setDraft('');
    setError('');
    setBusy(true);
    try {
      const { data } = await api.post(`/projects/${projectId}/assistant`, { messages: history.slice(-20), attachment: file });
      setMessages([...history, { role: 'model', text: data.reply }]);
    } catch (e) {
      // le message n'est pas parti : on le remet dans la zone de saisie
      setMessages(messages);
      setDraft(text);
      setError(ERRORS[e.response?.status] || 'L’IA ne répond pas pour le moment. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const pick = async (event) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith('.pdf') || picked.size > MAX_PDF) {
      setError('Choisissez un PDF de 5 Mo maximum.');
      return;
    }
    setError('');
    setFile({ name: picked.name, data: await readBase64(picked) });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5" style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.25) transparent' }}>
        {!messages.length && (
          <div className="space-y-3">
            <p className="m-0 text-sm leading-relaxed text-white/60">Discutez de votre projet avec l’IA : elle a déjà le sujet. Vous pouvez aussi joindre votre PDF (rapport, conception…).</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} disabled={busy} className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10">{s}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <p className={`m-0 max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2 text-sm leading-relaxed ${m.role === 'user' ? 'bg-violet-500 text-white' : 'bg-white/10 text-white/90'}`}>{m.text}</p>
          </div>
        ))}
        {busy && <p className="m-0 flex items-center gap-2 text-sm text-white/60"><Loader2 className="h-4 w-4 animate-spin" /> L’IA réfléchit…</p>}
        <div ref={end} />
      </div>
      {error && <p role="alert" className="m-0 px-5 pb-2 text-xs text-red-300">{error}</p>}
      <div className="border-t border-white/10 p-3">
        {file && (
          <span className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">
            {file.name}
            <button type="button" aria-label="Retirer le PDF" onClick={() => setFile(null)}><X className="h-3 w-3" /></button>
          </span>
        )}
        <div className="flex items-end gap-2">
          <label className="cursor-pointer rounded-full p-2.5 text-white/70 hover:bg-white/10" title="Joindre un PDF">
            <Paperclip className="h-5 w-5" />
            <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={pick} />
          </label>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send(draft);
              }
            }}
            rows={2}
            maxLength={8000}
            placeholder="Écrivez à l’IA…"
            className="min-w-0 flex-1 resize-none rounded-2xl border border-white/15 bg-white/5 px-4 py-2 text-sm text-white outline-none placeholder:text-white/40 focus:border-violet-400"
          />
          <button type="button" aria-label="Envoyer" onClick={() => send(draft)} disabled={busy || !draft.trim()} className="rounded-full bg-violet-500 p-2.5 text-white disabled:opacity-40">
            <SendHorizontal className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default StudentAiChat;
