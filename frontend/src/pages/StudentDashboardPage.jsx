import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import { SkillsPanel } from '../components/SkillsPanel';
import { ProjectRecommendationsPanel } from '../components/ProjectRecommendationsPanel';
import { GraduationCap, CheckCircle2, BookOpen, ArrowRight } from 'lucide-react';
import api from '../api/client';

export const StudentDashboardPage = () => {
  const { user } = useAuth();
  const roleInfo = {
    title: 'Espace Étudiant Ingénieur',
    desc: 'Profil technique, recommandations intelligentes de PFE et matching de compétences.',
    icon: GraduationCap,
    theme: 'from-indigo-600 to-blue-600',
  };
  const Icon = roleInfo.icon;
  const [professors, setProfessors] = useState([]);
  useEffect(() => { api.get('/users/me/professors').then(({ data }) => setProfessors(data)).catch(() => setProfessors([])); }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-r ${roleInfo.theme} text-white p-6 sm:p-8 shadow-lg shadow-indigo-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4`}>
          <div className="relative space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-xs font-semibold backdrop-blur-sm">
              <Icon className="w-3.5 h-3.5" />
              <span>{roleInfo.title}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold">Bienvenue, {user?.firstName} {user?.lastName} ! 👋</h1>
            <p className="text-sm text-white/80 max-w-xl">{roleInfo.desc}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              Mon Profil Connecté
            </h3>
            <div className="space-y-3 text-sm">
              <div>
                <span className="text-xs text-slate-500 font-medium block">Nom complet</span>
                <span className="font-semibold text-slate-800">{user?.firstName} {user?.lastName}</span>
              </div>
              <div>
                <span className="text-xs text-slate-500 font-medium block">Email institutionnel</span>
                <span className="font-semibold text-slate-800">{user?.email}</span>
              </div>
              <div>
                <span className="text-xs text-slate-500 font-medium block">Rôle</span>
                <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                  {user?.role}
                </span>
              </div>
              {user?.campus && (
                <div>
                  <span className="text-xs text-slate-500 font-medium block">Campus EMSI</span>
                  <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                    EMSI {user.campus}
                  </span>
                </div>
              )}
              {user?.studentIdentifier && (
                <div>
                  <span className="text-xs text-slate-500 font-medium block">Matricule</span>
                  <span className="font-mono text-slate-800">{user.studentIdentifier}</span>
                </div>
              )}
            </div>
          </div>

          <SkillsPanel />
          <ProjectRecommendationsPanel user={user} />
        </div>
        <section className="space-y-3">
          <div><h2 className="text-lg font-bold text-slate-900">Mes cours et matières</h2><p className="text-sm text-slate-500">Cours, TPs et projets partagés par vos professeurs.</p></div>
          {professors.some((p) => p.modules?.length) ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{professors.flatMap((professor) => (professor.modules || []).map((moduleName) => (
            <Link key={`${professor.id}-${moduleName}`} to={`/modules/${professor.id}?module=${encodeURIComponent(moduleName)}`} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
              <div className="flex items-start justify-between gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><BookOpen className="h-5 w-5" /></span><ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-1 group-hover:text-emerald-700" /></div>
              <h3 className="mt-4 font-bold text-slate-900">{moduleName}</h3><p className="mt-1 text-sm text-slate-500">Pr. {professor.firstName} {professor.lastName}</p>
            </Link>
          )))}</div> : <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">Aucun module ne vous est encore affecté.</p>}
        </section>
      </main>
    </div>
  );
};
