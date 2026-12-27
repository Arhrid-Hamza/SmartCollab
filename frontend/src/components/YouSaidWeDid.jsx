import React, { useState } from 'react';
import { Users, Lightbulb, CheckCircle2 } from 'lucide-react';
import api from '../api/client';
import oranger from '../assets/campus/oranger.jpg';
import roudani from '../assets/campus/roudani.jpg';
import cfc from '../assets/campus/cfc.jpg';
import maarif from '../assets/campus/maarif.jpg';
import moulayYoussef from '../assets/campus/moulay-youssef.jpg';

const IMAGES = { ORANGERS: oranger, ROUDANI: roudani, CFC: cfc, MAARIF: maarif, MOULAY_YOUSSEF: moulayYoussef };
const field = 'w-full rounded-xl border border-[#15885a]/20 p-3 outline-none focus:border-[#15885a]';

// Formulaire admin : titre et description repris de l'idée de l'étudiant
export const YsForm = ({ idea, onClose, onDone }) => {
  const [title, setTitle] = useState(idea.title || '');
  const [content, setContent] = useState(idea.content || '');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async (e) => {
    e.preventDefault();
    const data = new FormData();
    data.append('title', title);
    data.append('content', content);
    if (file) data.append('file', file);
    setBusy(true);
    try {
      await api.post(`/chat/pulse/${idea.id}/done`, data, { headers: { 'Content-Type': 'multipart/form-data' } });
      onDone();
    } catch {
      setError('Publication impossible. Vérifiez les champs et l’image (10 Mo max).');
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/40 p-4">
      <form onSubmit={send} role="dialog" aria-label="You Said, We Did" className="max-h-full w-full max-w-lg space-y-3 overflow-y-auto rounded-3xl bg-white p-6 text-[#0c2a1e]">
        <h2 className="text-2xl font-extrabold">You Said, <span className="text-[#15885a]">We Did</span></h2>
        <input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Titre" className={field} />
        <textarea required maxLength={4000} rows={5} value={content} onChange={(e) => setContent(e.target.value)} aria-label="Description" className={field} />
        <label className="block text-sm font-semibold">Image (facultative)
          <input type="file" accept=".png,.jpg,.jpeg,.gif,.webp" onChange={(e) => setFile(e.target.files[0] || null)} className="mt-1 block w-full" />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-5 py-2.5 font-bold text-slate-600">Annuler</button>
          <button disabled={busy} className="rounded-full bg-[#15885a] px-6 py-2.5 font-bold text-white disabled:opacity-50">{busy ? 'Publication…' : 'Publier'}</button>
        </div>
      </form>
    </div>
  );
};

// Page : bannière du campus, statistiques et actions réalisées
export const YsPage = ({ feed, isStudent, renderPost }) => {
  const [mine, setMine] = useState(false);
  const [sort, setSort] = useState('new');
  const stats = feed?.stats || {};
  const shown = (feed?.done || [])
    .filter((p) => !mine || feed.sources?.[p.id] === feed.me)
    .sort((a, b) => (sort === 'top' ? b.likes - a.likes : 0) || new Date(b.createdAt) - new Date(a.createdAt));
  const cards = [[Users, stats.participants, 'Étudiants participants'], [Lightbulb, stats.ideas, 'Idées proposées'], [CheckCircle2, stats.actions, 'Actions réalisées']];
  const tab = (on) => `rounded-full px-5 py-2.5 text-sm font-bold ${on ? 'bg-[#15885a] text-white' : 'bg-white text-[#15885a]'}`;
  return (
    <div className="flex flex-col gap-5 xl:min-h-0 xl:flex-1">
      <header className="relative flex flex-col overflow-hidden rounded-3xl bg-[#0c2a1e] text-white md:h-60 md:flex-row xl:shrink-0">
        <div className="relative z-10 flex items-center gap-5 p-8 md:w-[45%]">
          <Lightbulb className="hidden h-16 w-16 shrink-0 lg:block" strokeWidth={1.3} />
          <div>
            <h1 className="text-4xl font-extrabold">You Said, <span className="text-[#5fe0a8]">We Did</span></h1>
            <p className="mt-2">Vos idées comptent ! Découvrez comment vos suggestions font évoluer notre campus.</p>
          </div>
        </div>
        {IMAGES[feed?.campus] && (
          <div className="relative h-56 md:h-full md:w-[58%] md:-ml-[3%]">
            <img src={IMAGES[feed.campus]} alt="Campus EMSI" className="h-full w-full object-cover object-[center_40%]" />
            <div className="absolute inset-y-0 left-0 hidden w-24 bg-gradient-to-r from-[#0c2a1e] to-transparent md:block" />
          </div>
        )}
      </header>
      <div className="grid gap-4 sm:grid-cols-3 xl:shrink-0">
        {cards.map(([Icon, value, label]) => (
          <div key={label} className="flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm xl:py-3">
            <Icon className="h-10 w-10 text-[#15885a]" />
            <div><p className="text-2xl font-extrabold">{value ?? '…'}</p><p className="text-sm text-slate-500">{label}</p></div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
        <button type="button" onClick={() => setMine(false)} className={tab(!mine)}>Toutes les initiatives</button>
        {isStudent && <button type="button" onClick={() => setMine(true)} className={tab(mine)}>Vos suggestions</button>}
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Trier par" className="ml-auto rounded-xl bg-white p-2.5 text-sm font-semibold">
          <option value="new">Plus récent</option>
          <option value="top">Plus aimées</option>
        </select>
      </div>
      <div className="space-y-5 xl:min-h-[20rem] xl:flex-1 xl:overflow-y-auto xl:pr-3 xl:[scrollbar-color:#15885a_#d3ecdf] xl:[scrollbar-width:thin]">
      {feed && shown.length === 0 && <p className="py-12 text-center text-slate-500">Aucune action publiée pour le moment.</p>}
      {shown.map((p) => (
        <div key={p.id} className="flex flex-col gap-3 md:flex-row md:items-start">
          <div className="min-w-0 flex-1">{renderPost(p)}</div>
          <span className="inline-flex items-center gap-2 self-start rounded-full bg-[#15885a] px-4 py-2 text-sm font-bold text-white md:order-last"><CheckCircle2 className="h-4 w-4" /> Réalisé</span>
        </div>
      ))}
      </div>
    </div>
  );
};
