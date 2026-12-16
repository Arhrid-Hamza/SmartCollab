import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowLeft, Check, CheckCircle2, Circle, Clock3, LoaderCircle, RefreshCw, Trash2, Users } from 'lucide-react';
import api from '../api/client';
import { safeErrorMessage } from '../lib/safeErrorMessage';
import { confirmAction, showToast } from '../lib/alerts';

const stageState = (application, milestoneId) => application.milestoneProgress?.[milestoneId] || 'NOT_STARTED';
const stateLabel = { NOT_STARTED: 'À faire', IN_PROGRESS: 'En cours', COMPLETED: 'Terminée' };
const stateStyle = {
  NOT_STARTED: 'border-slate-200 bg-slate-50 text-slate-600',
  IN_PROGRESS: 'border-amber-200 bg-amber-50 text-amber-900',
  COMPLETED: 'border-emerald-200 bg-emerald-50 text-emerald-800',
};

function exactDate(value) {
  if (!value) return 'Pas encore de visite enregistrée';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date indisponible' : new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).format(date);
}

export const ProjectTrackingPanel = ({ project, onBack, onProjectUpdated }) => {
  const [applications, setApplications] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [removing, setRemoving] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/projects/${project.id}/applications`);
      setApplications(data);
      const ids = [...new Set(data.flatMap((application) => application.memberIds || [application.applicantId]))];
      const rows = await Promise.all(ids.map(async (id) => {
        try { return [id, (await api.get(`/users/${id}`)).data]; }
        catch { return [id, null]; }
      }));
      setProfiles(Object.fromEntries(rows));
    } catch (err) {
      setError(safeErrorMessage(err, 'Impossible de charger le suivi de ce projet.'));
    } finally { setLoading(false); setRefreshing(false); }
  }, [project.id]);

  const removeTeam = async (application) => {
    const teamName = application.teamName || application.applicantName || 'cette équipe';
    const confirmed = await confirmAction({
      title: 'Retirer cette équipe du projet ?',
      text: `L’équipe « ${teamName} » et sa candidature seront supprimées. Le projet redeviendra publié s’il n’a plus d’équipe attribuée.`,
      confirmText: 'Retirer l’équipe',
      danger: true,
    });
    if (!confirmed) return;
    setRemoving(application.id);
    try {
      await api.delete(`/projects/${project.id}/applications/${application.id}`);
      showToast('L’équipe a été retirée du projet.');
      await load(true);
      onProjectUpdated?.();
    } catch (error) {
      showToast(safeErrorMessage(error, 'Impossible de retirer cette équipe.'), 'error');
    } finally {
      setRemoving('');
    }
  };

  useEffect(() => {
    load();
    const timer = window.setInterval(() => load(true), 30000);
    return () => window.clearInterval(timer);
  }, [load]);

  const approved = useMemo(() => applications.filter((application) => application.status === 'APPROVED'), [applications]);
  const students = useMemo(() => [...new Set(approved.flatMap((application) => application.memberIds || [application.applicantId]))], [approved]);
  const milestones = project.milestones || [];
  const completedCount = approved.reduce((total, application) => total + milestones.filter((milestone) => stageState(application, milestone.id) === 'COMPLETED').length, 0);
  const allStages = approved.length * milestones.length;
  const overallPercent = allStages ? Math.round(completedCount / allStages * 100) : 0;

  return (
    <section className="space-y-5">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-emerald-200 hover:bg-emerald-50">
        <ArrowLeft className="h-4 w-4" /> Retour aux projets
      </button>

      <header className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700"><Activity className="h-3.5 w-3.5" /> Suivi du projet</span><h1 className="mt-2 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">{project.title}</h1><p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">Étudiants affectés, dernière visite et progression des étapes.</p></div>
          <button type="button" onClick={() => load(true)} disabled={refreshing} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"><RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Actualiser</button>
        </div>
        <div className="mt-5 grid grid-cols-3 divide-x divide-slate-200 border-t border-slate-100 pt-4">
          <Metric icon={<Users className="h-4 w-4" />} label="Étudiants" value={students.length} />
          <Metric icon={<CheckCircle2 className="h-4 w-4" />} label="Étapes terminées" value={`${completedCount}${allStages ? ` / ${allStages}` : ''}`} />
          <Metric icon={<Activity className="h-4 w-4" />} label="Avancement global" value={`${overallPercent}%`} />
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {loading ? <div className="rounded-2xl border border-slate-200 bg-white py-14 text-center text-sm text-slate-500"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin" />Chargement du suivi…</div>
      : approved.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center"><Users className="mx-auto h-8 w-8 text-slate-300" /><h2 className="mt-3 text-sm font-semibold text-slate-800">Aucune équipe affectée</h2><p className="mt-1 text-xs text-slate-500">Les étudiants apparaîtront ici après approbation d’une candidature.</p></div>
      : <div className="space-y-4">{approved.map((application) => {
        const teamMembers = application.memberIds || [application.applicantId];
        const teamMilestones = application.project?.milestones || milestones;
        const teamTitle = application.teamName || [profiles[teamMembers[0]]?.firstName, profiles[teamMembers[0]]?.lastName].filter(Boolean).join(' ') || application.applicantName;
        const done = teamMilestones.filter((milestone) => stageState(application, milestone.id) === 'COMPLETED').length;
        const percent = teamMilestones.length ? Math.round(done / teamMilestones.length * 100) : 0;
        return <article key={application.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
            <div><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700">{teamMembers.length > 1 ? 'Équipe' : 'Étudiant'}</p><h2 className="mt-1 text-base font-bold text-slate-900">{teamTitle}</h2></div>
            <button type="button" onClick={() => removeTeam(application)} disabled={removing === application.id} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />{removing === application.id ? 'Suppression…' : 'Retirer l’équipe'}</button>
            <div className="min-w-48 flex-1 sm:max-w-xs"><div className="mb-1.5 flex justify-between text-xs"><span className="font-semibold text-slate-600">Jalons terminés</span><span className="font-bold text-slate-800">{done}/{teamMilestones.length}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${percent}%` }} /></div></div>
          </div>
          <div className="grid gap-0 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="border-b border-slate-100 p-5 sm:p-6 lg:border-b-0 lg:border-r">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><Users className="h-4 w-4" /> Membres de l’équipe</h3>
              <ul className="mt-3 space-y-2">{teamMembers.map((id) => {
                const person = profiles[id];
                const name = person ? `${person.firstName || ''} ${person.lastName || ''}`.trim() : id;
                const lastVisited = application.memberLastVisitedAt?.[id];
                return <li key={id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{name || application.applicantName}</p><p className="mt-0.5 truncate text-xs text-slate-500">{person?.email || (id === application.applicantId ? application.applicantEmail : '')}</p></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${lastVisited ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>{lastVisited ? 'A visité' : 'Pas encore'}</span></div><p className="mt-2 flex items-start gap-1.5 text-xs leading-5 text-slate-500"><Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>Dernière visite : <span className="font-medium text-slate-700">{exactDate(lastVisited)}</span></span></p></li>;
              })}</ul>
            </div>
            <div className="p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Étapes du projet</h3><span className="text-[11px] text-slate-400">Avancement partagé</span></div>
              {teamMilestones.length ? <ol className="mt-3 space-y-2">{teamMilestones.map((milestone, index) => { const status = stageState(application, milestone.id); return <li key={milestone.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${stateStyle[status] || stateStyle.NOT_STARTED}`}><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/80 text-xs font-bold">{status === 'COMPLETED' ? <Check className="h-4 w-4" /> : status === 'IN_PROGRESS' ? '…' : <Circle className="h-3.5 w-3.5" />}</span><span className="min-w-0 flex-1 text-sm font-medium">{index + 1}. {milestone.title}</span><span className="shrink-0 text-[11px] font-semibold">{stateLabel[status] || stateLabel.NOT_STARTED}</span></li>; })}</ol> : <p className="mt-3 rounded-xl border border-dashed border-slate-200 px-3 py-5 text-center text-xs text-slate-500">Aucun jalon défini pour ce projet.</p>}
            </div>
          </div>
        </article>;
      })}</div>}
      <p className="text-center text-[11px] text-slate-400">Les visites du projet se rafraîchissent automatiquement toutes les 30 secondes.</p>
    </section>
  );
};

function Metric({ icon, label, value }) {
  return <div className="px-3 first:pl-0 last:pr-0"><div className="flex items-center gap-2 text-[11px] font-medium text-slate-500">{icon}{label}</div><p className="mt-1 text-lg font-semibold text-slate-900">{value}</p></div>;
}

export default ProjectTrackingPanel;
