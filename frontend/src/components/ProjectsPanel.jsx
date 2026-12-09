import React, { useEffect, useState } from 'react';
import { FolderKanban, Plus, Pencil, Trash2, X } from 'lucide-react';
import api from '../api/client';

const STATUSES = ['DRAFT', 'PUBLISHED', 'ASSIGNED', 'COMPLETED', 'ARCHIVED'];
const STATUS_LABEL = { DRAFT: 'Brouillon', PUBLISHED: 'Publié', ASSIGNED: 'Attribué', COMPLETED: 'Terminé', ARCHIVED: 'Archivé' };
const STATUS_STYLE = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  PUBLISHED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ASSIGNED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  COMPLETED: 'bg-blue-50 text-blue-700 border-blue-200',
  ARCHIVED: 'bg-amber-50 text-amber-700 border-amber-200',
};

const currentYear = () => {
  const y = new Date().getFullYear();
  return `${y}-${y + 1}`;
};
const EMPTY = { title: '', description: '', status: 'DRAFT', minTeamSize: 1, maxTeamSize: 3, academicYear: currentYear(), submissionDeadline: '' };

const errorText = (err) => err.response?.data?.message || 'Le service professeur est injoignable.';

// Projets du professeur connecté (prof-service, base prof_db, via la gateway)
export const ProjectsPanel = () => {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null); // null = fermé ; { id?, ...champs }
  const [saving, setSaving] = useState(false);

  const load = () =>
    api
      .get('/projects/mine')
      .then((res) => setProjects(res.data))
      .catch((err) => setError(errorText(err)))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  const openNew = () => {
    setError('');
    setForm({ ...EMPTY });
  };
  const openEdit = (p) => {
    setError('');
    setForm({
      id: p.id,
      title: p.title,
      description: p.description || '',
      status: p.status,
      minTeamSize: p.minTeamSize,
      maxTeamSize: p.maxTeamSize,
      academicYear: p.academicYear || '',
      submissionDeadline: p.submissionDeadline ? p.submissionDeadline.slice(0, 16) : '',
    });
  };
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const body = {
      title: form.title,
      description: form.description,
      status: form.status,
      minTeamSize: Number(form.minTeamSize),
      maxTeamSize: Number(form.maxTeamSize),
      academicYear: form.academicYear,
      submissionDeadline: form.submissionDeadline || null,
    };
    try {
      if (form.id) await api.put(`/projects/${form.id}`, body);
      else await api.post('/projects', body);
      setForm(null);
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (p, status) => {
    setError('');
    try {
      await api.patch(`/projects/${p.id}/status`, { status });
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const remove = async (p) => {
    if (!window.confirm(`Supprimer le projet « ${p.title} » ?`)) return;
    setError('');
    try {
      await api.delete(`/projects/${p.id}`);
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const inputCls = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4 md:col-span-2">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <FolderKanban className="w-5 h-5 text-emerald-600" />
          Mes projets
        </h3>
        {!form && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Nouveau projet
          </button>
        )}
      </div>

      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>}

      {form && (
        <form onSubmit={submit} className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-800">{form.id ? 'Modifier le projet' : 'Nouveau projet'}</span>
            <button type="button" onClick={() => setForm(null)} aria-label="Fermer" className="p-1 rounded-md hover:bg-slate-200">
              <X className="w-4 h-4 text-slate-600" />
            </button>
          </div>

          <label className="block text-xs font-medium text-slate-600">
            Titre
            <input className={inputCls} value={form.title} onChange={set('title')} maxLength={200} required />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Description
            <textarea className={inputCls} rows={4} value={form.description} onChange={set('description')} />
          </label>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="block text-xs font-medium text-slate-600">
              Équipe min.
              <input className={inputCls} type="number" min={1} value={form.minTeamSize} onChange={set('minTeamSize')} required />
            </label>
            <label className="block text-xs font-medium text-slate-600">
              Équipe max.
              <input className={inputCls} type="number" min={form.minTeamSize || 1} value={form.maxTeamSize} onChange={set('maxTeamSize')} required />
            </label>
            <label className="block text-xs font-medium text-slate-600">
              Année universitaire
              <input className={inputCls} value={form.academicYear} onChange={set('academicYear')} maxLength={20} placeholder="2026-2027" required />
            </label>
            <label className="block text-xs font-medium text-slate-600">
              Statut
              <select className={inputCls} value={form.status} onChange={set('status')}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-xs font-medium text-slate-600 sm:max-w-xs">
            Date limite de soumission
            <input className={inputCls} type="datetime-local" value={form.submissionDeadline} onChange={set('submissionDeadline')} />
          </label>

          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setForm(null)} className="px-4 py-1.5 rounded-full border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-white">
              Annuler
            </button>
            <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold">
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Chargement…</p>
      ) : projects.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun projet pour l'instant. Cliquez sur « Nouveau projet » pour en proposer un.</p>
      ) : (
        <ul className="space-y-3">
          {projects.map((p) => (
            <li key={p.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 text-sm block">{p.title}</span>
                  <span className="text-xs text-slate-500">
                    {p.academicYear} · équipe de {p.minTeamSize} à {p.maxTeamSize}
                    {p.submissionDeadline ? ` · avant le ${new Date(p.submissionDeadline).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}
                  </span>
                </div>
                <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${STATUS_STYLE[p.status]}`}>{STATUS_LABEL[p.status]}</span>
              </div>
              {p.description && <p className="text-xs text-slate-600 whitespace-pre-line line-clamp-3">{p.description}</p>}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {p.status === 'DRAFT' && (
                  <button type="button" onClick={() => changeStatus(p, 'PUBLISHED')} className="px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">
                    Publier
                  </button>
                )}
                {p.status === 'PUBLISHED' && (
                  <button type="button" onClick={() => changeStatus(p, 'DRAFT')} className="px-3 py-1 rounded-full border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-white">
                    Repasser en brouillon
                  </button>
                )}
                {p.status !== 'ARCHIVED' && (
                  <button type="button" onClick={() => changeStatus(p, 'ARCHIVED')} className="px-3 py-1 rounded-full border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-white">
                    Archiver
                  </button>
                )}
                <button type="button" onClick={() => openEdit(p)} className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-white">
                  <Pencil className="w-3 h-3" /> Modifier
                </button>
                <button type="button" onClick={() => remove(p)} className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50">
                  <Trash2 className="w-3 h-3" /> Supprimer
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
