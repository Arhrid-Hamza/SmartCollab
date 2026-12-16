import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowRight, BookOpen, CalendarDays, CheckCircle2, CircleDashed,
  ClipboardList, Clock3, FolderKanban, LayoutDashboard, Users, Search, ChevronRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import { ProjectsPanel } from '../components/ProjectsPanel';
import { ApplicationsPanel } from '../components/ApplicationsPanel';
import { ProjectTrackingPanel } from '../components/ProjectTrackingPanel';
import { ModuleContentPanel } from '../components/ModuleContentPanel';
import api from '../api/client';

const NAV_ITEMS = [
  { id: 'overview', label: 'Vue d’ensemble', Icon: LayoutDashboard },
  { id: 'projects', label: 'Mes projets', Icon: FolderKanban },
  { id: 'applications', label: 'Candidatures', Icon: ClipboardList },
  { id: 'students', label: 'Étudiants du campus', Icon: Users },
  { id: 'teaching', label: 'Cours et ressources', Icon: BookOpen },
];

const STATUS = {
  DRAFT: { label: 'Brouillon', tone: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  PUBLISHED: { label: 'Publié', tone: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  ASSIGNED: { label: 'Attribué', tone: 'bg-amber-50 text-amber-800', dot: 'bg-amber-500' },
  COMPLETED: { label: 'Terminé', tone: 'bg-green-100 text-green-800', dot: 'bg-green-600' },
  ARCHIVED: { label: 'Archivé', tone: 'bg-slate-100 text-slate-500', dot: 'bg-slate-400' },
};

const dateLabel = (value, options = { day: 'numeric', month: 'short' }) =>
  value ? new Date(value).toLocaleDateString('fr-FR', options) : 'Sans échéance';
const exactDateLabel = (value) => value ? new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value)) : 'Aucune visite enregistrée';

export const ProfDashboardPage = () => {
  const { user } = useAuth();
  const [section, setSection] = useState('overview');
  const [projects, setProjects] = useState([]);
  const [campusStudents, setCampusStudents] = useState([]);
  const [projectApplications, setProjectApplications] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [applicationStats, setApplicationStats] = useState({ total: 0, pending: 0 });
  const [projectsVersion, setProjectsVersion] = useState(0);
  const [trackingProject, setTrackingProject] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Professeur';
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const stats = useMemo(() => ({
    total: projects.length,
    published: projects.filter((project) => project.status === 'PUBLISHED').length,
    assigned: projects.filter((project) => project.status === 'ASSIGNED').length,
    completed: projects.filter((project) => project.status === 'COMPLETED').length,
  }), [projects]);
  const upcoming = useMemo(() => projects
    .filter((project) => project.submissionDeadline && new Date(project.submissionDeadline) >= new Date())
    .sort((a, b) => new Date(a.submissionDeadline) - new Date(b.submissionDeadline))
    .slice(0, 3), [projects]);
  const recentProjects = useMemo(() => [...projects]
    .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0))
    .slice(0, 5), [projects]);
  const campusStudentRows = useMemo(() => campusStudents
    .map((student) => {
      const studentProjects = projectApplications
        .filter(({ application }) => (application.memberIds || [application.applicantId]).includes(student.id))
        .map(({ application, project }) => ({ application, project }))
        .sort((a, b) => new Date(b.application.updatedAt || b.application.submittedAt || 0) - new Date(a.application.updatedAt || a.application.submittedAt || 0));
      const lastVisit = studentProjects.map(({ application }) => application.memberLastVisitedAt?.[student.id]).filter(Boolean).sort((a, b) => new Date(b) - new Date(a))[0] || null;
      return { ...student, projects: studentProjects, lastVisit };
    })
    .filter((student) => `${student.firstName} ${student.lastName} ${student.email} ${student.groupe || ''} ${student.matricule || ''}`.toLowerCase().includes(studentSearch.trim().toLowerCase())),
  [campusStudents, projectApplications, studentSearch]);

  const resetHome = () => { setSection('overview'); setTrackingProject(null); };
  const openTracking = (project) => { setTrackingProject(project); setSection('projects'); };

  useEffect(() => {
    let active = true;
    api.get('/projects/mine')
      .then(({ data }) => { if (active) { setProjects(data); setLoadError(false); } })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [projectsVersion]);

  useEffect(() => {
    let active = true;
    if (!projects.length) {
      setApplicationStats({ total: 0, pending: 0 });
      return undefined;
    }
    Promise.all(projects.map((project) => api.get(`/projects/${project.id}/applications`).catch(() => ({ data: [] }))))
      .then((responses) => {
        if (!active) return;
        const all = responses.flatMap((response, index) => response.data.map((application) => ({ application, project: projects[index] })));
        setProjectApplications(all);
        setApplicationStats({ total: all.length, pending: all.filter(({ application }) => application.status === 'PENDING').length });
      });
    return () => { active = false; };
  }, [projects]);

  useEffect(() => {
    let active = true;
    api.get('/users/students/campus')
      .then(({ data }) => { if (active) setCampusStudents(data); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, []);

  const metrics = [
    { label: 'Tous les projets', value: stats.total, note: 'Créés par vous', Icon: FolderKanban, tone: 'text-slate-700 bg-slate-100' },
    { label: 'Publiés', value: stats.published, note: 'Visibles par les étudiants', Icon: CheckCircle2, tone: 'text-emerald-700 bg-emerald-50' },
    { label: 'Attribués', value: stats.assigned, note: 'Équipes en cours', Icon: Activity, tone: 'text-amber-700 bg-amber-50' },
    { label: 'À examiner', value: applicationStats.pending, note: 'Candidatures reçues', Icon: ClipboardList, tone: 'text-slate-700 bg-slate-100' },
    { label: 'Étudiants CFC', value: campusStudents.length, note: 'Inscrits sur votre campus', Icon: Users, tone: 'text-emerald-700 bg-emerald-50' },
  ];

  const selectSection = (id) => { setSection(id); setTrackingProject(null); };

  return (
    <div className="min-h-screen bg-[#f4f7f5] text-slate-900">
      <Navbar hideSearch onHome={resetHome} onBack={section !== 'overview' ? resetHome : undefined}
        notificationCount={applicationStats.pending} onNotifications={() => selectSection('applications')} />

      <main className="mx-auto w-full max-w-[1520px] px-4 py-5 sm:px-6 sm:py-7 lg:px-10">
        <header className="mb-5 flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
          <div><p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-700">TABLEAU DE PILOTAGE · CFC</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[32px]">Bonjour {fullName}</h1><p className="mt-1 text-sm text-slate-500">Suivez les équipes, les projets et les ressources pédagogiques.</p></div>
          <div className="flex items-center gap-2 text-xs font-medium capitalize text-slate-500"><CalendarDays className="h-4 w-4 text-emerald-700" />{today}</div>
        </header>

        <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200" aria-label="Navigation du tableau de bord professeur">
          {NAV_ITEMS.map(({ id, label, Icon }) => (
            <button key={id} type="button" onClick={() => selectSection(id)} aria-current={section === id ? 'page' : undefined}
              className={`relative flex shrink-0 items-center gap-2 px-3 py-3 text-sm font-semibold transition sm:px-4 ${section === id ? 'text-emerald-800' : 'text-slate-500 hover:text-slate-800'} after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:transition sm:after:inset-x-4 ${section === id ? 'after:bg-emerald-700' : 'after:bg-transparent hover:after:bg-slate-300'}`}>
              <Icon className="h-4 w-4" />{label}
              {id === 'projects' && <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{stats.total}</span>}
              {id === 'applications' && applicationStats.pending > 0 && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">{applicationStats.pending}</span>}
            </button>
          ))}
        </nav>

        <div className="min-w-0">
            {section === 'overview' && (
              <div className="space-y-5">
                <section className="mb-5 grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-y-0 xl:grid-cols-5" aria-label="Indicateurs du professeur">
                  {metrics.map(({ label, value, note, Icon, tone }) => (
                    <article key={label} className="min-w-0 p-4 sm:px-5 sm:py-4">
                      <div className="flex items-center gap-2"><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${tone}`}><Icon className="h-3.5 w-3.5" /></span><p className="truncate text-xs font-semibold text-slate-500">{label}</p></div>
                      <div className="mt-2 flex items-baseline justify-between gap-2"><p className="text-2xl font-semibold tracking-tight text-slate-950">{value}</p><p className="hidden truncate text-[10px] text-slate-400 2xl:block">{note}</p></div>
                    </article>
                  ))}
                </section>

                {loadError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">Impossible de charger vos projets pour le moment. Réessayez dans quelques instants.</p>}

                <section className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(290px,0.8fr)]">
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4 sm:px-5">
                      <div><h2 className="font-bold text-slate-900">Projets récemment modifiés</h2><p className="mt-1 text-xs text-slate-500">Accédez directement au suivi ou à la modification.</p></div>
                      <button type="button" onClick={() => selectSection('projects')} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">Tous les projets <ArrowRight className="h-3.5 w-3.5" /></button>
                    </div>
                    {recentProjects.length ? <ul className="divide-y divide-slate-100">
                      {recentProjects.map((project) => {
                        const status = STATUS[project.status] || STATUS.DRAFT;
                        const approved = projectApplications.filter(({ application, project: candidate }) => candidate.id === project.id && application.status === 'APPROVED');
                        const done = approved.reduce((sum, { application }) => sum + (project.milestones || []).filter((milestone) => application.milestoneProgress?.[milestone.id] === 'COMPLETED').length, 0);
                        const possible = approved.length * (project.milestones || []).length;
                        const progress = possible ? Math.round(done / possible * 100) : 0;
                        return <li key={project.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 transition hover:bg-slate-50/80 sm:px-5">
                          <button type="button" onClick={() => openTracking(project)} className="min-w-0 flex-1 text-left">
                            <span className="block truncate text-sm font-semibold text-slate-800 hover:text-emerald-800">{project.title}</span>
                            <span className="mt-1 block text-xs text-slate-500">{project.academicYear || 'Année non définie'} · {approved.length} équipe{approved.length === 1 ? '' : 's'} · {project.milestones?.length || 0} étapes</span>
                          </button>
                          <div className="flex min-w-32 items-center gap-2"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${project.status === 'ASSIGNED' ? 'bg-amber-500' : project.status === 'COMPLETED' ? 'bg-green-600' : 'bg-emerald-600'}`} style={{ width: `${progress}%` }} /></div><span className="w-9 text-right text-[10px] font-semibold text-slate-500">{progress}%</span></div>
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${status.tone}`}><i className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />{status.label}</span>
                        </li>;
                      })}
                    </ul> : <div className="px-6 py-12 text-center"><FolderKanban className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 text-sm font-semibold text-slate-700">Aucun projet pour le moment</p><p className="mt-1 text-xs text-slate-500">Les projets créés apparaîtront ici.</p><button type="button" onClick={() => selectSection('projects')} className="mt-4 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800">Ouvrir mes projets</button></div>}
                  </div>

                  <div className="divide-y divide-slate-200">
                    <article className="pb-5">
                      <div className="flex items-start justify-between"><div><h2 className="text-sm font-bold text-slate-900">Dernière activité</h2><p className="mt-1 text-xs text-slate-500">Visites des équipes de vos projets.</p></div><button type="button" onClick={() => selectSection('students')} className="text-xs font-semibold text-emerald-800 hover:underline">Étudiants</button></div>
                      {campusStudentRows.filter((student) => student.lastVisit).sort((a,b) => new Date(b.lastVisit)-new Date(a.lastVisit)).slice(0,4).length ? <ul className="mt-3 space-y-3">{campusStudentRows.filter((student) => student.lastVisit).sort((a,b) => new Date(b.lastVisit)-new Date(a.lastVisit)).slice(0,4).map((student) => <li key={student.id} className="flex gap-3"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-500 ring-4 ring-emerald-50" /><div className="min-w-0"><p className="truncate text-xs font-semibold text-slate-800">{student.firstName} {student.lastName}</p><p className="truncate text-[11px] text-slate-500">{student.projects.find(({ application }) => application.memberLastVisitedAt?.[student.id])?.project.title || 'Projet du campus'}</p><p className="mt-0.5 text-[10px] text-slate-400">{exactDateLabel(student.lastVisit)}</p></div></li>)}</ul> : <p className="mt-4 text-xs text-slate-400">Aucune visite récente enregistrée.</p>}
                    </article>
                    <article className="py-5">
                      <div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-bold text-slate-900">À traiter</h2><p className="mt-1 text-xs text-slate-500">Candidatures en attente</p></div><span className="text-2xl font-semibold text-amber-700">{applicationStats.pending}</span></div>
                      <button type="button" onClick={() => selectSection('applications')} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline">Ouvrir les candidatures <ArrowRight className="h-3.5 w-3.5" /></button>
                    </article>
                    <article className="pt-5">
                      <div className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-emerald-700" /><h2 className="text-sm font-bold text-slate-900">Prochaine échéance</h2></div>
                      {upcoming[0] ? <><p className="mt-3 text-sm font-semibold text-slate-800">{upcoming[0].title}</p><p className="mt-1 text-xs text-slate-500">{dateLabel(upcoming[0].submissionDeadline, { day: 'numeric', month: 'long', year: 'numeric' })}</p></> : <p className="mt-3 text-xs text-slate-400">Aucune échéance à venir.</p>}
                    </article>
                  </div>
                </section>
              </div>
            )}

            {section === 'projects' && (
              <section className="space-y-4">
                {trackingProject ? <ProjectTrackingPanel project={trackingProject} onBack={() => setTrackingProject(null)} onProjectUpdated={async () => {
                  const { data } = await api.get('/projects/mine');
                  setProjects(data);
                  setTrackingProject(data.find((item) => item.id === trackingProject.id) || null);
                }} /> : <>
                  <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-bold text-slate-900">Mes projets</h2><p className="mt-1 text-sm text-slate-500">Créez, modifiez et suivez les sujets de votre campus.</p></div><span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600">{stats.total} projet{stats.total === 1 ? '' : 's'}</span></div>
                  <ProjectsPanel key={`projects-${projectsVersion}`} onProjectsChange={setProjects} onTrack={openTracking} />
                </>}
              </section>
            )}

            {section === 'applications' && <ApplicationsPanel projects={projects} onStatsChange={setApplicationStats} onDecision={async () => {
              try { const response = await api.get('/projects/mine'); setProjects(response.data); setProjectsVersion((version) => version + 1); }
              catch { /* the next project refresh will report a safe, generic error */ }
            }} />}
            {section === 'students' && (
              <section className="space-y-4">
                <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.15em] text-emerald-700">Campus CFC</p><h2 className="mt-1 text-xl font-bold text-slate-950">Étudiants et projets</h2><p className="mt-1 text-sm text-slate-500">Les comptes visibles ici appartiennent à votre campus.</p></div><span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">{campusStudentRows.length} étudiant{campusStudentRows.length === 1 ? '' : 's'}</span></header>
                <label className="flex max-w-xl items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm"><Search className="h-4 w-4 text-slate-400" /><input value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} placeholder="Rechercher un étudiant, groupe ou matricule…" className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400" /></label>
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="hidden grid-cols-[minmax(220px,1.1fr)_minmax(150px,0.7fr)_minmax(220px,1fr)_minmax(190px,0.85fr)] gap-4 border-b border-slate-100 bg-slate-50 px-5 py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 md:grid"><span>Étudiant</span><span>Groupe</span><span>Projet(s)</span><span>Dernière visite</span></div>
                  {campusStudentRows.length ? <ul className="divide-y divide-slate-100">{campusStudentRows.map((student) => <li key={student.id} className="grid gap-3 px-4 py-4 sm:px-5 md:grid-cols-[minmax(220px,1.1fr)_minmax(150px,0.7fr)_minmax(220px,1fr)_minmax(190px,0.85fr)] md:items-center md:gap-4">
                    <div className="flex min-w-0 items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-800">{`${student.firstName?.[0] || ''}${student.lastName?.[0] || ''}`}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900">{student.firstName} {student.lastName}</p><p className="truncate text-xs text-slate-500">{student.email}</p><p className="mt-0.5 text-[10px] text-slate-400">{student.matricule || 'Sans matricule'}</p></div></div>
                    <div><span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400 md:hidden">Groupe</span><p className="text-sm font-medium text-slate-700">{student.groupe || 'Non affecté'}</p><p className="mt-0.5 text-xs text-slate-500">{student.niveau || 'Niveau non précisé'}</p></div>
                    <div><span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400 md:hidden">Projet(s)</span>{student.projects.length ? <div className="space-y-1.5">{student.projects.map(({ application, project }) => { const status = STATUS[project.status] || STATUS.DRAFT; return <button key={application.id} type="button" onClick={() => openTracking(project)} className="flex max-w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-slate-50"><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${status.dot}`} /><span className="max-w-[220px] truncate text-xs font-semibold text-slate-700">{project.title}</span><ChevronRight className="h-3 w-3 shrink-0 text-slate-400" /></button>; })}</div> : <span className="text-xs text-slate-400">Aucun projet associé</span>}</div>
                    <div><span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400 md:hidden">Dernière visite</span><p className="text-xs font-medium text-slate-700">{exactDateLabel(student.lastVisit)}</p>{student.projects.length > 0 && <p className="mt-0.5 text-[10px] text-slate-400">Sur un projet de votre espace</p>}</div>
                  </li>)}</ul> : <div className="px-6 py-14 text-center"><Users className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 text-sm font-semibold text-slate-700">Aucun étudiant trouvé</p><p className="mt-1 text-xs text-slate-500">Vérifiez le terme recherché.</p></div>}
                </div>
              </section>
            )}
            {section === 'teaching' && <ModuleContentPanel />}
        </div>
      </main>
    </div>
  );
};
