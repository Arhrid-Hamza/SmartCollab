import React, { useCallback, useEffect, useState } from 'react';
import api, { assetUrl } from '../api/client';
import { ConfirmDialog } from './ConfirmDialog';
import { ALL_NIVEAUX, ALL_FILIERES, ALL_GROUPES } from '../utils/academicFilter';

const STATUS = { SCHEDULED: 'Programmé', OPEN: 'En cours', CLOSED: 'Terminé' };
const EMPTY = { question: '', options: '', startAt: '', endAt: '', niveau: '', filiere: '', groupe: '', visibility: 'VOTE' };
const field = 'w-full rounded-xl border border-emerald-900/15 bg-white p-2.5 text-sm';
const date = (d) => new Date(d).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

export const PulsePolls = ({ canManage, tick, mode = 'list', onCreated, onCount }) => {
  const [polls, setPolls] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState(null);

  const load = useCallback(async () => {
    try {
      setPolls((await api.get('/chat/pulse/polls')).data);
    } catch {
      setError('Impossible de charger les sondages.');
    }
  }, []);

  // rechargé à chaque signal temps réel, et toutes les 30 s pour les ouvertures / clôtures
  useEffect(() => { load(); }, [load, tick]);
  useEffect(() => {
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => { if (polls) onCount?.(polls.length); }, [polls, onCount]);

  const send = async (url, body, message) => {
    try {
      await api.post(url, body);
      setError('');
      await load();
      return true;
    } catch {
      setError(message);
      return false;
    }
  };

  const create = async () => {
    if (!form.startAt || !form.endAt) return setError('Choisissez les dates de début et de fin.');
    const body = { ...form, options: form.options.split('\n'), startAt: new Date(form.startAt).toISOString(), endAt: new Date(form.endAt).toISOString() };
    if (await send('/chat/pulse/polls', body, 'Vérifiez la question, au moins 2 choix différents et les dates.')) { setForm(EMPTY); onCreated?.(); }
    return null;
  };

  const bind = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }), className: field });
  const choices = form.options ? form.options.split('\n') : ['', ''];
  const setChoices = (list) => setForm({ ...form, options: list.join('\n') });
  const select = (key, label, values) => (
    <select aria-label={label} {...bind(key)}>
      <option value="">{label}</option>
      {values.map((v) => <option key={v}>{v}</option>)}
    </select>
  );

  return (
    <div className="space-y-4 empty:hidden">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {mode === 'create' && (
        <div className="overflow-hidden rounded-3xl bg-white shadow-xl shadow-emerald-900/10">
          <div className="bg-[#0c2a1e] p-6">
            <input aria-label="Question" placeholder="Posez votre question…" maxLength={255} value={form.question}
              onChange={(e) => setForm({ ...form, question: e.target.value })}
              className="w-full border-b-2 border-white/25 bg-transparent pb-2 text-2xl font-bold text-white outline-none placeholder:text-white/50 focus:border-[#7ee8ad]" />
          </div>
          <div className="space-y-3 p-6">
            {choices.map((c, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#15885a]/10 text-sm font-bold text-[#15885a]">{String.fromCharCode(65 + i)}</span>
                <input aria-label={`Choix ${i + 1}`} placeholder={`Choix ${i + 1}`} maxLength={255} value={c} className={field}
                  onChange={(e) => setChoices(choices.map((x, k) => (k === i ? e.target.value : x)))} />
                {choices.length > 2 && <button type="button" aria-label="Retirer ce choix" onClick={() => setChoices(choices.filter((_, k) => k !== i))} className="px-2 text-xl text-slate-400 hover:text-red-600">×</button>}
              </div>
            ))}
            <button type="button" onClick={() => setChoices([...choices, ''])} className="w-full rounded-xl border-2 border-dashed border-[#15885a]/30 py-2.5 text-sm font-semibold text-[#15885a] hover:bg-[#15885a]/5">+ Ajouter un choix</button>
            <div className="grid gap-3 pt-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Début <input type="datetime-local" {...bind('startAt')} /></label>
              <label className="text-sm font-semibold">Fin <input type="datetime-local" {...bind('endAt')} /></label>
            </div>
            <p className="pt-2 text-sm font-semibold">Qui participe ?</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {select('niveau', 'Tous les niveaux', ALL_NIVEAUX)}
              {select('filiere', 'Toutes les filières', ALL_FILIERES)}
              {select('groupe', 'Tous les groupes', ALL_GROUPES)}
            </div>
            <p className="pt-2 text-sm font-semibold">Les étudiants voient les résultats</p>
            <div className="flex flex-wrap gap-2">
              {[['VOTE', 'Après leur vote'], ['END', 'Après la clôture'], ['NEVER', 'Jamais']].map(([value, label]) => (
                <button key={value} type="button" aria-pressed={form.visibility === value} onClick={() => setForm({ ...form, visibility: value })}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${form.visibility === value ? 'bg-[#15885a] text-white' : 'bg-[#eaf4ef]'}`}>{label}</button>
              ))}
            </div>
            <button type="button" onClick={create} className="mt-3 w-full rounded-2xl bg-[#15885a] py-3.5 font-bold text-white hover:bg-[#106e49]">Lancer le sondage</button>
          </div>
        </div>
      )}
      {toDelete !== null && <ConfirmDialog title="Supprimer le sondage ?" text="Tous les votes seront aussi supprimés." onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          try { await api.delete(`/chat/pulse/polls/${toDelete}`, { timeout: 15000 }); await load(); } catch { setError('Suppression impossible.'); }
        }} />}
      {mode === 'list' && polls?.map((p) => (
        <article key={p.id} className="space-y-2 rounded-2xl bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            {p.avatarUrl
              ? <img src={assetUrl(p.avatarUrl)} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
              : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#15885a] font-bold uppercase text-white">{p.author?.[0] || 'A'}</span>}
            <p className="font-semibold">{p.author || 'Administration du campus'}</p>
          </div>
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-bold">{p.question}</h3>
            {canManage && <button type="button" onClick={() => setToDelete(p.id)} className="text-sm font-semibold text-red-600">Supprimer</button>}
          </div>
          <p className="text-xs text-slate-500">{STATUS[p.status]}, du {date(p.startAt)} au {date(p.endAt)}. {p.target}</p>
          {p.options.map((option, i) => {
            const percent = p.counts && p.total ? Math.round((p.counts[i] * 100) / p.total) : 0;
            const canVote = !canManage && p.status === 'OPEN' && p.myChoice === null;
            return (
              <button key={option} type="button" disabled={!canVote} onClick={() => send(`/chat/pulse/polls/${p.id}/vote`, { choice: i }, 'Vote refusé : déjà voté ou sondage fermé.')}
                className={`relative flex w-full justify-between gap-3 overflow-hidden rounded-xl border p-3 text-left text-sm ${p.myChoice === i ? 'border-[#15885a] font-semibold' : 'border-emerald-900/15'} ${canVote ? 'hover:border-[#15885a]' : ''}`}>
                <span className="absolute inset-y-0 left-0 bg-[#15885a]/15" style={{ width: `${percent}%` }} />
                <span className="relative">{option}</span>
                {p.counts && <span className="relative shrink-0">{p.counts[i]} ({percent} %)</span>}
              </button>
            );
          })}
          <p className="text-xs text-slate-500">{p.total !== null ? `${p.total} vote(s)` : p.myChoice !== null ? 'Vote enregistré.' : ''}</p>
        </article>
      ))}
    </div>
  );
};
