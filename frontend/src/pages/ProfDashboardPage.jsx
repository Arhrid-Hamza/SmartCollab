import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, BookOpen, CalendarDays, CheckCircle2, CircleDashed, ClipboardList,
  Clock3, FolderKanban, LayoutDashboard, Plus, Sparkles, Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import { ProjectsPanel } from '../components/ProjectsPanel';
import { ApplicationsPanel } from '../components/ApplicationsPanel';
import { ModuleContentPanel } from '../components/ModuleContentPanel';
import api from '../api/client';

const NAV_ITEMS = [
  { id: 'overview', label: 'Vue d’ensemble', Icon: LayoutDashboard },
  { id: 'projects', label: 'Mes projets', Icon: FolderKanban },
  { id: 'applications', label: 'Candidatures', Icon: ClipboardList },
  { id: 'teaching', label: 'Cours, TPs et projets', Icon: BookOpen },
];

const STATUS = {
  DRAFT: { label: 'Brouillon', tone: 'bg-slate-100 text-slate-600', Icon: CircleDashed },
  PUBLISHED: { label: 'Publié', tone: 'bg-emerald-50 text-emerald-700', Icon: CheckCircle2 },
  ASSIGNED: { label: 'Attribué', tone: 'bg-indigo-50 text-indigo-700', Icon: Users },
  COMPLETED: { label: 'Terminé', tone: 'bg-blue-50 text-blue-700', Icon: CheckCircle2 },
  ARCHIVED: { label: 'Archivé', tone: 'bg-amber-50 text-amber-700', Icon: FolderKanban },
};

const dateLabel = (value, options = { day: 'numeric', month: 'short' }) =>
  value ? new Date(value).toLocaleDateString('fr-FR', options) : 'Sans échéance';

export const ProfDashboardPage = () => {
  const { user } = useAuth();
  const [section, setSection] = useState('overview');
  const [projects, setProjects] = useState([]);
  const [applicationStats, setApplicationStats] = useState({ total: 0, pending: 0 });
  const [projectsVersion, setProjectsVersion] = useState(0);
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Professeur';
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const stats = useMemo(() => ({
    total: projects.length,
    published: projects.filter((project) => project.status === 'PUBLISHED').length,
    drafts: projects.filter((project) => project.status === 'DRAFT').length,
    assigned: projects.filter((project) => project.status === 'ASSIGNED').length,
  }), [projects]);
  const upcoming = useMemo(() => projects
    .filter((project) => project.submissionDeadline && new Date(project.submissionDeadline) >= new Date())
    .sort((a, b) => new Date(a.submissionDeadline) - new Date(b.submissionDeadline))
    .slice(0, 4), [projects]);
  const resetHome = () => setSection('overview');

  useEffect(() => {
    let active = true;
    if (!projects.length) return undefined;
    Promise.all(projects.map((project) => api.get(`/projects/${project.id}/applications`).catch(() => ({ data: [] }))))
      .then((responses) => {
        if (!active) return;
        const all = responses.flatMap((response) => response.data);
        setApplicationStats({ total: all.length, pending: all.filter((application) => application.status === 'PENDING').length });
      });
    return () => { active = false; };
  }, [projects]);

  const metricCards = [
    { label: 'Tous mes projets', value: stats.total, detail: 'Projets enregistrés', Icon: FolderKanban, accent: 'text-emerald-700 bg-emerald-50' },
    { label: 'En ligne', value: stats.published, detail: 'Visibles par les étudiants', Icon: CheckCircle2, accent: 'text-teal-700 bg-teal-50' },
    { label: 'Brouillons', value: stats.drafts, detail: 'À finaliser ou publier', Icon: CircleDashed, accent: 'text-amber-700 bg-amber-50' },
    { label: 'Attribués', value: stats.assigned, detail: 'Projets avec attribution', Icon: Users, accent: 'text-indigo-700 bg-indigo-50' },
    { label: 'Candidatures', value: applicationStats.total, detail: `${applicationStats.pending} à examiner`, Icon: ClipboardList, accent: 'text-blue-700 bg-blue-50' },
  ];

  return (
    <div className="min-h-screen bg-[#eaf4ee] flex flex-col">
      <Navbar hideSearch onHome={resetHome} onBack={section !== 'overview' ? resetHome : undefined}
        notificationCount={applicationStats.pending} onNotifications={() => setSection('applications')} />

      <main className="flex-1 max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 w-full space-y-6">
        <section className="relative overflow-hidden rounded-[26px] bg-[#0c2a1e] text-white shadow-xl shadow-emerald-950/10">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(27,157,103,0.5),_transparent_52%),linear-gradient(110deg,transparent_25%,rgba(255,255,255,0.035)_25.2%,transparent_25.5%)]" />
          <div className="relative flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-50">
                <BookOpen className="h-3.5 w-3.5" /> Espace professeur encadrant
              </span>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Bonjour, {fullName} <span aria-hidden="true">👋</span></h1>
              <p className="max-w-xl text-sm leading-6 text-emerald-50/75">Préparez vos sujets PFE et projets académiques, publiez-les et suivez leur avancement depuis un seul espace.</p>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
              <CalendarDays className="h-5 w-5 text-emerald-200" />
              <div>
                <span className="block text-[11px] text-white/60">Aujourd’hui</span>
                <span className="block text-sm font-semibold capitalize">{today}</span>
              </div>
            </div>
          </div>
          <div className="relative flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 bg-black/10 px-6 py-3 text-xs text-white/70 sm:px-8">
            <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> Sujets et statuts synchronisés</span>
            <span className="inline-flex items-center gap-2"><Sparkles className="h-3.5 w-3.5 text-emerald-300" /> Gestion adaptée à vos encadrements</span>
          </div>
        </section>

        <nav className="flex flex-wrap gap-2 rounded-2xl border border-emerald-900/5 bg-white/75 p-2 shadow-sm" aria-label="Navigation du tableau de bord professeur">
          {NAV_ITEMS.map(({ id, label, Icon }) => (
            <button key={id} type="button" onClick={() => setSection(id)} aria-current={section === id ? 'page' : undefined}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${section === id ? 'bg-[#15885a] text-white shadow-md shadow-emerald-900/15' : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'}`}>
              <Icon className="h-4 w-4" /> {label}
              {id === 'projects' && <span className={`rounded-full px-2 py-0.5 text-[11px] ${section === id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>{stats.total}</span>}
            </button>
          ))}
        </nav>

        {section === 'overview' && (
          <div className="space-y-6">
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5" aria-label="Indicateurs de mes projets et candidatures">
              {metricCards.map(({ label, value, detail, Icon, accent }) => (
                <article key={label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{value}</p></div>
                    <span className={`grid h-11 w-11 place-items-center rounded-xl ${accent}`}><Icon className="h-5 w-5" /></span>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">{detail}</p>
                </article>
              ))}
            </section>

            <section className="grid gap-6 lg:grid-cols-[1.45fr_0.85fr]">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div><h2 className="text-base font-bold text-slate-900">Échéances à venir</h2><p className="mt-1 text-sm text-slate-500">Dates limites de vos sujets publiés ou en préparation.</p></div>
                  <Clock3 className="mt-0.5 h-5 w-5 text-emerald-700" />
                </div>
                {upcoming.length ? (
                  <ul className="mt-5 divide-y divide-slate-100">
                    {upcoming.map((project) => (
                      <li key={project.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{project.title}</p><p className="mt-1 text-xs text-slate-500">{project.academicYear} · équipe de {project.minTeamSize} à {project.maxTeamSize}</p></div>
                        <span className="shrink-0 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800">{dateLabel(project.submissionDeadline)}</span>
                      </li>
                    ))}
                  </ul>
                ) : <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-7 text-center"><CalendarDays className="mx-auto h-6 w-6 text-slate-400" /><p className="mt-2 text-sm font-medium text-slate-600">Pas d’échéance à venir</p><p className="mt-1 text-xs text-slate-500">Ajoutez une date limite à un projet pour la retrouver ici.</p></div>}
              </div>

              <div className="rounded-2xl border border-emerald-900/5 bg-gradient-to-br from-emerald-800 to-[#0c2a1e] p-5 text-white shadow-sm sm:p-6">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/10"><Plus className="h-5 w-5" /></span>
                <h2 className="mt-5 text-lg font-bold">Lancer un nouveau sujet</h2>
                <p className="mt-2 text-sm leading-6 text-white/70">Définissez le format individuel ou en équipe, l’année universitaire et la date limite de candidature.</p>
                <button type="button" onClick={() => setSection('projects')} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-emerald-900 transition hover:bg-emerald-50">
                  Gérer mes projets <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </section>

            <ProjectsPanel key={`overview-${projectsVersion}`} compact onProjectsChange={setProjects} />
          </div>
        )}

        {section === 'projects' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><h2 className="text-xl font-bold text-slate-900">Mes projets</h2><p className="mt-1 text-sm text-slate-600">Créez un brouillon, publiez un sujet ou mettez à jour son statut.</p></div>
              <span className="rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800">{stats.total} projet{stats.total === 1 ? '' : 's'}</span>
            </div>
            <ProjectsPanel key={`projects-${projectsVersion}`} onProjectsChange={setProjects} />
          </section>
        )}

        {section === 'applications' && <ApplicationsPanel projects={projects} onStatsChange={setApplicationStats} onDecision={async () => {
          try { const response = await api.get('/projects/mine'); setProjects(response.data); setProjectsVersion((version) => version + 1); }
          catch { /* applications remain visible; the project cards refresh on the next view */ }
        }} />}
        {section === 'teaching' && <ModuleContentPanel />}
      </main>
    </div>
  );
};
