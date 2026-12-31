import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Paperclip, Pencil, SendHorizontal, X } from 'lucide-react';
import api from '../api/client';
import VoiceMode from './VoiceMode';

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
const StudentAiChat = ({ projectId, active = true }) => {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [file, setFile] = useState(null); // { name, data } : reste joint tant qu'on ne l'enlève pas
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // { index, text } : message en cours de modification
  const [voice, setVoice] = useState(false);
  const end = useRef(null);

  // on change d'onglet : le micro et la voix s'arrêtent
  useEffect(() => {
    if (!active) setVoice(false);
  }, [active]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, busy, voice]);

  // base : les messages gardés avant le nouveau (plus courte quand on modifie un ancien message)
  const send = async (value, base = messages) => {
    const text = value.trim();
    if (!text || busy) return;
    const edited = base !== messages;
    const history = [...base, { role: 'user', text }];
    setMessages(history);
    if (!edited) setDraft('');
    setEditing(null);
    setError('');
    setBusy(true);
    try {
      const { data } = await api.post(`/projects/${projectId}/assistant`, { messages: history.slice(-20), attachment: file });
      setMessages([...history, { role: 'model', text: data.reply }]);
    } catch (e) {
      // le message n'est pas parti : on le remet dans la zone de saisie
      setMessages(messages);
      if (edited) setEditing({ index: base.length, text });
      else setDraft(text);
      setError(ERRORS[e.response?.status] || 'L’IA ne répond pas pour le moment. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  // message validé depuis le mode vocal : réponse courte, faite pour être lue à voix haute
  const askSpoken = async (text) => {
    const before = messages;
    const history = [...before, { role: 'user', text }];
    setMessages(history);
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post(`/projects/${projectId}/assistant`, { messages: history.slice(-20), attachment: file, spoken: true });
      setMessages([...history, { role: 'model', text: data.reply }]);
      return data.reply;
    } catch (e) {
      setMessages(before);
      e.userMessage = ERRORS[e.response?.status];
      throw e;
    } finally {
      setBusy(false);
    }
  };

  const transcribe = async (audio) => {
    try {
      const { data } = await api.post(`/projects/${projectId}/assistant/transcribe`, { audio });
      return data.text;
    } catch (e) {
      e.userMessage = ERRORS[e.response?.status];
      throw e;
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

  if (voice) return <VoiceMode ask={askSpoken} transcribe={transcribe} onClose={() => setVoice(false)} />;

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
          <div key={i} className={`group flex items-center gap-1 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {editing?.index === i ? (
              <div className="w-[85%] space-y-2">
                <textarea
                  autoFocus
                  rows={3}
                  maxLength={8000}
                  value={editing.text}
                  onChange={(e) => setEditing({ index: i, text: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setEditing(null);
                    }
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      send(editing.text, messages.slice(0, i));
                    }
                  }}
                  className="w-full resize-none rounded-2xl border border-violet-400 bg-white/5 px-4 py-2 text-sm text-white outline-none"
                />
                <div className="flex justify-end gap-2 text-xs">
                  <button type="button" onClick={() => setEditing(null)} className="rounded-full px-3 py-1.5 text-white/70 hover:bg-white/10">Annuler</button>
                  <button type="button" onClick={() => send(editing.text, messages.slice(0, i))} disabled={busy || !editing.text.trim()} className="rounded-full bg-violet-500 px-3 py-1.5 font-semibold text-white disabled:opacity-40">Envoyer</button>
                </div>
              </div>
            ) : (
              <>
                {m.role === 'user' && (
                  <button type="button" aria-label="Modifier le message" title="Modifier" disabled={busy} onClick={() => setEditing({ index: i, text: m.text })} className="rounded-full p-1.5 text-white/40 opacity-60 hover:bg-white/10 hover:text-white group-hover:opacity-100">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
                <p dir="auto" className={`m-0 max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2 text-sm leading-relaxed ${m.role === 'user' ? 'bg-violet-500 text-white' : 'bg-white/10 text-white/90'}`}>{m.text}</p>
              </>
            )}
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
          <button type="button" aria-label="Message vocal" title="Message vocal" onClick={() => setVoice(true)} disabled={busy} className="rounded-full p-2.5 text-white/70 hover:bg-white/10 disabled:opacity-40">
            <Mic className="h-5 w-5" />
          </button>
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
