import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Activity, ArrowRight, BookOpen, CalendarDays, CheckCircle2, ChevronRight,
  ClipboardList, Crown, FolderKanban, LayoutDashboard, ListChecks,
  MessageSquare, Plus, Search, Send, Sparkles, Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import { ProjectsPanel } from '../components/ProjectsPanel';
import { ApplicationsPanel } from '../components/ApplicationsPanel';
import { ProjectTrackingPanel } from '../components/ProjectTrackingPanel';
import { ModuleContentPanel } from '../components/ModuleContentPanel';
import ProfessorMessaging from '../components/ProfessorMessaging';
import AcademicFilterBar from '../components/AcademicFilterBar';
import { fetchConversationsSummary, fetchDirectSummaries } from '../services/chatService';
import {
  hasActiveAcademicFilter,
  norm,
  projectAcademicTags,
  projectMatchesAcademic,
  studentMatchesAcademic,
  teamMatchesAcademic,
  uniqueSorted,
} from '../utils/academicFilter';
import api from '../api/client';

const NAV_ITEMS = [
  { id: 'overview', label: 'Vue d’ensemble', Icon: LayoutDashboard },
  { id: 'projects', label: 'Mes projets', Icon: FolderKanban },
  { id: 'applications', label: 'Candidatures', Icon: ClipboardList },
  { id: 'students', label: 'Étudiants', Icon: Users },
  { id: 'messaging', label: 'Messagerie', Icon: MessageSquare },
  { id: 'teaching', label: 'Cours & TP', Icon: BookOpen },
];

const STATUS = {
  DRAFT: { label: 'Brouillon', tone: 'bg-slate-100 text-slate-600 ring-slate-200', dot: 'bg-slate-400' },
  PUBLISHED: { label: 'Publié', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  ASSIGNED: { label: 'Attribué', tone: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' },
  COMPLETED: { label: 'Terminé', tone: 'bg-green-100 text-green-800 ring-green-200', dot: 'bg-green-600' },
  ARCHIVED: { label: 'Archivé', tone: 'bg-slate-100 text-slate-500 ring-slate-200', dot: 'bg-slate-400' },
};

const dateLabel = (value, options = { day: 'numeric', month: 'short' }) =>
  value ? new Date(value).toLocaleDateString('fr-FR', options) : 'Sans échéance';

const exactDateLabel = (value) => (value
  ? new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
  : 'Aucune visite enregistrée');

const campusLabel = (value) => {
  if (!value || value === 'ALL') return 'Tous campus';
  return String(value).replaceAll('_', ' ');
};

const computeTeamProgress = (team, project, app) => {
  const milestones = project?.milestones || [];
  const mergedMilestones = { ...(app?.milestoneProgress || {}), ...(team?.milestoneProgress || {}) };
  const doneMilestones = milestones.filter((m) => mergedMilestones[m.id] === 'COMPLETED').length;
  const milestonePct = milestones.length ? Math.round((doneMilestones / milestones.length) * 100) : null;

  const minis = (team?.taskProgress || []).flatMap((t) => t.miniTasks || []);
  const doneMinis = minis.filter((m) => m.status === 'FINI').length;
  const doingMinis = minis.filter((m) => m.status === 'EN_COURS').length;
  const taskPct = minis.length ? Math.round((doneMinis / minis.length) * 100) : null;

  const overall = milestonePct !== null && taskPct !== null
    ? Math.round((milestonePct + taskPct) / 2)
    : milestonePct !== null ? milestonePct : (taskPct ?? 0);

  return {
    milestonesTotal: milestones.length,
    milestonesDone: doneMilestones,
    milestonePct,
    minisTotal: minis.length,
    minisDone: doneMinis,
    minisDoing: doingMinis,
    taskPct,
    tasksAssigned: (team?.taskProgress || []).length,
    overall,
  };
};

export const ProfDashboardPage = () => {
  const { user } = useAuth();
  const reduced = useReducedMotion();
  const [section, setSection] = useState('overview');
  const [projects, setProjects] = useState([]);
  const [teamsByProject, setTeamsByProject] = useState({}); // projectId -> ProjectTeamDto[]
  const [visitsByProject, setVisitsByProject] = useState({}); // projectId -> { studentId: iso }
  const [campusStudents, setCampusStudents] = useState([]);
  const [projectApplications, setProjectApplications] = useState([]);
  const [chatSummaries, setChatSummaries] = useState([]);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [studentSearch, setStudentSearch] = useState('');
  const [academicFilter, setAcademicFilter] = useState({ niveau: '', filiere: '', groupe: '' });
  const [applicationStats, setApplicationStats] = useState({ total: 0, pending: 0 });
  const [projectsVersion, setProjectsVersion] = useState(0);
  const [trackingProject, setTrackingProject] = useState(null);
  const [messagingTarget, setMessagingTarget] = useState({ projectId: null, teamId: null, broadcast: false });
  const [loadError, setLoadError] = useState(false);

  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Professeur';
  const campus = campusLabel(user?.campus);
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const refreshProjects = useCallback(async () => {
    try {
      const { data } = await api.get('/projects/mine');
      setProjects((previous) => (JSON.stringify(previous) === JSON.stringify(data) ? previous : data));
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    refreshProjects();
  }, [projectsVersion, refreshProjects]);

  // Charge en parallèle : équipes (student_db), candidatures (prof_db), visites (prof_db) et résumés chat (chat_db)
  const loadRelated = useCallback(async (projectList) => {
    if (!projectList.length) {
      setTeamsByProject({});
      setVisitsByProject({});
      setProjectApplications([]);
      setApplicationStats({ total: 0, pending: 0 });
      setChatSummaries([]);
      return;
    }

    const [teamResults, appResults, visitResults, summaryRes, directRes] = await Promise.all([
      Promise.all(projectList.map((p) => api.get(`/students/projects/${p.id}/teams`).then((r) => [p.id, r.data || []]).catch(() => [p.id, []]))),
      Promise.all(projectList.map((p) => api.get(`/projects/${p.id}/applications`).then((r) => r.data || []).catch(() => []))),
      Promise.all(projectList.map((p) => api.get(`/projects/${p.id}/visits`).then((r) => [p.id, r.data || []]).catch(() => [p.id, []]))),
      fetchConversationsSummary(projectList.map((p) => p.id)).catch(() => []),
      fetchDirectSummaries().catch(() => []),
    ]);

    setTeamsByProject(Object.fromEntries(teamResults));

    const vMap = {};
    visitResults.forEach(([projectId, list]) => {
      const byStudent = {};
      list.forEach((v) => { byStudent[v.studentId] = v.lastVisitedAt; });
      vMap[projectId] = byStudent;
    });
    setVisitsByProject(vMap);

    const allApps = appResults.flatMap((data, idx) => data.map((application) => ({ application, project: projectList[idx] })));
    setProjectApplications(allApps);
    setApplicationStats({
      total: allApps.length,
      pending: allApps.filter(({ application }) => application.status === 'PENDING').length,
    });
    const combinedSummaries = [...(summaryRes || []), ...(directRes || [])]
      .sort((a, b) => new Date(b.lastMessage?.createdAt || 0) - new Date(a.lastMessage?.createdAt || 0));
    setChatSummaries(combinedSummaries);
  }, []);

  useEffect(() => {
    loadRelated(projects);
  }, [projects, loadRelated]);

  // Rafraîchissement automatique en arrière-plan
  useEffect(() => {
    const timer = window.setInterval(() => {
      refreshProjects();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [refreshProjects]);

  useEffect(() => {
    let active = true;
    api.get('/users/students/campus')
      .then(({ data }) => { if (active) setCampusStudents(data || []); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, []);

  // Calcule le nombre de messages non lus même hors de l'onglet Messagerie
  useEffect(() => {
    try {
      const seen = JSON.parse(localStorage.getItem(`smartcollab:prof-chat-seen:${user?.id || 'anon'}`) || '{}') || {};
      const count = (chatSummaries || []).filter((s) => {
        const last = s.lastMessage;
        if (!last || last.senderId === user?.id) return false;
        const key = `${s.projectId}:${s.teamId}`;
        return !seen[key] || new Date(last.createdAt) > new Date(seen[key]);
      }).length;
      setUnreadMessages(count);
    } catch { /* ignore */ }
  }, [chatSummaries, user?.id]);

  // Synthèse enrichie par projet (équipes réelles de student_db + candidatures approuvées de prof_db)
  const enrichedProjects = useMemo(() => projects.map((project) => {
    const teams = teamsByProject[project.id] || [];
    const approvedApps = projectApplications
      .filter((r) => r.project.id === project.id && r.application.status === 'APPROVED')
      .map((r) => r.application);

    const matchedAppIds = new Set();
    const teamCards = teams.map((team) => {
      const app = approvedApps.find((a) =>
        (a.teamName && team.name && a.teamName.toLowerCase() === team.name.toLowerCase())
        || (a.memberIds || []).some((id) => (team.memberIds || []).includes(id)));
      if (app) matchedAppIds.add(app.id);
      return { team, app, progress: computeTeamProgress(team, project, app) };
    });

    const extraApps = approvedApps.filter((a) => !matchedAppIds.has(a.id)).map((app) => ({
      team: {
        id: null,
        name: app.teamName || app.applicantName || 'Équipe',
        leaderId: app.applicantId,
        memberIds: app.memberIds?.length ? app.memberIds : [app.applicantId],
        taskProgress: [],
        milestoneProgress: app.milestoneProgress || {},
      },
      app,
      progress: computeTeamProgress(null, project, app),
    }));

    const allTeams = [...teamCards, ...extraApps];
    const studentIds = new Set(allTeams.flatMap(({ team }) => team.memberIds || []));
    const minisTotal = allTeams.reduce((s, x) => s + x.progress.minisTotal, 0);
    const minisDone = allTeams.reduce((s, x) => s + x.progress.minisDone, 0);
    const minisDoing = allTeams.reduce((s, x) => s + x.progress.minisDoing, 0);
    const milestonesTotal = allTeams.reduce((s, x) => s + x.progress.milestonesTotal, 0);
    const milestonesDone = allTeams.reduce((s, x) => s + x.progress.milestonesDone, 0);
    const overall = allTeams.length
      ? Math.round(allTeams.reduce((s, x) => s + x.progress.overall, 0) / allTeams.length)
      : 0;
    const isActive = allTeams.length > 0 || ['ASSIGNED', 'COMPLETED'].includes(project.status);

    return {
      project,
      teams: allTeams,
      teamCount: allTeams.length,
      studentCount: studentIds.size,
      minisTotal,
      minisDone,
      minisDoing,
      milestonesTotal,
      milestonesDone,
      overall,
      isActive,
    };
  }), [projects, teamsByProject, projectApplications]);

  const studentsById = useMemo(
    () => Object.fromEntries(campusStudents.map((s) => [s.id, s])),
    [campusStudents],
  );

  // Options en cascade : Année (niveau) → Filière → Groupe
  // Alimentées par : enseignements du prof, étudiants du campus, équipes et public cible des projets.
  const academicOptions = useMemo(() => {
    const niveaux = [];
    const filieres = [];
    const groupes = [];

    const addFromAssignment = (a) => {
      if (a?.niveau) niveaux.push(a.niveau);
      if (!academicFilter.niveau || norm(a?.niveau) === norm(academicFilter.niveau)) {
        (a?.groupes || []).forEach((g) => groupes.push(g));
      }
    };
    (user?.enseignements || []).forEach(addFromAssignment);

    campusStudents.forEach((s) => {
      if (s.niveau) niveaux.push(s.niveau);
      if (!academicFilter.niveau || norm(s.niveau) === norm(academicFilter.niveau)) {
        if (s.filiere) filieres.push(s.filiere);
        if (!academicFilter.filiere || norm(s.filiere) === norm(academicFilter.filiere)) {
          if (s.groupe) groupes.push(s.groupe);
        }
      }
    });

    projects.forEach((p) => {
      if (p.targetNiveau) niveaux.push(p.targetNiveau);
      if (!academicFilter.niveau || norm(p.targetNiveau) === norm(academicFilter.niveau)) {
        if (p.targetFiliere) filieres.push(p.targetFiliere);
        if (!academicFilter.filiere || norm(p.targetFiliere) === norm(academicFilter.filiere)) {
          if (p.targetGroupe) groupes.push(p.targetGroupe);
        }
      }
      (teamsByProject[p.id] || []).forEach((team) => {
        if (team.niveau) niveaux.push(team.niveau);
        if (!academicFilter.niveau || norm(team.niveau) === norm(academicFilter.niveau)) {
          if (team.groupe) groupes.push(team.groupe);
        }
      });
    });

    // Options complètes (sans cascade) pour les suggestions du formulaire projet
    const allNiveaux = uniqueSorted([
      ...(user?.enseignements || []).map((a) => a?.niveau),
      ...campusStudents.map((s) => s.niveau),
      ...projects.map((p) => p.targetNiveau),
    ]);
    const allFilieres = uniqueSorted([
      ...campusStudents.map((s) => s.filiere),
      ...projects.map((p) => p.targetFiliere),
    ]);
    const allGroupes = uniqueSorted([
      ...(user?.enseignements || []).flatMap((a) => a?.groupes || []),
      ...campusStudents.map((s) => s.groupe),
      ...projects.map((p) => p.targetGroupe),
    ]);

    return {
      niveaux: uniqueSorted(niveaux),
      filieres: uniqueSorted(filieres),
      groupes: uniqueSorted(groupes),
      allNiveaux,
      allFilieres,
      allGroupes,
    };
  }, [user?.enseignements, campusStudents, projects, teamsByProject, academicFilter.niveau, academicFilter.filiere]);

  const filterActive = hasActiveAcademicFilter(academicFilter);

  const visibleEnrichedProjects = useMemo(() => {
    if (!filterActive) return enrichedProjects;
    return enrichedProjects
      .map((row) => {
        const matchingTeams = row.teams.filter(({ team }) => teamMatchesAcademic(team, academicFilter, studentsById));
        const projectMatches = projectMatchesAcademic(
          row.project,
          row.teams.map((x) => x.team),
          academicFilter,
          studentsById,
        );
        if (!projectMatches) return null;
        return {
          ...row,
          teams: matchingTeams.length ? matchingTeams : row.teams,
          teamCount: matchingTeams.length ? matchingTeams.length : row.teamCount,
          studentCount: matchingTeams.length
            ? new Set(matchingTeams.flatMap(({ team }) => team.memberIds || [])).size
            : row.studentCount,
        };
      })
      .filter(Boolean);
  }, [enrichedProjects, filterActive, academicFilter, studentsById]);

  const visibleProjects = useMemo(
    () => visibleEnrichedProjects.map((row) => row.project),
    [visibleEnrichedProjects],
  );

  const activeProjects = useMemo(
    () => visibleEnrichedProjects.filter((row) => row.isActive),
    [visibleEnrichedProjects],
  );

  const totalTeams = useMemo(
    () => visibleEnrichedProjects.reduce((sum, row) => sum + row.teamCount, 0),
    [visibleEnrichedProjects],
  );

  const totalTrackedStudents = useMemo(() => {
    const ids = new Set();
    visibleEnrichedProjects.forEach((row) => row.teams.forEach(({ team }) => (team.memberIds || []).forEach((id) => ids.add(id))));
    return ids.size;
  }, [visibleEnrichedProjects]);

  const upcoming = useMemo(() => visibleProjects
    .filter((p) => p.submissionDeadline && new Date(p.submissionDeadline) >= new Date())
    .sort((a, b) => new Date(a.submissionDeadline) - new Date(b.submissionDeadline))
    .slice(0, 3), [visibleProjects]);

  const recentProjects = useMemo(
    () => [...visibleEnrichedProjects]
      .sort((a, b) => new Date(b.project.updatedAt || b.project.createdAt || 0) - new Date(a.project.updatedAt || a.project.createdAt || 0))
      .slice(0, 6),
    [visibleEnrichedProjects],
  );

  const filteredCampusStudents = useMemo(
    () => campusStudents.filter((student) => studentMatchesAcademic(student, academicFilter)),
    [campusStudents, academicFilter],
  );

  // Étudiants du campus liés à TOUS leurs projets (student_db.project_teams + project_applications)
  const campusStudentRows = useMemo(() => filteredCampusStudents
    .map((student) => {
      const joined = [];
      const seenProjects = new Set();
      enrichedProjects.forEach(({ project, teams }) => {
        teams.forEach(({ team, progress }) => {
          if ((team.memberIds || []).includes(student.id) && !seenProjects.has(project.id)) {
            seenProjects.add(project.id);
            joined.push({
              project,
              teamName: team.name,
              teamId: team.id,
              isLeader: String(team.leaderId) === String(student.id),
              progress: progress.overall,
              minisDone: progress.minisDone,
              minisTotal: progress.minisTotal,
            });
          }
        });
      });

      const visitDates = [];
      Object.values(visitsByProject).forEach((map) => {
        if (map[student.id]) visitDates.push(map[student.id]);
      });
      projectApplications.forEach(({ application }) => {
        if (application.memberLastVisitedAt?.[student.id]) visitDates.push(application.memberLastVisitedAt[student.id]);
      });
      const lastVisit = visitDates.sort((a, b) => new Date(b) - new Date(a))[0] || null;

      return { ...student, joinedProjects: joined, lastVisit };
    })
    .filter((student) => `${student.firstName} ${student.lastName} ${student.email} ${student.groupe || ''} ${student.filiere || ''} ${student.matricule || ''}`
      .toLowerCase().includes(studentSearch.trim().toLowerCase())),
  [filteredCampusStudents, enrichedProjects, visitsByProject, projectApplications, studentSearch]);

  const recentActivity = useMemo(() => {
    const visits = campusStudentRows
      .filter((s) => s.lastVisit)
      .sort((a, b) => new Date(b.lastVisit) - new Date(a.lastVisit))
      .slice(0, 5);
    return visits;
  }, [campusStudentRows]);

  const stats = useMemo(() => ({
    total: visibleProjects.length,
    published: visibleProjects.filter((p) => p.status === 'PUBLISHED').length,
    active: activeProjects.length,
  }), [visibleProjects, activeProjects]);

  const resetHome = () => {
    setSection('overview');
    setTrackingProject(null);
  };
  const openTracking = (project) => {
    setTrackingProject(project);
    setSection('projects');
  };
  const selectSection = (id) => {
    setSection(id);
    setTrackingProject(null);
    if (id !== 'messaging') setMessagingTarget({ projectId: null, teamId: null, broadcast: false });
  };
  const openProjectMessages = (projectId = null, teamId = null) => {
    setMessagingTarget({ projectId, teamId, broadcast: false });
    setTrackingProject(null);
    setSection('messaging');
  };
  const openBroadcast = () => {
    setMessagingTarget({ projectId: null, teamId: null, broadcast: true });
    setTrackingProject(null);
    setSection('messaging');
  };

  const metrics = [
    { label: 'Projets créés', value: stats.total, note: `${stats.published} publié${stats.published > 1 ? 's' : ''}`, Icon: FolderKanban, tone: 'from-slate-600 to-slate-800', soft: 'bg-slate-100 text-slate-700' },
    { label: 'Projets actifs', value: stats.active, note: `${totalTeams} équipe${totalTeams > 1 ? 's' : ''} formée${totalTeams > 1 ? 's' : ''}`, Icon: Activity, tone: 'from-emerald-500 to-teal-600', soft: 'bg-emerald-50 text-emerald-700' },
    { label: 'Étudiants suivis', value: totalTrackedStudents, note: `Sur ${filteredCampusStudents.length} filtrés`, Icon: Users, tone: 'from-teal-500 to-cyan-600', soft: 'bg-teal-50 text-teal-700' },
    { label: 'Candidatures', value: applicationStats.pending, note: 'À examiner', Icon: ClipboardList, tone: 'from-amber-500 to-orange-500', soft: 'bg-amber-50 text-amber-700' },
    { label: 'Messages non lus', value: unreadMessages, note: `${chatSummaries.length} fil${chatSummaries.length > 1 ? 's' : ''} actif${chatSummaries.length > 1 ? 's' : ''}`, Icon: MessageSquare, tone: 'from-emerald-600 to-emerald-800', soft: 'bg-emerald-50 text-emerald-800' },
  ];

  const transition = { duration: reduced ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] };

  return (
    <div className="min-h-screen bg-[#eef5f1] text-slate-900">
      <Navbar
        hideSearch
        onHome={resetHome}
        onBack={section !== 'overview' || trackingProject ? resetHome : undefined}
        notificationCount={applicationStats.pending + unreadMessages}
        onNotifications={() => selectSection(unreadMessages > 0 ? 'messaging' : 'applications')}
      />

      <main className="mx-auto w-full max-w-[1520px] px-4 py-6 sm:px-6 lg:px-10">
        {/* Héro de bienvenue */}
        <motion.header
          initial={reduced ? false : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={transition}
          className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#063a26] via-[#0c5d3e] to-[#0f766e] p-6 text-white shadow-xl sm:p-8"
        >
          <motion.div
            aria-hidden="true"
            animate={reduced ? undefined : { x: [0, 24, 0], y: [0, -14, 0] }}
            transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full bg-emerald-300/20 blur-3xl"
          />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full border-[30px] border-white/5" />

          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-100 backdrop-blur">
                <Sparkles className="h-3.5 w-3.5 text-emerald-300" /> Espace Professeur · {campus}
              </p>
              <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Bonjour, Pr. {fullName}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-50/85">
                Pilotez vos projets, suivez en temps réel l’avancement de chaque équipe, ses tâches et ses étapes, et communiquez facilement avec tous vos étudiants.
              </p>
              <p className="mt-3 inline-flex items-center gap-2 text-xs font-medium capitalize text-emerald-100/80">
                <CalendarDays className="h-4 w-4 text-emerald-300" /> {today}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={openBroadcast}
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-bold text-emerald-950 shadow-lg transition hover:-translate-y-0.5 hover:bg-emerald-50"
              >
                <Send className="h-4 w-4" /> Envoyer à tous
              </button>
              <button
                type="button"
                onClick={() => openProjectMessages()}
                className="inline-flex items-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20"
              >
                <MessageSquare className="h-4 w-4" /> Messagerie
                {unreadMessages > 0 && <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">{unreadMessages}</span>}
              </button>
              <button
                type="button"
                onClick={() => selectSection('projects')}
                className="inline-flex items-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20"
              >
                <Plus className="h-4 w-4" /> Gérer projets
              </button>
            </div>
          </div>
        </motion.header>

        {/* Barre de navigation animée */}
        <nav
          className="mb-5 flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/90 p-1.5 shadow-sm backdrop-blur"
          aria-label="Navigation du tableau de bord professeur"
        >
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectSection(id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${active ? 'text-white' : 'text-slate-600 hover:bg-emerald-50/70 hover:text-emerald-900'}`}
              >
                {active && (
                  <motion.span
                    layoutId="prof-nav-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#0c5d3e] to-[#0f766e] shadow-md"
                  />
                )}
                <Icon className="relative z-10 h-4 w-4" />
                <span className="relative z-10">{label}</span>
                {id === 'projects' && stats.total > 0 && (
                  <span className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                    {stats.total}
                  </span>
                )}
                {id === 'applications' && applicationStats.pending > 0 && (
                  <span className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${active ? 'bg-amber-300 text-slate-950' : 'bg-amber-100 text-amber-800'}`}>
                    {applicationStats.pending}
                  </span>
                )}
                {id === 'messaging' && unreadMessages > 0 && (
                  <span className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${active ? 'bg-amber-300 text-slate-950' : 'bg-emerald-100 text-emerald-800'}`}>
                    {unreadMessages}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {!trackingProject && section !== 'teaching' && (
          <AcademicFilterBar
            filter={academicFilter}
            onChange={setAcademicFilter}
            niveauOptions={academicOptions.niveaux}
            filiereOptions={academicOptions.filieres}
            groupeOptions={academicOptions.groupes}
            counts={{
              projects: visibleProjects.length,
              teams: totalTeams,
              students: filteredCampusStudents.length,
            }}
          />
        )}

        <AnimatePresence mode="wait">
          {section === 'overview' && (
            <motion.div key="overview" initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={transition} className="space-y-6">
              {/* Indicateurs KPI */}
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" aria-label="Indicateurs du professeur">
                {metrics.map(({ label, value, note, Icon, soft }, i) => (
                  <motion.article
                    key={label}
                    initial={reduced ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: i * 0.05 }}
                    className="group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md sm:p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${soft}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="truncate text-[11px] font-semibold text-slate-400">{note}</span>
                    </div>
                    <p className="mt-3 text-3xl font-bold tracking-tight text-slate-950">{value}</p>
                    <p className="mt-1 text-xs font-semibold text-slate-500">{label}</p>
                  </motion.article>
                ))}
              </section>

              {loadError && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  Impossible de charger certaines données pour le moment. Réessayez dans quelques instants.
                </p>
              )}

              {/* Projets attribués / choisis par les étudiants */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-slate-950">Projets attribués & équipes actives</h2>
                    <p className="mt-1 text-sm text-slate-500">Tous les projets sélectionnés par vos étudiants avec tâches, étapes et état d’avancement en direct.</p>
                  </div>
                  <button type="button" onClick={() => selectSection('projects')} className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 ring-1 ring-slate-200 transition hover:bg-emerald-50">
                    Voir tous les projets <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {activeProjects.length ? (
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {activeProjects.map((row, idx) => {
                      const { project, teams, teamCount, studentCount, minisDone, minisTotal, milestonesDone, milestonesTotal, overall } = row;
                      const st = STATUS[project.status] || STATUS.PUBLISHED;
                      const firstLeader = teams[0]?.team ? [teams[0].team.leaderFirstName, teams[0].team.leaderLastName].filter(Boolean).join(' ') : '';
                      return (
                        <motion.article
                          key={project.id}
                          initial={reduced ? false : { opacity: 0, y: 16 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.35, delay: idx * 0.06 }}
                          className="flex flex-col justify-between rounded-3xl border border-emerald-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${teamCount > 0 ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : st.tone}`}>
                                <i className={`h-1.5 w-1.5 rounded-full ${teamCount > 0 ? 'bg-emerald-500' : st.dot}`} />
                                {teamCount > 0 ? `${teamCount} équipe${teamCount > 1 ? 's' : ''} active${teamCount > 1 ? 's' : ''}` : st.label}
                              </span>
                              <span className="text-lg font-extrabold text-emerald-700">{overall}%</span>
                            </div>

                            <h3 className="mt-3 text-base font-bold text-slate-950">{project.title}</h3>
                            {(() => {
                              const tags = projectAcademicTags(project, teams.map((t) => t.team), studentsById);
                              const chips = [...tags.niveaux.slice(0, 1), ...tags.filieres.slice(0, 1), ...tags.groupes.slice(0, 2)];
                              return chips.length > 0 ? (
                                <div className="mt-2 flex flex-wrap gap-1">
                                  {chips.map((chip) => (
                                    <span key={chip} className="rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800 ring-1 ring-teal-100">
                                      {chip}
                                    </span>
                                  ))}
                                </div>
                              ) : null;
                            })()}
                            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500">
                              <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-emerald-600" /> {studentCount} étudiant{studentCount > 1 ? 's' : ''}</span>
                              {firstLeader && <span className="inline-flex items-center gap-1"><Crown className="h-3.5 w-3.5 text-amber-500" /> {firstLeader}</span>}
                            </p>

                            {/* Noms des équipes */}
                            {teams.length > 0 && (
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                {teams.slice(0, 3).map(({ team }) => (
                                  <span key={team.id || team.name} className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700">
                                    {team.name}
                                  </span>
                                ))}
                                {teams.length > 3 && <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-500">+{teams.length - 3}</span>}
                              </div>
                            )}

                            {/* Progress bars */}
                            <div className="mt-4 space-y-2.5">
                              <div>
                                <div className="mb-1 flex justify-between text-[11px] font-semibold">
                                  <span className="flex items-center gap-1 text-slate-500"><CheckCircle2 className="h-3 w-3 text-emerald-600" /> Étapes</span>
                                  <span className="text-slate-800">{milestonesTotal ? `${milestonesDone}/${milestonesTotal}` : '—'}</span>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                                  <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${milestonesTotal ? Math.round((milestonesDone / milestonesTotal) * 100) : 0}%` }} />
                                </div>
                              </div>
                              <div>
                                <div className="mb-1 flex justify-between text-[11px] font-semibold">
                                  <span className="flex items-center gap-1 text-slate-500"><ListChecks className="h-3 w-3 text-teal-600" /> Mini-tâches</span>
                                  <span className="text-slate-800">{minisTotal ? `${minisDone}/${minisTotal}` : 'Non saisies'}</span>
                                </div>
                                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                                  <div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${minisTotal ? Math.round((minisDone / minisTotal) * 100) : 0}%` }} />
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="mt-5 flex gap-2 border-t border-slate-100 pt-3.5">
                            <button
                              type="button"
                              onClick={() => openTracking(project)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
                            >
                              <Activity className="h-3.5 w-3.5" /> Suivi détaillé
                            </button>
                            <button
                              type="button"
                              onClick={() => openProjectMessages(project.id, teams[0]?.team?.id || null)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50"
                            >
                              <MessageSquare className="h-3.5 w-3.5" /> Discussion
                            </button>
                          </div>
                        </motion.article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
                    <FolderKanban className="mx-auto h-10 w-10 text-slate-300" />
                    <p className="mt-3 text-sm font-bold text-slate-800">Aucun projet attribué pour le moment</p>
                    <p className="mt-1 text-xs text-slate-500">Dès qu’un groupe d’étudiants choisit l’un de vos projets, sa carte apparaît automatiquement ici.</p>
                  </div>
                )}
              </section>

              {/* Projets récents + Activité */}
              <section className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,0.85fr)]">
                <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div>
                      <h2 className="font-bold text-slate-950">Tous vos projets récents</h2>
                      <p className="mt-0.5 text-xs text-slate-500">Accès direct au suivi complet ou aux discussions d’équipes.</p>
                    </div>
                    <button type="button" onClick={() => selectSection('projects')} className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-50">
                      Gérer <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {recentProjects.length ? (
                    <ul className="divide-y divide-slate-100">
                      {recentProjects.map(({ project, teamCount, studentCount, overall }) => {
                        const status = STATUS[project.status] || STATUS.DRAFT;
                        return (
                          <li key={project.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition hover:bg-emerald-50/40">
                            <button type="button" onClick={() => openTracking(project)} className="min-w-0 flex-1 text-left">
                              <span className="block truncate text-sm font-bold text-slate-900 hover:text-emerald-800">{project.title}</span>
                              <span className="mt-0.5 block text-xs text-slate-500">
                                {project.academicYear || 'Année non définie'} · {teamCount} équipe{teamCount > 1 ? 's' : ''} · {studentCount} étudiant{studentCount > 1 ? 's' : ''} · {project.milestones?.length || 0} étapes
                              </span>
                            </button>
                            <div className="flex min-w-28 items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                                <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${overall}%` }} />
                              </div>
                              <span className="w-8 text-right text-[11px] font-bold text-slate-600">{overall}%</span>
                            </div>
                            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${status.tone}`}>
                              <i className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />{status.label}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="px-6 py-12 text-center">
                      <FolderKanban className="mx-auto h-8 w-8 text-slate-300" />
                      <p className="mt-3 text-sm font-semibold text-slate-700">Aucun projet pour le moment</p>
                      <button type="button" onClick={() => selectSection('projects')} className="mt-4 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">
                        Créer mon premier projet
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  {/* Dernière activité (visites réelles) */}
                  <article className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <div className="flex items-start justify-between">
                      <div>
                        <h2 className="text-sm font-bold text-slate-950">Dernières visites</h2>
                        <p className="mt-0.5 text-xs text-slate-500">Activité des étudiants sur vos projets.</p>
                      </div>
                      <button type="button" onClick={() => selectSection('students')} className="text-xs font-bold text-emerald-700 hover:underline">Voir tout</button>
                    </div>
                    {recentActivity.length ? (
                      <ul className="mt-4 space-y-3">
                        {recentActivity.map((student) => (
                          <li key={student.id} className="flex items-start gap-3">
                            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500 ring-4 ring-emerald-50" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-slate-900">{student.firstName} {student.lastName}</p>
                              <p className="truncate text-[11px] text-slate-500">{student.joinedProjects[0]?.project.title || 'Projet consulté'}</p>
                              <p className="mt-0.5 text-[10px] text-slate-400">{exactDateLabel(student.lastVisit)}</p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-4 text-xs text-slate-400">Aucune visite récente enregistrée.</p>
                    )}
                  </article>

                  {/* Messages récents */}
                  <article className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-950">Messagerie récente</h2>
                      <button type="button" onClick={() => openProjectMessages()} className="text-xs font-bold text-emerald-700 hover:underline">Ouvrir</button>
                    </div>
                    {chatSummaries.length ? (
                      <ul className="mt-3 space-y-2.5">
                        {chatSummaries.slice(0, 3).map((s) => (
                          <li key={`${s.projectId}:${s.teamId}`}>
                            <button
                              type="button"
                              onClick={() => openProjectMessages(s.lastMessage?.channel === 'DIRECT' ? null : s.projectId, s.lastMessage?.channel === 'DIRECT' ? null : s.teamId)}
                              className="w-full rounded-xl bg-slate-50 p-2.5 text-left transition hover:bg-emerald-50"
                            >
                              <p className="truncate text-xs font-bold text-slate-800">{s.lastMessage?.senderFirstName || 'Étudiant'} {s.lastMessage?.senderLastName || ''}</p>
                              <p className="mt-0.5 truncate text-[11px] text-slate-500">{s.lastMessage?.content || s.lastMessage?.attachment?.name || 'Nouveau message'}</p>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-3 text-xs text-slate-400">Aucun message reçu pour le moment.</p>
                    )}
                  </article>

                  {/* Prochaine échéance */}
                  <article className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-emerald-700" />
                      <h2 className="text-sm font-bold text-slate-950">Prochaine échéance</h2>
                    </div>
                    {upcoming[0] ? (
                      <div className="mt-3">
                        <p className="text-sm font-bold text-slate-900">{upcoming[0].title}</p>
                        <p className="mt-1 text-xs font-medium text-emerald-700">{dateLabel(upcoming[0].submissionDeadline, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-slate-400">Aucune échéance à venir.</p>
                    )}
                  </article>
                </div>
              </section>
            </motion.div>
          )}

          {section === 'projects' && (
            <motion.section key="projects" initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={transition} className="space-y-4">
              {trackingProject ? (
                <ProjectTrackingPanel
                  project={trackingProject}
                  onMessages={openProjectMessages}
                  onBack={() => setTrackingProject(null)}
                  onProjectUpdated={async () => {
                    const { data } = await api.get('/projects/mine');
                    setProjects(data);
                    setTrackingProject(data.find((item) => item.id === trackingProject.id) || null);
                  }}
                />
              ) : (
                <>
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2 className="text-2xl font-bold tracking-tight text-slate-950">Mes projets</h2>
                      <p className="mt-1 text-sm text-slate-500">Créez, modifiez, publiez et suivez vos sujets et leurs équipes.</p>
                    </div>
                    <span className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-sm">
                      {stats.total} projet{stats.total === 1 ? '' : 's'}
                    </span>
                  </div>
                  <ProjectsPanel
                    key={`projects-${projectsVersion}`}
                    onProjectsChange={setProjects}
                    onTrack={openTracking}
                    academicFilter={academicFilter}
                    teamsByProject={teamsByProject}
                    studentsById={studentsById}
                    niveauOptions={academicOptions.allNiveaux}
                    filiereOptions={academicOptions.allFilieres}
                    groupeOptions={academicOptions.allGroupes}
                  />
                </>
              )}
            </motion.section>
          )}

          {section === 'applications' && (
            <motion.div key="applications" initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={transition}>
              <ApplicationsPanel
                projects={visibleProjects}
                onStatsChange={setApplicationStats}
                onDecision={async () => {
                  try {
                    const response = await api.get('/projects/mine');
                    setProjects(response.data);
                    setProjectsVersion((v) => v + 1);
                  } catch { /* next refresh will report */ }
                }}
              />
            </motion.div>
          )}

          {section === 'students' && (
            <motion.section key="students" initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={transition} className="space-y-4">
              <header className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.15em] text-emerald-700">Campus {campus}</p>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">Étudiants & projets associés</h2>
                  <p className="mt-1 text-sm text-slate-500">Voyez en un coup d’œil quel étudiant est inscrit à quel projet et son avancement.</p>
                </div>
                <span className="rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-sm ring-1 ring-slate-200">
                  {campusStudentRows.length} étudiant{campusStudentRows.length === 1 ? '' : 's'}
                </span>
              </header>

              <label className="flex max-w-xl items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm transition focus-within:border-emerald-400">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  value={studentSearch}
                  onChange={(event) => setStudentSearch(event.target.value)}
                  placeholder="Rechercher un étudiant, groupe ou matricule…"
                  className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
                />
              </label>

              <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <div className="hidden grid-cols-[minmax(220px,1.1fr)_minmax(140px,0.65fr)_minmax(240px,1.15fr)_minmax(180px,0.8fr)] gap-4 border-b border-slate-100 bg-slate-50 px-5 py-3.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 md:grid">
                  <span>Étudiant</span>
                  <span>Classe</span>
                  <span>Projet(s) & avancement</span>
                  <span>Dernière visite</span>
                </div>
                {campusStudentRows.length ? (
                  <ul className="divide-y divide-slate-100">
                    {campusStudentRows.map((student) => (
                      <li key={student.id} className="grid gap-3 px-4 py-4 transition hover:bg-emerald-50/30 sm:px-5 md:grid-cols-[minmax(220px,1.1fr)_minmax(140px,0.65fr)_minmax(240px,1.15fr)_minmax(180px,0.8fr)] md:items-center md:gap-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">
                            {`${student.firstName?.[0] || ''}${student.lastName?.[0] || ''}`.toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-900">{student.firstName} {student.lastName}</p>
                            <p className="truncate text-xs text-slate-500">{student.email}</p>
                            <p className="mt-0.5 text-[10px] text-slate-400">{student.matricule || 'Sans matricule'}</p>
                          </div>
                        </div>
                        <div>
                          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400 md:hidden">Classe</span>
                          <p className="text-sm font-semibold text-slate-800">{student.groupe || 'Non affecté'}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{[student.niveau, student.filiere].filter(Boolean).join(' · ') || 'Niveau non précisé'}</p>
                        </div>
                        <div>
                          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400 md:hidden">Projet(s)</span>
                          {student.joinedProjects.length ? (
                            <div className="space-y-1.5">
                              {student.joinedProjects.map(({ project, teamName, isLeader, progress, minisTotal, minisDone }) => (
                                <button
                                  key={project.id}
                                  type="button"
                                  onClick={() => openTracking(project)}
                                  className="flex w-full items-center justify-between gap-2 rounded-xl bg-emerald-50/70 px-3 py-1.5 text-left transition hover:bg-emerald-100"
                                >
                                  <span className="min-w-0 flex-1">
                                    <span className="flex items-center gap-1.5 truncate text-xs font-bold text-emerald-950">
                                      {isLeader && <Crown className="h-3 w-3 shrink-0 text-amber-500" />}
                                      <span className="truncate">{project.title}</span>
                                    </span>
                                    <span className="block truncate text-[10px] text-emerald-800/80">
                                      {teamName}{minisTotal > 0 ? ` · ${minisDone}/${minisTotal} mini-tâches` : ''}
                                    </span>
                                  </span>
                                  <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-700">{progress}%</span>
                                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Aucun projet choisi</span>
                          )}
                        </div>
                        <div>
                          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400 md:hidden">Dernière visite</span>
                          <p className="text-xs font-semibold text-slate-700">{exactDateLabel(student.lastVisit)}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="px-6 py-14 text-center">
                    <Users className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-3 text-sm font-semibold text-slate-700">Aucun étudiant trouvé</p>
                  </div>
                )}
              </div>
            </motion.section>
          )}

          {section === 'messaging' && (
            <motion.div key="messaging" initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={transition}>
              <ProfessorMessaging
                projects={projects}
                academicFilter={academicFilter}
                initialProjectId={messagingTarget.projectId}
                initialTeamId={messagingTarget.teamId}
                autoOpenBroadcast={messagingTarget.broadcast}
                onBroadcastOpened={() => setMessagingTarget((prev) => ({ ...prev, broadcast: false }))}
                onOpenTracking={openTracking}
                onUnreadChange={setUnreadMessages}
              />
            </motion.div>
          )}

          {section === 'teaching' && (
            <motion.div key="teaching" initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={transition}>
              <ModuleContentPanel />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};
