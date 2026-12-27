import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Client } from '@stomp/stompjs';
import { ArrowLeft, ArrowRight, Heart, MessageCircle, Megaphone, PenLine, Newspaper, BarChart3, Send, Paperclip, Trash2, FileText, Pencil, Loader2, Lightbulb, CheckCircle2 } from 'lucide-react';
import api, { API_ORIGIN, assetUrl } from '../api/client';
import { EmsiBar } from './EmsiBar';
import { ConfirmDialog } from './ConfirmDialog';
import { PulsePolls } from './PulsePolls';
import { YsForm, YsPage } from './YouSaidWeDid';
import { PulseInsights } from './PulseInsights';
import appLogo from '../assets/emsicollab-logo.png';

const date = (d) => new Date(d).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

// Grande carte de choix, qui entre en s'inclinant
const Choice = ({ icon: Icon, title, text, onClick, index = 0 }) => (
  <motion.button type="button" onClick={onClick}
    initial={{ opacity: 0, y: 60, rotate: index ? 5 : -5 }} animate={{ opacity: 1, y: 0, rotate: 0 }}
    transition={{ delay: index * 0.12, type: 'spring', stiffness: 220, damping: 20 }} whileHover={{ y: -8 }}
    className="flex min-h-[260px] flex-col items-start rounded-[28px] bg-gradient-to-b from-[#7ee8ad] to-[#e3fbf1] p-8 text-left shadow-xl shadow-emerald-900/15">
    <span className="rounded-full bg-white p-4 text-[#15885a] shadow-md"><Icon className="h-7 w-7" /></span>
    <span className="mt-6 text-2xl font-extrabold">{title}</span>
    <span className="mt-2 text-sm text-[#0c2a1e]/75">{text}</span>
    <ArrowRight className="mt-auto h-5 w-5 self-end" />
  </motion.button>
);

const Composer = ({ placeholder, label, max, onSend, withFile }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const send = async () => {
    setBusy(true);
    if (await onSend(text, file)) setText('');
    setBusy(false);
  };
  return (
    <div className="overflow-hidden rounded-3xl border border-[#15885a]/15 bg-white shadow-lg shadow-emerald-900/10 transition-shadow focus-within:shadow-2xl">
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={max} rows={max > 1000 ? 7 : 2} placeholder={placeholder} aria-label={placeholder}
        className={`w-full resize-none p-5 outline-none ${max > 1000 ? 'text-lg' : 'text-sm'}`} />
      <div className="h-1 bg-[#eaf4ef]"><div className="h-full bg-[#15885a] transition-all" style={{ width: `${(text.length / max) * 100}%` }} /></div>
      <div className="flex items-center justify-between px-5 py-3">
        <span className="text-xs text-slate-500">{text.length} / {max}</span>
        {withFile && (
          <label className="mx-3 flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm font-semibold text-[#15885a]">
            <Paperclip className="h-4 w-4 shrink-0" /> <span className="truncate">{file ? file.name : 'Image, PDF ou Word (10 Mo max)'}</span>
            <input type="file" accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.doc,.docx" className="sr-only" onChange={(e) => setFile(e.target.files[0] || null)} />
          </label>
        )}
        <button type="button" onClick={send} disabled={busy || (!text.trim() && !file)}
          className="rounded-full bg-[#15885a] px-6 py-2.5 text-sm font-bold text-white disabled:opacity-40">{label}</button>
      </div>
    </div>
  );
};

// Photo de profil ronde, ou initiale
const Face = ({ person, name }) => person?.avatarUrl
  ? <img src={assetUrl(person.avatarUrl)} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
  : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#15885a] font-bold uppercase text-white">{name?.[0] || '?'}</span>;

const Attachment = ({ id, name }) => {
  const image = /\.(png|jpe?g|gif|webp)$/i.test(name);
  const [url, setUrl] = useState('');
  useEffect(() => {
    let made = '';
    api.get(`/chat/pulse/${id}/file`, { responseType: 'blob' }).then((r) => { made = URL.createObjectURL(r.data); setUrl(made); }).catch(() => {});
    return () => { if (made) URL.revokeObjectURL(made); };
  }, [id]);
  if (!url) return null;
  return image
    ? <img src={url} alt={name} className="mb-3 max-h-[480px] w-full rounded-xl bg-[#eaf4ef] object-contain" />
    : <a href={url} download={name} className="mb-3 flex items-center gap-3 rounded-xl bg-[#eaf4ef] p-4 text-sm font-semibold"><FileText className="h-5 w-5 shrink-0 text-[#15885a]" /><span className="truncate">{name}</span></a>;
};

const STATUS = {
  NEW: ['New', '#16a34a'], UNDER_REVIEW: ['Under Review', '#d97706'], ACCEPTED: ['Accepted', '#2563eb'],
  IN_PROGRESS: ['In Progress', '#7c3aed'], IMPLEMENTED: ['Implemented', '#0d9488'], DECLINED: ['Declined', '#dc2626'],
};

const CATEGORIES = { PRODUCTIVITY: 'Productivity', ENGINEERING: 'Engineering', UX: 'UX', CULTURE: 'Culture', PROCESS: 'Process' };
const CATEGORY_COLORS = { PRODUCTIVITY: '#e5604d', ENGINEERING: '#7c5ce0', UX: '#1f6fe5', CULTURE: '#e5a32b', PROCESS: '#5cb878' };
const Dot = ({ category }) => <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CATEGORY_COLORS[category] }} />;
const control = 'rounded-xl border border-[#15885a]/20 bg-white px-3 py-2.5 text-sm font-semibold outline-none focus:border-[#15885a]';

// Ampoule de l'en-tête de l'Idea Box
const IdeaBulb = () => (
  <svg viewBox="0 0 96 96" className="h-20 w-20 shrink-0 sm:h-28 sm:w-28" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="48" cy="46" r="34" fill="#d3ecdf" />
    <path d="M48 3v7M17 15l5 5M79 15l-5 5M4 46h7M85 46h7" stroke="#f2b01e" strokeWidth="4" />
    <path d="M48 19c-13 0-23 10-23 23 0 8 4 13 8 18 3 3 4 6 4 10h22c0-4 1-7 4-10 4-5 8-10 8-18 0-13-10-23-23-23z" fill="#ffd45a" stroke="#0c2a1e" strokeWidth="3.5" />
    <path d="M35 41c1-6 6-11 12-11" stroke="#fff" strokeWidth="4" />
    <path d="M41 69V53l7 6 7-6v16" stroke="#0c2a1e" strokeWidth="3" />
    <path d="M38 77h20M39 84h18M44 91h8" stroke="#15885a" strokeWidth="4.5" />
  </svg>
);

// Squelettes affichés pendant le chargement
const Bone = ({ className }) => <div className={`animate-pulse rounded-full bg-[#d3ecdf] ${className}`} />;
const Person = ({ children }) => (
  <div className="flex items-center gap-3">
    <Bone className="h-10 w-10 shrink-0" />
    <div className="flex-1 space-y-2"><Bone className="h-3 w-32" /><Bone className="h-2.5 w-20" /></div>
    {children}
  </div>
);
const CardSkeletons = () => (
  <div role="status" aria-label="Chargement des idées" className="space-y-5">
    {[0, 1, 2].map((i) => (
      <div key={i} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
        <Person />
        <Bone className="h-5 w-28" /><Bone className="h-4 w-1/2" /><Bone className="h-3 w-3/4" />
      </div>
    ))}
  </div>
);

const panel = 'rounded-2xl bg-white p-5 shadow-sm';

// Colonne de droite : classement, catégories et « mes idées » (étudiants)
const IdeasAside = ({ ideas, people, me, isStudent, mine, onToggleMine, loading }) => {
  const [all, setAll] = useState(false);
  // somme des J'aime de toutes les idées de chaque auteur
  const totals = {};
  (ideas || []).forEach((p) => {
    const t = totals[p.authorId] || (totals[p.authorId] = { id: p.authorId, name: p.author, likes: 0 });
    t.likes += p.likes;
  });
  const ranking = Object.values(totals).sort((a, b) => b.likes - a.likes || a.name.localeCompare(b.name));
  return (
    <aside className="space-y-4 xl:min-h-0 xl:overflow-y-auto xl:[scrollbar-width:none]">
      <section className={panel}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-bold">Top contributeurs</h2>
          {ranking.length > 5 && <button type="button" onClick={() => setAll(!all)} className="text-sm font-semibold text-[#15885a]">{all ? 'Réduire' : 'Voir tout'}</button>}
        </div>
        {loading && <div role="status" aria-label="Chargement des contributeurs" className="space-y-5 py-1">{[0, 1, 2].map((i) => <Person key={i}><Bone className="h-3 w-6" /></Person>)}</div>}
        {ideas && ranking.length === 0 && <p className="text-sm text-slate-500">Aucun contributeur pour le moment.</p>}
        <ol className="max-h-96 divide-y divide-[#eaf4ef] overflow-y-auto">
          {(all ? ranking : ranking.slice(0, 5)).map((t, i) => (
            <li key={t.id} className="flex items-center gap-3 py-2.5 text-sm">
              <span className="w-4 font-semibold text-slate-500">{i + 1}</span>
              <Face person={people?.[t.id]} name={t.name} />
              <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
              <span className="inline-flex items-center gap-1 font-bold text-rose-600" aria-label={`${t.likes} J’aime`}>{t.likes} <Heart className="h-3.5 w-3.5" fill="currentColor" /></span>
            </li>
          ))}
        </ol>
      </section>
      <section className={panel}>
        <h2 className="mb-3 font-bold">Catégories</h2>
        <ul className="space-y-2.5">
          {Object.entries(CATEGORIES).map(([key, name]) => <li key={key} className="flex items-center gap-3 text-sm text-slate-600"><Dot category={key} />{name}</li>)}
        </ul>
      </section>
      {isStudent && (
        <section className={panel}>
          <Send className="h-10 w-10 text-[#15885a]" strokeWidth={1.5} />
          <h2 className="mt-4 text-lg font-extrabold leading-snug">Chaque idée peut lancer quelque chose de grand.</h2>
          <p className="mt-2 text-sm text-slate-500">Votre voix construit notre avenir. Continuez à partager !</p>
          <button type="button" onClick={onToggleMine} aria-pressed={mine} className={`mt-4 w-full rounded-xl border border-[#15885a]/40 py-2.5 text-sm font-bold ${mine ? 'bg-[#15885a] text-white' : 'text-[#15885a] hover:bg-[#eaf4ef]'}`}>
            {mine ? 'Voir toutes les idées' : 'Voir mes idées'}
          </button>
        </section>
      )}
    </aside>
  );
};

// Recherche, filtres et tri des idées (admin et étudiants)
const IdeasBoard = ({ ideas, renderIdea, mine, me, loading }) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('top');
  const shown = (ideas || [])
    .filter((p) => (p.title || '').toLowerCase().includes(search.trim().toLowerCase())
      && (!mine || p.authorId === me)
      && (!category || p.category === category) && (!status || p.status === status))
    .sort((a, b) => (sort === 'top' ? b.likes - a.likes : 0) || new Date(b.createdAt) - new Date(a.createdAt));
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher par titre" aria-label="Rechercher par titre" className={`${control} min-w-[200px] flex-1`} />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Catégorie" className={control}>
          <option value="">Toutes les catégories</option>
          {Object.entries(CATEGORIES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Statut" className={control}>
          <option value="">Tous les statuts</option>
          {Object.entries(STATUS).map(([key, [name]]) => <option key={key} value={key}>{name}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Trier" className={control}>
          <option value="top">Top (plus aimées)</option>
          <option value="new">Nouvelles</option>
        </select>
      </div>
      {ideas && shown.length === 0 && <p className="py-16 text-center text-slate-500">{mine && !ideas.some((p) => p.authorId === me) ? 'Vous n’avez pas encore proposé d’idée.' : ideas.length ? 'Aucune idée ne correspond.' : 'Il n’y a rien pour le moment.'}</p>}
      <div className="space-y-5 xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:pb-2 xl:pr-3 xl:[scrollbar-color:#15885a_#d3ecdf] xl:[scrollbar-width:thin]">{loading ? <CardSkeletons /> : shown.map(renderIdea)}</div>
    </>
  );
};

const IdeaForm = ({ onSend }) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    await onSend(title, content, file, category);
    setBusy(false);
  };
  return (
    <form onSubmit={submit} className="space-y-3 rounded-3xl bg-white p-6 shadow-xl shadow-emerald-900/10">
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required placeholder="Titre de votre idée" aria-label="Titre" className="w-full border-b-2 border-[#15885a]/30 pb-2 text-2xl font-bold outline-none focus:border-[#15885a]" />
      <select value={category} onChange={(e) => setCategory(e.target.value)} required aria-label="Catégorie" className={`${control} w-full`}>
        <option value="" disabled>Choisissez une catégorie</option>
        {Object.entries(CATEGORIES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
      <textarea value={content} onChange={(e) => setContent(e.target.value)} maxLength={4000} required rows={5} placeholder="Décrivez votre idée" aria-label="Description" className="w-full rounded-xl bg-[#eaf4ef] p-4 outline-none" />
      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#15885a]">
        <Paperclip className="h-4 w-4" /> {file ? file.name : 'Ajouter une image (10 Mo max)'}
        <input type="file" accept=".png,.jpg,.jpeg,.gif,.webp" className="sr-only" onChange={(e) => setFile(e.target.files[0] || null)} />
      </label>
      <button type="submit" disabled={busy || !category || !title.trim() || !content.trim()} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#15885a] py-3.5 font-bold text-white disabled:opacity-50">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Proposer mon idée
      </button>
    </form>
  );
};

// Zone de modification (2 fois maximum)
const Editor = ({ initialTitle, initial, max, used, onSave, onClose }) => {
  const [text, setText] = useState(initial);
  const [title, setTitle] = useState(initialTitle);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const [ok] = await Promise.all([onSave(text, title), new Promise((r) => setTimeout(r, 600))]);
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <div className="my-2 space-y-2">
      {initialTitle !== undefined && <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} aria-label="Titre" className="w-full rounded-xl border border-[#15885a]/40 p-3 text-sm font-bold outline-none" />}
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={max} rows={3} aria-label="Modifier le texte" className="w-full rounded-xl border border-[#15885a]/40 bg-white p-3 text-sm outline-none" />
      <div className="flex items-center justify-end gap-2 text-sm font-semibold">
        <span className="mr-auto text-xs font-normal text-slate-500">{2 - used} modification(s) restante(s)</span>
        <button type="button" disabled={busy} onClick={onClose} className="rounded-full bg-[#eaf4ef] px-4 py-2">Annuler</button>
        <button type="button" disabled={busy || !text.trim()} onClick={save} className="inline-flex items-center gap-2 rounded-full bg-[#15885a] px-4 py-2 text-white disabled:opacity-50">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Enregistrer
        </button>
      </div>
    </div>
  );
};

const PostCard = ({ p, me, post, people, canManage, onDelete, onRefresh, ys }) => {
  const [editing, setEditing] = useState(null); // 'post' ou la date du commentaire
  const [removing, setRemoving] = useState(null); // date du commentaire à supprimer
  const [failed, setFailed] = useState(false);
  const removeComment = async () => {
    try {
      await api.delete(`/chat/pulse/${p.id}/comments`, { params: { createdAt: removing }, timeout: 15000 });
      setFailed(false);
      onRefresh();
    } catch {
      setFailed(true);
    }
  };
  const [view, setView] = useState('post'); // post | comments | likes
  const idea = Boolean(p.status);
  const owner = idea ? p.authorId === me : canManage;
  const [label, color] = STATUS[p.status] || [];
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    const [ok] = await Promise.all([post(`/chat/pulse/${p.id}/comments`, text), new Promise((r) => setTimeout(r, 600))]);
    if (ok) setText('');
    setBusy(false);
  };
  const back = (
    <button type="button" onClick={() => setView('post')} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-[#15885a]">
      <ArrowLeft className="h-4 w-4" /> Retour à la publication
    </button>
  );
  return (
    <motion.article key={view} initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ duration: 0.35 }} className="rounded-2xl bg-white p-5 shadow-sm"
      style={idea ? { borderLeft: `6px solid ${color}` } : undefined}>
      {view === 'likes' && (
        <>
          {back}
          {p.likers.length === 0 && <p className="text-sm text-slate-500">Personne pour le moment.</p>}
          <ul className="max-h-80 space-y-3 overflow-y-auto">
            {p.likers.map((id) => (
              <li key={id} className="flex items-center gap-3 text-sm font-semibold"><Face person={people[id]} name={people[id]?.name} />{people[id]?.name || 'Utilisateur'}</li>
            ))}
          </ul>
        </>
      )}
      {view === 'comments' && (
        <>
          {back}
          <div className="max-h-80 space-y-3 overflow-y-auto">
            {p.comments.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Aucun commentaire. Écrivez le premier.</p>}
            {p.comments.map((c, i) => (
              <div key={i} className="flex items-start gap-2">
                <Face person={people[c.authorId]} name={c.author} />
                <div className="min-w-0 flex-1 rounded-2xl bg-[#eaf4ef] px-4 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold">{c.author}</p>
                    {c.authorId === me && (
                      <div className="-mr-2 -mt-1 flex shrink-0">
                        {c.edits < 2 && editing !== c.createdAt && <button type="button" aria-label="Modifier le commentaire" title="Modifier" onClick={() => setEditing(c.createdAt)} className="p-1.5 text-slate-400 hover:text-[#15885a]"><Pencil className="h-4 w-4" /></button>}
                        <button type="button" aria-label="Supprimer le commentaire" title="Supprimer" onClick={() => setRemoving(c.createdAt)} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    )}
                  </div>
                  {editing === c.createdAt
                    ? <Editor initial={c.content} max={1000} used={c.edits} onClose={() => setEditing(null)} onSave={(t) => post(`/chat/pulse/${p.id}/comments`, t, { createdAt: c.createdAt }, 'put')} />
                    : <p className="whitespace-pre-wrap break-words text-sm">{c.content}</p>}
                  <p className="mt-1 text-right text-xs text-slate-500">{date(c.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
          {failed && <p role="alert" className="mt-2 text-sm text-red-700">Suppression impossible. Réessayez.</p>}
          {removing && <ConfirmDialog title="Supprimer le commentaire ?" text="Il sera effacé définitivement." onConfirm={removeComment} onCancel={() => setRemoving(null)} />}
          <form onSubmit={send} className="mt-4 flex items-center gap-2 rounded-full border border-[#15885a]/25 p-1.5 pl-4 focus-within:border-[#15885a]">
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Écrire un commentaire" aria-label="Écrire un commentaire" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
            <button type="submit" aria-label="Envoyer" disabled={busy || !text.trim()} className="rounded-full bg-[#15885a] p-2.5 text-white disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</button>
          </form>
        </>
      )}
      {view === 'post' && (
        <>
          <div className="flex items-center gap-3">
            <Face person={people[p.authorId]} name={p.author} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{p.author}</p>
              <p className="text-xs text-slate-500">{date(p.createdAt)}</p>
            </div>
            {owner && p.edits < 2 && <button type="button" aria-label="Modifier la publication" onClick={() => setEditing('post')} className="p-2 text-slate-400 hover:text-[#15885a]"><Pencil className="h-5 w-5" /></button>}
            {owner && <button type="button" aria-label="Supprimer la publication" onClick={() => onDelete(p.id)} className="p-2 text-slate-400 hover:text-red-600"><Trash2 className="h-5 w-5" /></button>}
          </div>
          {idea && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: color }}>{label}</span>
              {p.category && <span className="inline-flex items-center gap-1.5 rounded-full border border-[#15885a]/30 px-3 py-1 text-xs font-bold text-[#15885a]"><Dot category={p.category} />{CATEGORIES[p.category]}</span>}
              {owner && <span className="rounded-full bg-[#eaf4ef] px-3 py-1 text-xs font-bold">✓ Mon idée</span>}
              {canManage && (
                <select aria-label="Changer l’état" value={p.status} onChange={(e) => post(`/chat/pulse/${p.id}/status`, e.target.value, {}, 'put')} className="ml-auto rounded-lg border p-1.5 text-sm font-semibold" style={{ borderColor: color }}>
                  {Object.entries(STATUS).map(([key, [name]]) => <option key={key} value={key}>{name}</option>)}
                </select>
              )}
            </div>
          )}
          {p.title && editing !== 'post' && <h3 className="mt-3 text-xl font-extrabold">{p.title}</h3>}
          {editing === 'post'
            ? <Editor initialTitle={p.title ?? undefined} initial={p.content} max={4000} used={p.edits} onClose={() => setEditing(null)} onSave={(t, title) => post(`/chat/pulse/${p.id}`, t, { title }, 'put')} />
            : <p className="my-3 whitespace-pre-wrap break-words">{p.content}</p>}
          {p.fileName && <Attachment id={p.id} name={p.fileName} />}
          <div className="flex gap-5 text-sm font-semibold">
            <span className={`inline-flex items-center gap-1.5 ${p.liked ? 'text-rose-600' : ''}`}>
              <button type="button" aria-label="J’aime" aria-pressed={p.liked} onClick={() => post(`/chat/pulse/${p.id}/like`)}>
                <Heart className="h-4 w-4" fill={p.liked ? 'currentColor' : 'none'} />
              </button>
              <button type="button" onClick={() => (canManage ? setView('likes') : post(`/chat/pulse/${p.id}/like`))}>{p.likes} J’aime</button>
            </span>
            <button type="button" onClick={() => setView('comments')} className="inline-flex items-center gap-1.5"><MessageCircle className="h-4 w-4" /> {p.comments.length} Commentaires</button>
          </div>
        </>
      )}
    </motion.article>
  );
};

export const CampusPulse = ({ canPublish, onClose, initialView = 'menu' }) => {
  const [feed, setFeed] = useState(null);
  const [error, setError] = useState('');
  const [focus, setFocus] = useState(null); // carte ouverte depuis Pulse Insights
  const [view, setView] = useState(initialView); // menu > feed > kind > write | poll, ou feed > list
  useEffect(() => { setFocus((f) => (f?.view === view ? f : null)); }, [view]);
  const [tick, setTick] = useState(0);
  const [pollCount, setPollCount] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [mine, setMine] = useState(false); // filtre « mes idées »
  const [ysIdea, setYsIdea] = useState(null); // idée en cours de publication "We Did"

  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([api.get('/chat/pulse'), api.get('/chat/pulse', { params: { kind: 'IDEA' } })]);
      const d = await api.get('/chat/pulse', { params: { kind: 'DONE' } });
      // publications et idées restent séparées, quelle que soit la réponse du serveur
      setFeed({ ...a.data, posts: a.data.posts.filter((p) => !p.status), ideas: b.data.posts.filter((p) => p.status && !d.data.published.includes(p.id)), done: d.data.posts, allIdeas: b.data.posts.filter((p) => p.status), sources: d.data.sources, stats: d.data.stats, published: d.data.published, people: { ...a.data.people, ...b.data.people, ...d.data.people } });
      setError('');
    } catch {
      setError('Impossible de charger les publications.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Temps réel : le serveur signale un changement sur le campus, on recharge le fil
  const campus = feed?.campus;
  useEffect(() => {
    if (!campus) return undefined;
    const client = new Client({
      brokerURL: `${API_ORIGIN.replace(/^http/, 'ws')}/ws/chat`,
      connectHeaders: { Authorization: `Bearer ${localStorage.getItem('emsicollab_token')}` },
      reconnectDelay: 4000,
      onConnect: () => {
        client.subscribe(`/topic/pulse/${campus}`, () => { load(); setTick((n) => n + 1); });
        load();
      },
    });
    client.activate();
    return () => { client.deactivate(); };
  }, [campus, load]);

  const post = async (url, content, extra = {}, method = 'post') => {
    try {
      await api[method](url, { content, ...extra }, { timeout: 15000 });
      await load();
      return true;
    } catch {
      setError('L’envoi a échoué. Réessayez.');
      return false;
    }
  };

  // l'étudiant n'a pas de choix à faire dans le feed : il arrive directement sur les publications
  const focusId = focus?.view === view ? focus.id : null;
  const open = (to, id) => { setFocus({ view: to, id }); setView(to); };
  const only = (list) => (focusId ? list?.filter((p) => p.id === focusId) : list);
  const showAll = focusId && <button type="button" onClick={() => setFocus(null)} className="self-start rounded-full bg-white px-4 py-2 text-sm font-bold text-[#15885a] shadow-sm">Voir tout</button>;
  const screen = view === 'feed' && !canPublish ? 'list' : view;
  const inIdeas = screen === 'ideas' || screen === 'newIdea';
  const sendIdea = async (title, content, file, category) => {
    const data = new FormData();
    data.append('title', title);
    data.append('category', category);
    data.append('content', content);
    if (file) data.append('file', file);
    try {
      await api.post('/chat/pulse/ideas', data, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 30000 });
      await load();
      setView('ideas');
    } catch {
      setError('Envoi refusé : vérifiez la connexion et l’image (10 Mo max).');
    }
  };

  const back = () => {
    if (focusId) { setFocus(null); return setView('insights'); }
    if (screen === 'insights') return onClose();
    if (screen === 'done') return setView('menu');
    if (screen === 'newIdea') return setView('ideas');
    if (screen === 'ideas') return setView('menu');
    if (screen === 'write' || screen === 'poll') setView('kind');
    else if (canPublish && (screen === 'kind' || screen === 'list')) setView('feed');
    else if (screen === 'menu') onClose();
    else setView('menu');
  };
  const publish = async (text, file) => {
    const data = new FormData();
    data.append('content', text);
    if (file) data.append('file', file);
    try {
      await api.post('/chat/pulse', data, { headers: { 'Content-Type': 'multipart/form-data' } });
    } catch {
      setError('Publication refusée : vérifiez le fichier (image, PDF, Word, 10 Mo max).');
      return false;
    }
    await load();
    setView('list');
    return true;
  };

  const remove = async () => {
    const id = toDelete;
    try {
      await api.delete(`/chat/pulse/${id}`, { timeout: 15000 });
      await load();
    } catch {
      setError('Suppression impossible.');
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-[#eaf4ef] text-[#0c2a1e]">
      <EmsiBar showSocials={false} onLogoClick={onClose}>
        <button type="button" onClick={back} className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/25">
          <ArrowLeft className="h-4 w-4" /> Retour
        </button>
      </EmsiBar>
      {toDelete !== null && <ConfirmDialog title="Supprimer la publication ?" text="Ses J’aime et ses commentaires seront aussi supprimés." onConfirm={remove} onCancel={() => setToDelete(null)} />}
      <div className="flex min-h-0 flex-1">
        {screen !== 'insights' && (
        <aside className="flex w-40 shrink-0 flex-col bg-[#0c2a1e] p-3 text-white sm:w-64 sm:p-5">
          <h2 className="mb-5 text-2xl font-extrabold">Menu</h2>
          <button type="button" onClick={() => setView('feed')} aria-current={screen !== 'menu' && screen !== 'done' && screen !== 'insights' && !inIdeas ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold transition-colors ${screen !== 'menu' && screen !== 'done' && screen !== 'insights' && !inIdeas ? 'bg-[#15885a]' : 'bg-white/10 hover:bg-white/20'}`}>
            <Megaphone className="h-5 w-5" /> Campus Feed
          </button>
          <button type="button" onClick={() => setView('ideas')} aria-current={inIdeas ? 'page' : undefined}
            className={`mt-3 flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold transition-colors ${inIdeas ? 'bg-[#15885a]' : 'bg-white/10 hover:bg-white/20'}`}>
            <Lightbulb className="h-5 w-5" /> Idea Box
          </button>
          <button type="button" onClick={() => setView('done')} aria-current={screen === 'done' ? 'page' : undefined}
            className={`mt-3 flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold ${screen === 'done' ? 'bg-[#15885a]' : 'bg-white/10 hover:bg-white/15'}`}>
            <CheckCircle2 className="h-5 w-5" /> You Said, We Did
          </button>
          <img src={appLogo} alt="SmartCollab" className="mx-auto mt-auto w-28 brightness-0 invert" />
        </aside>
        )}
        <main className={`relative min-w-0 flex-1 overflow-y-auto p-6 sm:p-10 ${screen === 'ideas' ? 'xl:overflow-hidden' : ''}`}>
          {screen === 'list' && canPublish && (
            <div className="mb-4 flex justify-end xl:absolute xl:right-8 xl:top-8">
              <button type="button" onClick={() => setView('kind')} className="inline-flex items-center gap-2 rounded-full bg-[#15885a] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/20 hover:bg-[#106e49]">
                <PenLine className="h-4 w-4" /> Nouvelle publication
              </button>
            </div>
          )}
          <div className={`mx-auto min-h-full space-y-5 ${screen === 'ideas' ? 'max-w-6xl xl:flex xl:h-full xl:min-h-0 xl:flex-col' : screen === 'insights' ? 'max-w-5xl' : screen === 'done' ? 'max-w-5xl xl:flex xl:h-full xl:min-h-0 xl:flex-col' : 'max-w-3xl'}`}>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {screen === 'menu' && (
          <p className="grid min-h-[60vh] place-items-center text-center text-4xl font-extrabold text-[#cfe3d9] sm:text-5xl"
            style={{ textShadow: '-1px -1px 1px rgba(12,42,30,0.35), 2px 2px 1px #fff' }}>Choisissez dans le menu</p>
        )}
        {screen === 'feed' && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Choice icon={PenLine} title="Publier" text="Écrire une nouvelle annonce pour les étudiants de votre campus." onClick={() => setView('kind')} />
            <Choice index={1} icon={Newspaper} title="Publications et réactions" text="Voir vos publications, les J’aime et les commentaires des étudiants." onClick={() => setView('list')} />
          </div>
        )}
        {screen === 'ideas' && (
          <div className="grid items-start gap-6 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_19rem] xl:grid-rows-[minmax(0,1fr)] xl:items-stretch">
            <div className="min-w-0 space-y-5 xl:flex xl:min-h-0 xl:flex-col">
              <header className="flex flex-wrap items-center gap-4">
                <IdeaBulb />
                <div className="min-w-[240px] flex-1">
                  <h1 className="text-4xl font-extrabold tracking-tight">Des idées à concrétiser</h1>
                  <p className="mt-3 max-w-lg text-slate-600">Partagez vos idées, votez pour vos préférées et aidez-nous à construire l’avenir ensemble.</p>
                </div>
                {!canPublish && <button type="button" onClick={() => setView('newIdea')} className="shrink-0 rounded-full bg-[#15885a] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-900/20 hover:bg-[#106e49]">+ Nouvelle idée</button>}
              </header>
              {showAll}
              <IdeasBoard loading={!feed && !error} ideas={only(feed?.ideas)} me={feed?.me} mine={!canPublish && mine} renderIdea={(p) => (
                <motion.div key={p.id} layout>
                  {p.status === 'IMPLEMENTED' && canPublish && (
                    <button type="button" onClick={() => setYsIdea(p)} className="mb-1 inline-flex items-center gap-2 rounded-full bg-[#0c2a1e] px-4 py-2 text-sm font-bold text-white">
                      <Lightbulb className="h-4 w-4 text-[#ffd45a]" /> You Said, We Did
                    </button>
                  )}
                  <PostCard me={feed.me} p={p} post={post} people={feed.people} canManage={canPublish} onDelete={setToDelete} onRefresh={load} />
                </motion.div>
              )} />
            </div>
            <IdeasAside loading={!feed && !error} ideas={feed?.ideas} people={feed?.people} me={feed?.me} isStudent={!canPublish} mine={mine} onToggleMine={() => setMine(!mine)} />
          </div>
        )}
        {screen === 'done' && (
          <YsPage feed={feed} isStudent={!canPublish} renderPost={(p) => <PostCard me={feed.me} p={p} post={post} people={feed.people} canManage={canPublish} onDelete={setToDelete} onRefresh={load} />} />
        )}
        {ysIdea && <YsForm idea={ysIdea} onClose={() => setYsIdea(null)} onDone={() => { setYsIdea(null); load(); setView('done'); }} />}
        {screen === 'insights' && canPublish && (
          <PulseInsights feed={feed} renderFace={(person, name) => <Face person={person} name={name} />} onOpenIdea={(id) => open('ideas', id)} onOpenPost={(id) => open('list', id)} />
        )}
        {screen === 'newIdea' && <IdeaForm onSend={sendIdea} />}
        {screen === 'kind' && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Choice icon={PenLine} title="Publication écrite" text="Rédiger une annonce pour votre campus." onClick={() => setView('write')} />
            <Choice index={1} icon={BarChart3} title="Sondage" text="Poser une question et faire voter les étudiants." onClick={() => setView('poll')} />
          </div>
        )}
        {screen === 'write' && <Composer placeholder="Quoi de neuf sur le campus ?" label="Publier" max={4000} onSend={publish} withFile />}
        {screen === 'poll' && <PulsePolls canManage mode="create" tick={tick} onCreated={() => setView('list')} />}
        {screen === 'list' && (
          <div className="mx-auto max-w-2xl space-y-4">
            <header className="flex flex-col items-center pb-4 text-center">
              <div className="flex items-center gap-4">
                <svg viewBox="0 0 48 48" className="h-16 w-16 shrink-0 -rotate-12" fill="#15885a" aria-hidden="true">
                  <path d="M33 6 14 16H7a3 3 0 0 0-3 3v7a3 3 0 0 0 3 3h7l19 10z" />
                  <path d="M10 31h7l3 10a2 2 0 0 1-2 3h-3a2 2 0 0 1-2-1.5z" />
                  <rect x="32" y="3" width="5" height="39" rx="2.5" />
                  <path d="m40 15 5-3M41 23h5M40 31l5 3" stroke="#15885a" strokeWidth="3" strokeLinecap="round" />
                </svg>
                <h1 className="text-4xl font-extrabold tracking-tight">Publications</h1>
              </div>
              <p className="mt-3 max-w-md text-sm text-slate-600">Restez informé des dernières actualités, annonces et discussions de la communauté SmartCollab.</p>
            </header>
            {showAll}
            {!focusId && <PulsePolls canManage={canPublish} tick={tick} onCount={setPollCount} />}
            {feed?.posts.length === 0 && pollCount === 0 && <p className="py-16 text-center text-slate-500">Il n’y a rien pour le moment.</p>}
        {only(feed?.posts)?.map((p) => <PostCard key={p.id} me={feed.me} p={p} post={post} people={feed.people} canManage={canPublish} onDelete={setToDelete} onRefresh={load} />)}
          </div>
        )}
          </div>
        </main>
      </div>
    </div>,
    document.body,
  );
};
