import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import { SkillsPanel } from '../components/SkillsPanel';
import { ProjectRecommendationsPanel } from '../components/ProjectRecommendationsPanel';
import { ArrowRight, BookOpen, CalendarDays, CheckCircle2, Code2, FolderKanban, GraduationCap, LayoutDashboard, MapPin, Users } from 'lucide-react';
import api from '../api/client';

const NAV_ITEMS = [
  { id: 'overview', label: 'Vue d’ensemble', Icon: LayoutDashboard },
  { id: 'courses', label: 'Mes cours', Icon: BookOpen },
  { id: 'skills', label: 'Mes compétences', Icon: Code2 },
  { id: 'projects', label: 'Projets recommandés', Icon: FolderKanban },
];

export const StudentDashboardPage = () => {
  const { user } = useAuth();
  const [section, setSection] = useState('overview');
  const [professors, setProfessors] = useState([]);
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Étudiant';
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  useEffect(() => {
    let active = true;
    api.get('/users/me/professors')
      .then(({ data }) => active && setProfessors(Array.isArray(data) ? data : []))
      .catch(() => active && setProfessors([]));
    return () => { active = false; };
  }, []);

  const courses = useMemo(() => professors.flatMap((professor) =>
    (professor.modules || []).map((moduleName) => ({ professor, moduleName }))), [professors]);
  const resetHome = () => setSection('overview');

  const quickLinks = [
    { id: 'courses', title: 'Retrouver mes cours', description: `${courses.length} matière${courses.length === 1 ? '' : 's'} affectée${courses.length === 1 ? '' : 's'} avec leurs cours, TPs et projets.`, Icon: BookOpen, tone: 'bg-emerald-50 text-emerald-800' },
    { id: 'skills', title: 'Mettre à jour mes compétences', description: 'Complétez votre profil technique pour améliorer vos recommandations.', Icon: Code2, tone: 'bg-blue-50 text-blue-800' },
    { id: 'projects', title: 'Explorer les projets', description: 'Découvrez les sujets publiés et vérifiez votre correspondance.', Icon: FolderKanban, tone: 'bg-indigo-50 text-indigo-800' },
  ];

  return (
    <div className="min-h-screen bg-[#eaf4ee] flex flex-col">
      <Navbar hideSearch onHome={resetHome} onBack={section !== 'overview' ? resetHome : undefined} />

      <main className="flex-1 mx-auto w-full max-w-[1360px] space-y-6 px-4 py-7 sm:px-6 sm:py-9 lg:px-8">
        <section className="relative overflow-hidden rounded-[26px] bg-[#0c2a1e] text-white shadow-xl shadow-emerald-950/10">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(27,157,103,0.5),_transparent_52%),linear-gradient(110deg,transparent_25%,rgba(255,255,255,0.035)_25.2%,transparent_25.5%)]" />
          <div className="relative flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-50"><GraduationCap className="h-3.5 w-3.5" /> Espace étudiant</span>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Bonjour, {fullName} <span aria-hidden="true">👋</span></h1>
              <p className="max-w-xl text-sm leading-6 text-emerald-50/75">Retrouvez vos matières, partagez vos compétences et avancez sur les projets de votre parcours.</p>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
              <CalendarDays className="h-5 w-5 text-emerald-200" /><div><span className="block text-[11px] text-white/60">Aujourd’hui</span><span className="block text-sm font-semibold capitalize">{today}</span></div>
            </div>
          </div>
          <div className="relative flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 bg-black/10 px-6 py-3 text-xs text-white/70 sm:px-8">
            <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> Vos contenus de cours restent synchronisés</span>
            <span className="inline-flex items-center gap-2"><Users className="h-3.5 w-3.5 text-emerald-300" /> Matières de vos professeurs affectés</span>
          </div>
        </section>

        <nav className="flex flex-wrap gap-2 rounded-2xl border border-emerald-900/5 bg-white/75 p-2 shadow-sm" aria-label="Navigation du tableau de bord étudiant">
          {NAV_ITEMS.map(({ id, label, Icon }) => (
            <button key={id} type="button" onClick={() => setSection(id)} aria-current={section === id ? 'page' : undefined}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${section === id ? 'bg-[#15885a] text-white shadow-md shadow-emerald-900/15' : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'}`}>
              <Icon className="h-4 w-4" />{label}
              {id === 'courses' && <span className={`rounded-full px-2 py-0.5 text-[11px] ${section === id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>{courses.length}</span>}
            </button>
          ))}
        </nav>

        {section === 'overview' && <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Résumé étudiant">
            <Metric label="Mes matières" value={courses.length} Icon={BookOpen} />
            <Metric label="Mes professeurs" value={professors.length} Icon={Users} />
            <Metric label="Mon niveau" value={user?.niveau || 'À préciser'} Icon={GraduationCap} />
            <Metric label="Mon campus" value={user?.campus ? `EMSI ${user.campus}` : 'À préciser'} Icon={MapPin} />
          </section>
          <section className="grid gap-4 lg:grid-cols-3" aria-label="Accès rapides">
            {quickLinks.map(({ id, title, description, Icon, tone }) => <button key={id} type="button" onClick={() => setSection(id)} className="group rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"><span className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span><div className="mt-4 flex items-center justify-between gap-3"><h2 className="font-bold text-slate-900">{title}</h2><ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-emerald-700" /></div><p className="mt-2 text-sm leading-6 text-slate-500">{description}</p></button>)}
          </section>
          <section className="rounded-2xl border border-emerald-900/5 bg-white p-5 shadow-sm sm:p-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-base font-bold text-slate-900">Mes matières récentes</h2><p className="mt-1 text-sm text-slate-500">Accès direct aux ressources partagées par vos professeurs.</p></div><button type="button" onClick={() => setSection('courses')} className="text-sm font-semibold text-emerald-800 hover:text-emerald-950">Toutes mes matières <ArrowRight className="ml-1 inline h-4 w-4" /></button></div>
            {courses.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{courses.slice(0, 3).map(({ professor, moduleName }) => <CourseCard key={`${professor.id}-${moduleName}`} professor={professor} moduleName={moduleName} />)}</div> : <EmptyCourses />}
          </section>
        </div>}

        {section === 'courses' && <section className="space-y-4"><div><h2 className="text-xl font-bold text-slate-900">Mes cours et matières</h2><p className="mt-1 text-sm text-slate-600">Cours, TPs et projets partagés par vos professeurs.</p></div>{courses.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{courses.map(({ professor, moduleName }) => <CourseCard key={`${professor.id}-${moduleName}`} professor={professor} moduleName={moduleName} />)}</div> : <EmptyCourses />}</section>}
        {section === 'skills' && <SkillsPanel />}
        {section === 'projects' && <ProjectRecommendationsPanel user={user} />}
      </main>
    </div>
  );
};

function Metric({ label, value, Icon }) {
  return <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-2 truncate text-2xl font-bold tracking-tight text-slate-900">{value}</p></div><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Icon className="h-5 w-5" /></span></div></article>;
}

function CourseCard({ professor, moduleName }) {
  return <Link to={`/modules/${professor.id}?module=${encodeURIComponent(moduleName)}`} className="group rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-emerald-300 hover:bg-white hover:shadow-sm"><div className="flex items-start justify-between gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><BookOpen className="h-5 w-5" /></span><ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-1 group-hover:text-emerald-700" /></div><h3 className="mt-3 font-bold text-slate-900">{moduleName}</h3><p className="mt-1 text-sm text-slate-500">Pr. {professor.firstName} {professor.lastName}</p></Link>;
}

function EmptyCourses() {
  return <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-500">Aucune matière ne vous est encore affectée.</p>;
}
