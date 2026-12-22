import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Circle, FolderKanban, LoaderCircle, Users } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import ProjectWelcome from '../components/ProjectWelcome';
import TeamTaskProgress from '../components/TeamTaskProgress';

const labels = { NOT_STARTED: 'À faire', IN_PROGRESS: 'En cours', COMPLETED: 'Terminée' };
const nextStatus = { NOT_STARTED: 'IN_PROGRESS', IN_PROGRESS: 'COMPLETED', COMPLETED: 'NOT_STARTED' };

export default function AssignedProjectPage() {
  const { applicationId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [application, setApplication] = useState(null);
  const [people, setPeople] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [workspace, setWorkspace] = useState(false);
  const [myTasks, setMyTasks] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.get('/projects/applications/mine'),
      api.get('/users/students').catch(() => ({ data: [] })),
    ]).then(([apps, students]) => {
      if (!active) return;
      const found = apps.data.find((item) => item.id === applicationId && item.status === 'APPROVED');
      setApplication(found || null);
      setPeople(Object.fromEntries(students.data.map((student) => [student.id, student])));
      if (!found) setError('Ce projet attribué est introuvable.');
    }).catch(() => active && setError('Impossible de charger le projet.'))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [applicationId]);

  useEffect(() => {
    if (!application) return undefined;
    let active = true;
    const loadTasks = async () => {
      try {
        const path = `/students/projects/${application.projectId}/teams`;
        const { data } = await api.get(path);
        const team = data.find((item) => item.memberIds?.includes(user.id));
        if (!team) { if (active) setMyTasks(null); return; }
        const result = await api.get(`${path}/${team.id}/tasks/me`);
        if (active) setMyTasks(result.data.tasks || []);
      } catch { /* Les tâches restent disponibles après une nouvelle connexion. */ }
    };
    loadTasks();
    const timer = window.setInterval(loadTasks, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [application?.projectId, user.id]);

  const update = async (milestone) => {
    setBusy(true); setError('');
    const status = application.milestoneProgress?.[milestone.id] || 'NOT_STARTED';
    try {
      const { data } = await api.patch(`/projects/applications/${application.id}/milestones`, {
        milestoneId: milestone.id, status: nextStatus[status],
      });
      setApplication(data);
    } catch { setError('Impossible d’enregistrer cette étape.'); }
    finally { setBusy(false); }
  };

  const openWorkspace = async () => {
    if (!application || busy) return;
    setBusy(true); setError('');
    try {
      const path = `/students/projects/${application.projectId}/teams`;
      const { data: teams } = await api.get(path);
      const existing = teams.find((team) => team.memberIds?.includes(user.id));
      if (!existing) {
        const name = (application.teamName || `Projet ${application.projectTitle}`).trim().slice(0, 60);
        try {
          await api.post(path, { name, leaderId: application.applicantId, memberIds: application.memberIds?.length ? application.memberIds : [application.applicantId] });
        } catch (err) {
          // Deux membres peuvent ouvrir l’espace au même moment.
          const refreshed = (await api.get(path)).data;
          if (!refreshed.some((team) => team.memberIds?.includes(user.id))) throw err;
        }
      }
      setWorkspace(true);
    } catch (err) {
      setError(err?.response?.data?.message || 'Impossible d’ouvrir l’espace de l’équipe.');
    } finally { setBusy(false); }
  };

  const project = application?.project;
  const milestones = project?.milestones || [];
  const completed = milestones.filter((item) => application?.milestoneProgress?.[item.id] === 'COMPLETED').length;
  const percent = milestones.length ? Math.round(completed * 100 / milestones.length) : 0;
  return <div className="min-h-screen bg-[#eaf4ee]">
    <Navbar hideSearch onBack={() => workspace ? setWorkspace(false) : navigate('/')} onHome={() => navigate('/')} />
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6">
      {workspace && project ? <ProjectWelcome project={project} /> : <>
        <button type="button" onClick={() => navigate('/')} className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800"><ArrowLeft className="h-4 w-4" /> Tableau de bord</button>
        {loading && <p className="flex items-center gap-2 text-slate-600"><LoaderCircle className="h-4 w-4 animate-spin" /> Chargement…</p>}
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {project && <>
          <header className="rounded-3xl bg-gradient-to-br from-emerald-950 to-teal-800 p-6 text-white shadow-lg">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-emerald-200"><FolderKanban className="h-4 w-4" /> Projet attribué</p>
            <h1 className="mt-2 text-3xl font-bold">{project.title}</h1>
            <p className="mt-2 text-sm text-emerald-100">{project.description}</p>
            <div className="mt-5 flex items-center justify-between text-sm"><span>Avancement des étapes</span><strong>{percent} %</strong></div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-emerald-300 transition-all" style={{ width: `${percent}%` }} /></div>
            <button type="button" onClick={openWorkspace} disabled={busy} className="mt-5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-900 disabled:opacity-60">Ouvrir l’espace de l’équipe</button>
          </header>
          <div className="grid gap-4 md:grid-cols-2">
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Users className="h-5 w-5 text-emerald-700" /> {application.teamName || 'Équipe'}</h2>
              {(application.memberIds?.length ? application.memberIds : [application.applicantId]).map((id) => <p key={id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">{[people[id]?.firstName, people[id]?.lastName].filter(Boolean).join(' ') || (id === application.applicantId ? application.applicantName : id)}{id === user.id ? ' (moi)' : ''}</p>)}
            </section>
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-slate-900">Étapes du projet</h2>
              {milestones.length ? milestones.map((item, index) => {
                const status = application.milestoneProgress?.[item.id] || 'NOT_STARTED';
                return <button key={item.id} type="button" disabled={busy} onClick={() => update(item)} className="flex w-full items-center gap-2 rounded-xl border border-slate-200 p-3 text-left text-sm text-slate-700 hover:bg-emerald-50">
                  {status === 'COMPLETED' ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4 text-slate-400" />}
                  <span className="flex-1">{index + 1}. {item.title}</span><span className="text-xs font-semibold">{labels[status]}</span>
                </button>;
              }) : <p className="text-sm text-slate-500">Aucune étape définie.</p>}
            </section>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><TeamTaskProgress tasks={(myTasks || []).map((task) => ({ ...task, userId: user.id, firstName: user.firstName, lastName: user.lastName }))} planned={project.tasks || []} /></div>
        </>}
      </>}
    </main>
  </div>;
}
