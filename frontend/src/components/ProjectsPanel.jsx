import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, FolderKanban, Plus, Pencil, Trash2, X, Code2, Search, ListFilter, RotateCcw, UploadCloud, ListChecks, Activity, ListTodo, Check, GraduationCap } from 'lucide-react';
import { ProjectTeamsList } from './ProjectTeamsList';
import { ALL_FILIERES, ALL_GROUPES, ALL_NIVEAUX, hasActiveAcademicFilter, norm, projectAcademicTags, projectMatchesAcademic, uniqueSorted } from '../utils/academicFilter';
import api from '../api/client';
import { confirmAction, showToast } from '../lib/alerts';
import { safeErrorMessage } from '../lib/safeErrorMessage';

const STATUSES = ['DRAFT', 'PUBLISHED', 'ASSIGNED', 'COMPLETED', 'ARCHIVED'];
const STATUS_LABEL = { DRAFT: 'Brouillon', PUBLISHED: 'Publié', ASSIGNED: 'Attribué', COMPLETED: 'Terminé', ARCHIVED: 'Archivé' };
const STATUS_STYLE = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  PUBLISHED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ASSIGNED: 'bg-amber-50 text-amber-800 border-amber-200',
  COMPLETED: 'bg-green-100 text-green-800 border-green-200',
  ARCHIVED: 'bg-slate-100 text-slate-500 border-slate-200',
};

const currentYear = () => {
  const y = new Date().getFullYear();
  return `${y}-${y + 1}`;
};
const EMPTY = {
  title: '', description: '', status: 'DRAFT', minTeamSize: 1, maxTeamSize: 3,
  academicYear: currentYear(), submissionDeadline: '',
  targetNiveau: '', targetFiliere: '', targetGroupe: '',
};
const EMPTY_REQUIREMENT = { skillId: '' };
// Tâches prêtes à cocher ; le professeur peut aussi saisir ses propres tâches (1 ou plusieurs)
const TASK_PRESETS = ['Frontend', 'Backend', 'DevOps', 'Architecture', 'Base de données', 'Tests', 'UI/UX', 'Sécurité'];
const MAX_TASKS = 20;
const sameTask = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

const errorText = (err) => safeErrorMessage(err, 'Impossible de communiquer avec le service professeur. Réessayez dans quelques instants.');

// Projets du professeur connecté (prof-service, base prof_db, via la gateway)
export const ProjectsPanel = ({
  onProjectsChange,
  onTrack,
  compact = false,
  academicFilter = null,
  teamsByProject = {},
  studentsById = {},
  niveauOptions = [],
  filiereOptions = [],
  groupeOptions = [],
  autoOpenCreate = false,
  onAutoOpenHandled,
  onFormOpenChange,
}) => {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null); // null = fermé ; { id?, ...champs }
  const [saving, setSaving] = useState(false);
  const [descriptionPdf, setDescriptionPdf] = useState(null);
  const [skills, setSkills] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [taskDraft, setTaskDraft] = useState('');

  useEffect(() => {
    api.get('/skills').then((res) => setSkills(res.data)).catch(() => setError('Le catalogue des compétences est indisponible.'));
  }, []);

  const load = () =>
    api
      .get('/projects/mine')
      .then((res) => {
        setProjects(res.data);
        onProjectsChange?.(res.data);
      })
      .catch((err) => setError(errorText(err)))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    onFormOpenChange?.(Boolean(form));
    if (form) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [form, onFormOpenChange]);

  useEffect(() => () => onFormOpenChange?.(false), [onFormOpenChange]);

  const openNew = () => {
    setError('');
    setDescriptionPdf(null);
    setTaskDraft('');
    setForm({ ...EMPTY, requirements: [{ ...EMPTY_REQUIREMENT }], milestones: [], tasks: [] });
  };

  useEffect(() => {
    if (autoOpenCreate) {
      openNew();
      onAutoOpenHandled?.();
    }
  }, [autoOpenCreate, onAutoOpenHandled]);
  const openEdit = (p) => {
    setError('');
    setDescriptionPdf(null);
    setTaskDraft('');
    setForm({
      id: p.id,
      title: p.title,
      description: p.description || '',
      status: p.status,
      minTeamSize: p.minTeamSize,
      maxTeamSize: p.maxTeamSize,
      academicYear: p.academicYear || '',
      targetNiveau: p.targetNiveau || '',
      targetFiliere: p.targetFiliere || '',
      targetGroupe: p.targetGroupe || '',
      descriptionPdfName: p.descriptionPdfName || '',
      submissionDeadline: p.submissionDeadline ? p.submissionDeadline.slice(0, 16) : '',
      requirements: (p.requirements || []).map((requirement) => ({ skillId: requirement.skillId || '' })),
      milestones: (p.milestones || []).map((milestone) => ({ ...milestone })),
      tasks: [...(p.tasks || [])],
    });
  };
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  // Tâches du projet : cocher une tâche prête, ou en saisir une autre
  const addTask = (label) => {
    const task = label.trim().replace(/\s+/g, ' ');
    if (!task) return;
    setForm((f) => {
      const current = f.tasks || [];
      if (current.some((t) => sameTask(t, task)) || current.length >= MAX_TASKS) return f;
      return { ...f, tasks: [...current, task] };
    });
  };
  const removeTask = (label) => setForm((f) => ({ ...f, tasks: (f.tasks || []).filter((t) => !sameTask(t, label)) }));
  const toggleTask = (label) => ((form.tasks || []).some((t) => sameTask(t, label)) ? removeTask(label) : addTask(label));
  const submitTaskDraft = () => {
    addTask(taskDraft);
    setTaskDraft('');
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const requirements = (form.requirements || []).filter((requirement) => requirement.skillId).map((requirement) => ({
      skillId: requirement.skillId,
    }));
    if (!requirements.length) {
      setError('Ajoutez au moins une compétence requise au projet.');
      setSaving(false);
      return;
    }
    const body = {
      title: form.title,
      description: form.description,
      status: form.status,
      minTeamSize: Number(form.minTeamSize),
      maxTeamSize: Number(form.maxTeamSize),
      academicYear: form.academicYear,
      targetNiveau: form.targetNiveau || null,
      targetFiliere: form.targetFiliere || null,
      targetGroupe: form.targetGroupe || null,
      submissionDeadline: form.submissionDeadline || null,
      requirements,
      milestones: (form.milestones || []).map((milestone) => ({ id: milestone.id, title: milestone.title })),
      tasks: form.tasks || [],
    };
    try {
      const payload = new FormData();
      payload.append('project', new Blob([JSON.stringify(body)], { type: 'application/json' }));
      if (descriptionPdf) payload.append('pdf', descriptionPdf);
      const uploadConfig = { headers: { 'Content-Type': 'multipart/form-data' } };
      if (form.id) await api.put(`/projects/${form.id}`, payload, uploadConfig);
      else await api.post('/projects', payload, uploadConfig);
      setForm(null);
      showToast(form.id ? 'Projet mis à jour.' : 'Projet créé.');
      await load();
    } catch (err) {
      setError(errorText(err));
      showToast(errorText(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (p, status) => {
    setError('');
    try {
      await api.patch(`/projects/${p.id}/status`, { status });
      showToast('Statut du projet mis à jour.');
      await load();
    } catch (err) {
      setError(errorText(err));
      showToast(errorText(err), 'error');
    }
  };

  const remove = async (p) => {
    const confirmed = await confirmAction({
      title: 'Supprimer ce projet ?',
      text: `La suppression de « ${p.title} » ne peut pas être annulée.`,
      confirmText: 'Supprimer',
      danger: true,
    });
    if (!confirmed) return;
    setError('');
    try {
      await api.delete(`/projects/${p.id}`);
      showToast('Projet supprimé.');
      await load();
    } catch (err) {
      setError(errorText(err));
      showToast(errorText(err), 'error');
    }
  };

  const inputCls = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';
  const allNiveaux = useMemo(() => uniqueSorted([...ALL_NIVEAUX, ...niveauOptions, form?.targetNiveau]), [niveauOptions, form?.targetNiveau]);
  const allFilieres = useMemo(() => uniqueSorted([...ALL_FILIERES, ...filiereOptions, form?.targetFiliere]), [filiereOptions, form?.targetFiliere]);
  const allGroupes = useMemo(() => uniqueSorted([...ALL_GROUPES, ...groupeOptions, form?.targetGroupe]), [groupeOptions, form?.targetGroupe]);
  const categories = [...new Set(skills.map((skill) => skill.category).filter(Boolean))];
  const filteredProjects = useMemo(() => projects.filter((project) => {
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || [project.title, project.description, project.academicYear, project.targetNiveau, project.targetFiliere, project.targetGroupe].some((value) => value?.toLowerCase().includes(term));
    const matchesStatus = statusFilter === 'ALL' || project.status === statusFilter;
    const matchesCategory = categoryFilter === 'ALL' || project.requirements?.some((requirement) => skills.find((skill) => skill.id === requirement.skillId)?.category === categoryFilter);
    const matchesAcademic = !hasActiveAcademicFilter(academicFilter)
      || projectMatchesAcademic(project, teamsByProject[project.id] || [], academicFilter, studentsById);
    return matchesSearch && matchesStatus && matchesCategory && matchesAcademic;
  }), [projects, search, statusFilter, categoryFilter, skills, academicFilter, teamsByProject, studentsById]);

  if (form) {
    return (
      <section className="mx-auto w-full max-w-4xl space-y-4">
        <button
          type="button"
          onClick={() => setForm(null)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50"
        >
          <ArrowLeft className="h-4 w-4" /> Retour aux projets
        </button>

        <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-[#063a26] via-[#0c5d3e] to-[#0f766e] px-6 py-5 text-white">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-200">
                {form.id ? 'Modification du projet' : 'Création de projet'}
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
                {form.id ? (form.title || 'Modifier le projet') : 'Nouveau projet'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setForm(null)}
              aria-label="Fermer"
              className="rounded-xl bg-white/10 p-2 text-white/80 transition hover:bg-white/20 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form id="project-create-form" onSubmit={submit} className="space-y-4 p-5 sm:p-7">
            {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

          <label className="block text-xs font-medium text-slate-600">
            Titre
            <input className={inputCls} value={form.title} onChange={set('title')} maxLength={200} required />
          </label>

          <div className="space-y-2 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><span className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Code2 className="h-4 w-4 text-emerald-700" />Compétences nécessaires</span><span className="mt-1 block text-xs text-slate-500">Sélectionnez les compétences utiles à la réalisation du projet.</span></div>
              <button type="button" onClick={() => setForm((f) => ({ ...f, requirements: [...f.requirements, { ...EMPTY_REQUIREMENT }] }))} className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"><Plus className="h-3.5 w-3.5" /> Ajouter</button>
            </div>
            <div className="space-y-2">
              {(form.requirements || []).map((requirement, index) => (
                <div key={`${index}-${requirement.skillId}`} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                  <label className="block text-[11px] font-medium text-slate-500">Compétence
                    <select className={inputCls} value={requirement.skillId} onChange={(e) => setForm((f) => ({ ...f, requirements: f.requirements.map((item, i) => i === index ? { ...item, skillId: e.target.value } : item) }))} required>
                      <option value="">Choisir…</option>{skills.map((skill) => <option key={skill.id} value={skill.id} disabled={form.requirements.some((item, i) => i !== index && item.skillId === skill.id)}>{skill.name}</option>)}
                    </select>
                  </label>
                  <button type="button" disabled={form.requirements.length === 1} onClick={() => setForm((f) => ({ ...f, requirements: f.requirements.filter((_, i) => i !== index) }))} className="grid h-10 w-10 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30" aria-label="Supprimer cette compétence"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><span className="flex items-center gap-2 text-sm font-semibold text-slate-800"><ListChecks className="h-4 w-4 text-indigo-700" />Étapes du projet</span><span className="mt-1 block text-xs text-slate-500">Définissez les jalons dans l’ordre : UML, interface, backend, tests… L’équipe suivra leur avancement.</span></div><button type="button" onClick={() => setForm((f) => ({ ...f, milestones: [...(f.milestones || []), { id: crypto.randomUUID(), title: '' }] }))} className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"><Plus className="h-3.5 w-3.5" /> Ajouter une étape</button></div>
            {(form.milestones || []).length === 0 && <p className="text-xs text-slate-500">Aucune étape ajoutée.</p>}
            <div className="space-y-2">{(form.milestones || []).map((milestone, index) => <div key={milestone.id} className="flex items-center gap-2"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800">{index + 1}</span><input className={inputCls} value={milestone.title} maxLength={160} placeholder="Ex. Maquettes UML" onChange={(e) => setForm((f) => ({ ...f, milestones: f.milestones.map((item, i) => i === index ? { ...item, title: e.target.value } : item) }))} required /><button type="button" onClick={() => setForm((f) => ({ ...f, milestones: f.milestones.filter((_, i) => i !== index) }))} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Supprimer cette étape"><Trash2 className="h-4 w-4" /></button></div>)}</div>
          </div>
          <div className="space-y-3 rounded-xl border border-amber-100 bg-amber-50/50 p-4">
            <div>
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-800"><ListTodo className="h-4 w-4 text-amber-700" />Tâches du projet</span>
              <span className="mt-1 block text-xs text-slate-500">Cochez les tâches à réaliser (une ou plusieurs) ou ajoutez les vôtres : Frontend, Backend, DevOps, Architecture…</span>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Tâches prêtes à l’emploi">
              {TASK_PRESETS.map((label) => {
                const on = (form.tasks || []).some((t) => sameTask(t, label));
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleTask(label)}
                    aria-pressed={on}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${on ? 'border-amber-500 bg-amber-500 text-white shadow-sm' : 'border-amber-200 bg-white text-amber-900 hover:bg-amber-100'}`}
                  >
                    {on ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <input
                className={inputCls}
                value={taskDraft}
                maxLength={80}
                placeholder="Autre tâche… (ex. Déploiement, Documentation)"
                onChange={(e) => setTaskDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitTaskDraft(); } }}
              />
              <button type="button" onClick={submitTaskDraft} disabled={!taskDraft.trim()} className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-40"><Plus className="h-3.5 w-3.5" /> Ajouter</button>
            </div>
            {(form.tasks || []).length === 0 ? (
              <p className="text-xs text-slate-500">Aucune tâche choisie.</p>
            ) : (
              <ul className="flex flex-wrap gap-2" aria-label="Tâches choisies">
                {(form.tasks || []).map((task) => (
                  <li key={task} className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white py-1 pl-3 pr-1 text-xs font-semibold text-amber-900">
                    {task}
                    <button type="button" onClick={() => removeTask(task)} aria-label={`Retirer la tâche ${task}`} className="grid h-5 w-5 place-items-center rounded-full text-amber-700 hover:bg-red-50 hover:text-red-600"><X className="h-3 w-3" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <label className="block text-xs font-medium text-slate-600">
            Description, contexte et livrables attendus
            <textarea className={inputCls} rows={4} value={form.description} onChange={set('description')} maxLength={10000} placeholder="Présentez le contexte, les objectifs, les livrables et les compétences utiles au projet…" />
          </label>

          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-emerald-300 bg-emerald-50/50 p-3 text-xs font-medium text-slate-700"><UploadCloud className="h-4 w-4 text-emerald-700" /><span className="min-w-0 flex-1">{descriptionPdf ? descriptionPdf.name : 'Joindre la description détaillée du projet (PDF, 20 Mo max.)'}</span><input className="sr-only" type="file" accept="application/pdf,.pdf" onChange={(e) => setDescriptionPdf(e.target.files?.[0] || null)} /></label>
          {form.id && form.descriptionPdfName && <p className="text-xs text-slate-500">PDF actuel : {form.descriptionPdfName}. Sélectionnez un nouveau PDF pour le remplacer.</p>}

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

          <div className="space-y-3 rounded-xl border border-teal-100 bg-teal-50/50 p-4">
            <div>
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-800"><GraduationCap className="h-4 w-4 text-teal-700" />Public cible (optionnel)</span>
              <span className="mt-1 block text-xs text-slate-500">Permet de filtrer instantanément vos projets par année, filière et groupe (ex. 5ème année / DSIO / 5DSIO G2).</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-xs font-medium text-slate-600">
                Année / Niveau
                <select className={inputCls} value={form.targetNiveau} onChange={set('targetNiveau')}>
                  <option value="">Toutes les années</option>
                  {allNiveaux.map((v) => <option key={norm(v)} value={v}>{v}</option>)}
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-600">
                Filière
                <select className={inputCls} value={form.targetFiliere} onChange={set('targetFiliere')}>
                  <option value="">Toutes les filières</option>
                  {allFilieres.map((v) => <option key={norm(v)} value={v}>{v}</option>)}
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-600">
                Groupe
                <select className={inputCls} value={form.targetGroupe} onChange={set('targetGroupe')}>
                  <option value="">Tous les groupes</option>
                  {allGroupes.map((v) => <option key={norm(v)} value={v}>{v}</option>)}
                </select>
              </label>
            </div>
          </div>

          <label className="block text-xs font-medium text-slate-600 sm:max-w-xs">
            Date limite de soumission
            <input className={inputCls} type="datetime-local" value={form.submissionDeadline} onChange={set('submissionDeadline')} />
          </label>

          <div className="flex gap-2 justify-end border-t border-slate-100 pt-4">
            <button type="button" onClick={() => setForm(null)} className="px-5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              Annuler
            </button>
            <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-bold shadow-sm">
              {saving ? 'Enregistrement…' : (form.id ? 'Enregistrer les modifications' : 'Créer le projet')}
            </button>
          </div>
        </form>
        </div>
      </section>
    );
  }

  return (
    <div className={`bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4 ${compact ? '' : 'md:col-span-2'}`}>
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <FolderKanban className="w-5 h-5 text-emerald-600" />
          Mes projets
        </h3>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Nouveau projet
        </button>
      </div>

      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>}

      {loading ? (
        <p className="text-sm text-slate-500">Chargement…</p>
      ) : projects.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun projet pour l'instant. Cliquez sur « Nouveau projet » pour en proposer un.</p>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[minmax(180px,1fr)_180px_180px_auto]">
            <label className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Chercher un projet…" className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500" /></label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filtrer par statut" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"><option value="ALL">Tous les statuts</option>{STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABEL[status]}</option>)}</select>
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Filtrer par compétence" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"><option value="ALL">Toutes les compétences</option>{categories.map((category) => <option key={category} value={category}>{category.replace('_', ' / ')}</option>)}</select>
            <button type="button" onClick={() => { setSearch(''); setStatusFilter('ALL'); setCategoryFilter('ALL'); }} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100" title="Réinitialiser les filtres"><RotateCcw className="h-3.5 w-3.5" /><span className="sm:hidden">Réinitialiser</span></button>
          </div>
          <p className="flex items-center gap-1.5 px-1 text-xs text-slate-500"><ListFilter className="h-3.5 w-3.5" /> {filteredProjects.length} résultat{filteredProjects.length === 1 ? '' : 's'} sur {projects.length}</p>
          {filteredProjects.length ? <ul className="space-y-3">
          {filteredProjects.map((p) => (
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
              {(() => {
                const tags = projectAcademicTags(p, teamsByProject[p.id] || [], studentsById);
                const items = [
                  ...tags.niveaux.map((v) => ({ v, cls: 'bg-sky-50 text-sky-800 border-sky-200' })),
                  ...tags.filieres.map((v) => ({ v, cls: 'bg-teal-50 text-teal-800 border-teal-200' })),
                  ...tags.groupes.map((v) => ({ v, cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' })),
                ];
                return items.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {items.map(({ v, cls }) => (
                      <span key={`${cls}-${v}`} className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${cls}`}>{v}</span>
                    ))}
                  </div>
                ) : null;
              })()}
              {p.descriptionPdfName && <p className="text-xs font-medium text-emerald-800">PDF joint : {p.descriptionPdfName}</p>}
              {p.requirements?.length > 0 && <div className="flex flex-wrap gap-1.5">{p.requirements.map((requirement) => { const skill = skills.find((candidate) => candidate.id === requirement.skillId); return <span key={requirement.skillId} className="rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-800">{skill?.name || 'Compétence'}</span>; })}</div>}
              {p.tasks?.length > 0 && <div className="flex flex-wrap items-center gap-1.5"><span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Tâches</span>{p.tasks.map((task) => <span key={task} className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-900">{task}</span>)}</div>}
              {p.milestones?.length > 0 && <p className="text-xs text-slate-500">{p.milestones.length} étape{p.milestones.length > 1 ? 's' : ''} : {p.milestones.map((milestone) => milestone.title).join(' · ')}</p>}
              {['PUBLISHED', 'ASSIGNED', 'COMPLETED'].includes(p.status) && <ProjectTeamsList project={p} />}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button type="button" onClick={() => onTrack?.(p)} className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100">
                  <Activity className="h-3 w-3" /> Suivre
                </button>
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
          </ul> : <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">Aucun projet ne correspond à ces filtres.</p>}
        </div>
      )}
    </div>
  );
};
