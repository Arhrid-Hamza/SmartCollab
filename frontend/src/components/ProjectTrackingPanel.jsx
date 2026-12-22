import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity, ArrowLeft, Check, CheckCircle2, Circle, Clock3, Crown,
  ExternalLink, Github, GraduationCap, LoaderCircle, MapPin, MessageSquare,
  RefreshCw, Trash2, Users,
} from 'lucide-react';
import api from '../api/client';
import TeamTaskProgress from './TeamTaskProgress';
import { safeErrorMessage } from '../lib/safeErrorMessage';
import { confirmAction, showToast } from '../lib/alerts';

const NEXT_STATUS = { NOT_STARTED: 'IN_PROGRESS', IN_PROGRESS: 'COMPLETED', COMPLETED: 'NOT_STARTED' };
const stateLabel = { NOT_STARTED: 'À faire', IN_PROGRESS: 'En cours', COMPLETED: 'Terminée' };
const stateStyle = {
  NOT_STARTED: 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300',
  IN_PROGRESS: 'border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-300',
  COMPLETED: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-300',
};

function exactDate(value) {
  if (!value) return 'Pas encore de visite enregistrée';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date indisponible'
    : new Intl.DateTimeFormat('fr-FR', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(date);
}

const calcTaskStats = (taskProgress = []) => {
  const minis = (taskProgress || []).flatMap((t) => t.miniTasks || []);
  const done = minis.filter((m) => m.status === 'FINI').length;
  const doing = minis.filter((m) => m.status === 'EN_COURS').length;
  return { total: minis.length, done, doing, percent: minis.length ? Math.round((done / minis.length) * 100) : 0 };
};

export const ProjectTrackingPanel = ({ project, onBack, onProjectUpdated, onMessages }) => {
  const [applications, setApplications] = useState([]);
  const [teams, setTeams] = useState([]);
  const [visitsMap, setVisitsMap] = useState({});
  const [profiles, setProfiles] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [removingKey, setRemovingKey] = useState('');
  const [updatingKey, setUpdatingKey] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [appsRes, teamsRes, visitsRes] = await Promise.allSettled([
        api.get(`/projects/${project.id}/applications`),
        api.get(`/students/projects/${project.id}/teams`),
        api.get(`/projects/${project.id}/visits`),
      ]);

      const appsData = appsRes.status === 'fulfilled' ? (appsRes.value.data || []) : [];
      const teamsData = teamsRes.status === 'fulfilled' ? (teamsRes.value.data || []) : [];
      const visitsData = visitsRes.status === 'fulfilled' ? (visitsRes.value.data || []) : [];

      setApplications(appsData);
      setTeams(teamsData);

      const vMap = {};
      visitsData.forEach((v) => { vMap[v.studentId] = v.lastVisitedAt; });
      appsData.forEach((app) => {
        Object.entries(app.memberLastVisitedAt || {}).forEach(([uid, dt]) => {
          if (!vMap[uid] || new Date(dt) > new Date(vMap[uid])) vMap[uid] = dt;
        });
      });
      setVisitsMap(vMap);

      if (appsRes.status === 'rejected' && teamsRes.status === 'rejected') {
        setError('Impossible de charger les équipes de ce projet.');
      }

      const ids = [...new Set([
        ...teamsData.flatMap((t) => [t.leaderId, ...(t.memberIds || [])]),
        ...appsData.filter((a) => a.status === 'APPROVED').flatMap((a) => a.memberIds || [a.applicantId]),
      ].filter(Boolean))];

      const rows = await Promise.all(ids.map(async (id) => {
        try { return [id, (await api.get(`/users/${id}`)).data]; }
        catch { return [id, null]; }
      }));
      setProfiles(Object.fromEntries(rows));
    } catch (err) {
      setError(safeErrorMessage(err, 'Impossible de charger le suivi de ce projet.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [project.id]);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => load(true), 20000);
    return () => window.clearInterval(timer);
  }, [load]);

  // Fusion sans doublon : équipes créées dans student_db + éventuelles candidatures approuvées dans prof_db
  const entries = useMemo(() => {
    const approvedApps = applications.filter((a) => a.status === 'APPROVED');
    const matchedAppIds = new Set();

    const merged = teams.map((team) => {
      const app = approvedApps.find((a) =>
        (a.teamName && team.name && a.teamName.toLowerCase() === team.name.toLowerCase())
        || (a.memberIds || []).some((id) => (team.memberIds || []).includes(id)));
      if (app) matchedAppIds.add(app.id);
      return {
        key: `team:${team.id}`,
        teamId: team.id,
        applicationId: app?.id || null,
        name: team.name || app?.teamName || 'Équipe',
        leaderId: team.leaderId || app?.applicantId,
        memberIds: team.memberIds?.length ? team.memberIds : (app?.memberIds || []),
        campus: team.campus,
        niveau: team.niveau,
        groupe: team.groupe,
        githubUrl: team.githubUrl,
        createdAt: team.createdAt || app?.submittedAt,
        taskProgress: team.taskProgress || [],
        milestoneProgress: { ...(app?.milestoneProgress || {}), ...(team.milestoneProgress || {}) },
        source: 'team',
      };
    });

    approvedApps
      .filter((a) => !matchedAppIds.has(a.id))
      .forEach((app) => {
        merged.push({
          key: `app:${app.id}`,
          teamId: null,
          applicationId: app.id,
          name: app.teamName || app.applicantName || 'Équipe',
          leaderId: app.applicantId,
          memberIds: app.memberIds?.length ? app.memberIds : [app.applicantId],
          campus: null,
          niveau: null,
          groupe: null,
          githubUrl: null,
          createdAt: app.submittedAt,
          taskProgress: [],
          milestoneProgress: app.milestoneProgress || {},
          source: 'application',
        });
      });

    return merged;
  }, [teams, applications]);

  const removeEntry = async (entry) => {
    const confirmed = await confirmAction({
      title: 'Retirer cette équipe du projet ?',
      text: `L’équipe « ${entry.name} » sera supprimée de ce projet avec ses tâches et sa progression.`,
      confirmText: 'Retirer l’équipe',
      danger: true,
    });
    if (!confirmed) return;
    setRemovingKey(entry.key);
    try {
      if (entry.applicationId) {
        await api.delete(`/projects/${project.id}/applications/${entry.applicationId}`);
      } else if (entry.teamId) {
        await api.delete(`/students/projects/${project.id}/teams`, { params: { name: entry.name } });
      }
      showToast('L’équipe a été retirée du projet.');
      await load(true);
      onProjectUpdated?.();
    } catch (err) {
      showToast(err?.response?.data?.message || safeErrorMessage(err, 'Impossible de retirer cette équipe.'), 'error');
    } finally {
      setRemovingKey('');
    }
  };

  const cycleMilestone = async (entry, milestone) => {
    if (!entry.teamId) {
      showToast('Seule une équipe active peut être mise à jour directement.', 'error');
      return;
    }
    const current = entry.milestoneProgress?.[milestone.id] || 'NOT_STARTED';
    const next = NEXT_STATUS[current] || 'IN_PROGRESS';
    const busyId = `${entry.key}:${milestone.id}`;
    setUpdatingKey(busyId);
    try {
      await api.patch(`/students/projects/${project.id}/teams/${entry.teamId}/milestones`, {
        milestoneId: milestone.id,
        status: next,
      });
      setTeams((prev) => prev.map((t) => (
        t.id === entry.teamId
          ? { ...t, milestoneProgress: { ...(t.milestoneProgress || {}), [milestone.id]: next } }
          : t
      )));
      showToast(`Étape « ${milestone.title} » : ${stateLabel[next]}.`);
      onProjectUpdated?.();
    } catch (err) {
      showToast(err?.response?.data?.message || safeErrorMessage(err, 'Impossible de mettre à jour cette étape.'), 'error');
    } finally {
      setUpdatingKey('');
    }
  };

  const milestones = project.milestones || [];
  const totalStudents = useMemo(() => new Set(entries.flatMap((e) => e.memberIds)).size, [entries]);
  const completedStages = entries.reduce(
    (sum, entry) => sum + milestones.filter((m) => entry.milestoneProgress?.[m.id] === 'COMPLETED').length,
    0,
  );
  const allStages = entries.length * milestones.length;
  const stagePercent = allStages ? Math.round((completedStages / allStages) * 100) : 0;

  const taskTotals = entries.reduce((acc, e) => {
    const s = calcTaskStats(e.taskProgress);
    return { total: acc.total + s.total, done: acc.done + s.done, doing: acc.doing + s.doing };
  }, { total: 0, done: 0, doing: 0 });
  const taskPercent = taskTotals.total ? Math.round((taskTotals.done / taskTotals.total) * 100) : 0;
  const globalPercent = allStages && taskTotals.total
    ? Math.round((stagePercent + taskPercent) / 2)
    : allStages ? stagePercent : taskPercent;

  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50"
        >
          <ArrowLeft className="h-4 w-4" /> Retour aux projets
        </button>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onMessages?.(project.id, entries[0]?.teamId || null)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800"
          >
            <MessageSquare className="h-4 w-4" /> Discussion du projet
          </button>
          <button
            type="button"
            onClick={() => load(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Actualiser
          </button>
        </div>
      </div>

      {/* Héro du projet */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#063a26] via-[#0c5d3e] to-[#0f766e] p-6 text-white shadow-lg sm:p-7">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 h-60 w-60 rounded-full border-[24px] border-white/5" />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-100">
            <Activity className="h-3.5 w-3.5" /> Suivi complet du projet
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{project.title}</h1>
          {project.description && <p className="mt-2 max-w-3xl text-sm leading-6 text-emerald-50/85 line-clamp-2">{project.description}</p>}

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricCard label="Équipes" value={entries.length} />
            <MetricCard label="Étudiants" value={totalStudents} />
            <MetricCard label="Étapes terminées" value={allStages ? `${completedStages}/${allStages}` : '—'} sub={allStages ? `${stagePercent}%` : 'Aucune étape'} />
            <MetricCard label="Avancement global" value={`${globalPercent}%`} sub={taskTotals.total ? `${taskTotals.done}/${taskTotals.total} mini-tâches` : 'Pas de mini-tâches'} highlight />
          </div>
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">
          <LoaderCircle className="mx-auto mb-2 h-6 w-6 animate-spin text-emerald-700" />
          Chargement des équipes et de leur avancement…
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <Users className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-800">Aucune équipe inscrite pour le moment</h2>
          <p className="mt-1 text-sm text-slate-500">Dès qu’un groupe choisit ce projet dans son espace étudiant, il apparaît ici avec ses membres, ses tâches et ses étapes.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {entries.map((entry, idx) => {
            const doneSteps = milestones.filter((m) => entry.milestoneProgress?.[m.id] === 'COMPLETED').length;
            const stepPct = milestones.length ? Math.round((doneSteps / milestones.length) * 100) : 0;
            const tStats = calcTaskStats(entry.taskProgress);

            return (
              <motion.article
                key={entry.key}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: idx * 0.06 }}
                className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm"
              >
                {/* En-tête de l'équipe */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                        {entry.memberIds.length > 1 ? `Équipe · ${entry.memberIds.length} membres` : 'Projet individuel'}
                      </span>
                      {entry.groupe && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                          <GraduationCap className="h-3 w-3" /> {entry.niveau ? `${entry.niveau} · ` : ''}{entry.groupe}
                        </span>
                      )}
                      {entry.campus && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                          <MapPin className="h-3 w-3" /> {entry.campus}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-1.5 text-lg font-bold text-slate-950">{entry.name}</h2>
                    {entry.githubUrl && (
                      <a
                        href={entry.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        <Github className="h-3.5 w-3.5" /> {entry.githubUrl.replace(/^https?:\/\//, '')} <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {entry.teamId && (
                      <button
                        type="button"
                        onClick={() => onMessages?.(project.id, entry.teamId)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
                      >
                        <MessageSquare className="h-3.5 w-3.5" /> Discuter
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeEntry(entry)}
                      disabled={removingKey === entry.key}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> {removingKey === entry.key ? 'Suppression…' : 'Retirer'}
                    </button>
                  </div>
                </div>

                {/* Double barre de progression */}
                <div className="grid gap-4 border-b border-slate-100 px-5 py-4 sm:grid-cols-2 sm:px-6">
                  <div>
                    <div className="mb-1.5 flex justify-between text-xs">
                      <span className="font-semibold text-slate-600">Étapes du projet (jalons)</span>
                      <span className="font-bold text-emerald-800">{milestones.length ? `${doneSteps}/${milestones.length} · ${stepPct}%` : '—'}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${stepPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 flex justify-between text-xs">
                      <span className="font-semibold text-slate-600">Mini-tâches réalisées</span>
                      <span className="font-bold text-teal-800">{tStats.total ? `${tStats.done}/${tStats.total} · ${tStats.percent}%` : 'Non saisies'}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-teal-500 transition-all duration-500" style={{ width: `${tStats.percent}%` }} />
                    </div>
                  </div>
                </div>

                {/* Membres + Étapes */}
                <div className="grid gap-0 lg:grid-cols-[0.95fr_1.05fr]">
                  <div className="border-b border-slate-100 p-5 sm:p-6 lg:border-b-0 lg:border-r">
                    <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <Users className="h-4 w-4 text-emerald-700" /> Membres de l’équipe
                    </h3>
                    <ul className="mt-3 space-y-2.5">
                      {entry.memberIds.map((id) => {
                        const person = profiles[id];
                        const isLeader = String(id) === String(entry.leaderId);
                        const name = person ? `${person.firstName || ''} ${person.lastName || ''}`.trim() : 'Étudiant';
                        const initials = person ? `${person.firstName?.[0] || ''}${person.lastName?.[0] || ''}`.toUpperCase() : 'ET';
                        const lastVisited = visitsMap[id];
                        return (
                          <li key={id} className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-3">
                                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${isLeader ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-300' : 'bg-emerald-100 text-emerald-800'}`}>
                                  {initials}
                                </span>
                                <div className="min-w-0">
                                  <p className="flex items-center gap-1.5 truncate text-sm font-bold text-slate-900">
                                    {name}
                                    {isLeader && <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"><Crown className="h-2.5 w-2.5" /> Leader</span>}
                                  </p>
                                  <p className="truncate text-xs text-slate-500">{person?.email || ''}</p>
                                </div>
                              </div>
                              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${lastVisited ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                                {lastVisited ? 'Actif' : 'Jamais'}
                              </span>
                            </div>
                            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                              <Clock3 className="h-3.5 w-3.5 shrink-0" />
                              Dernière visite : <span className="font-semibold text-slate-700">{exactDate(lastVisited)}</span>
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <CheckCircle2 className="h-4 w-4 text-emerald-700" /> Étapes du projet
                      </h3>
                      <span className="text-[11px] font-medium text-slate-400">Cliquez pour changer l’état</span>
                    </div>
                    {milestones.length ? (
                      <ol className="mt-3 space-y-2">
                        {milestones.map((milestone, index) => {
                          const status = entry.milestoneProgress?.[milestone.id] || 'NOT_STARTED';
                          const busy = updatingKey === `${entry.key}:${milestone.id}`;
                          return (
                            <li key={milestone.id}>
                              <button
                                type="button"
                                disabled={busy || !entry.teamId}
                                onClick={() => cycleMilestone(entry, milestone)}
                                className={`flex w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition disabled:opacity-60 ${stateStyle[status] || stateStyle.NOT_STARTED}`}
                              >
                                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/90 text-xs font-bold shadow-sm">
                                  {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                                    : status === 'COMPLETED' ? <Check className="h-4 w-4 text-emerald-600" />
                                      : status === 'IN_PROGRESS' ? <Clock3 className="h-3.5 w-3.5 text-amber-600" />
                                        : <Circle className="h-3.5 w-3.5 text-slate-400" />}
                                </span>
                                <span className="min-w-0 flex-1 text-sm font-semibold">{index + 1}. {milestone.title}</span>
                                <span className="shrink-0 rounded-full bg-white/75 px-2.5 py-0.5 text-[11px] font-bold">{stateLabel[status] || stateLabel.NOT_STARTED}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ol>
                    ) : (
                      <p className="mt-3 rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500">
                        Aucun jalon défini pour ce projet. Modifiez le projet pour en ajouter.
                      </p>
                    )}
                  </div>
                </div>

                {/* Tâches & mini-tâches */}
                <div className="border-t border-slate-100 p-5 sm:p-6">
                  <TeamTaskProgress tasks={entry.taskProgress} planned={project.tasks || []} />
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
      <p className="text-center text-[11px] text-slate-400">Mise à jour automatique toutes les 20 secondes.</p>
    </motion.section>
  );
};

function MetricCard({ label, value, sub, highlight = false }) {
  return (
    <div className={`rounded-2xl px-4 py-3 backdrop-blur ${highlight ? 'bg-white/20 ring-1 ring-white/30' : 'bg-white/10 ring-1 ring-white/10'}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-100/80">{label}</p>
      <p className="mt-1 text-2xl font-bold leading-none text-white">{value}</p>
      {sub && <p className="mt-1 text-[11px] text-emerald-100/75">{sub}</p>}
    </div>
  );
}

export default ProjectTrackingPanel;
