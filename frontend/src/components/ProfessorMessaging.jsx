import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Activity, BookOpen, Check, CheckCheck, ChevronRight, FileText, FlaskConical,
  FolderKanban, GraduationCap, LoaderCircle, Lock, Megaphone, MessageSquare,
  Paperclip, Search, Send, Sparkles, UploadCloud, UserRound, Users, X,
} from 'lucide-react';
import api from '../api/client';
import GroupMessage from './GroupMessage';
import { broadcastAttachment, broadcastMessage, fetchConversationsSummary, fetchDirectSummaries } from '../services/chatService';
import { hasActiveAcademicFilter, studentMatchesAcademic, teamMatchesAcademic } from '../utils/academicFilter';
import { showToast } from '../lib/alerts';
import { useAuth } from '../context/AuthContext';

const teamKeyOf = (projectId, teamId) => `team:${projectId}:${teamId}`;
const rawTeamKey = (projectId, teamId) => `${projectId}:${teamId}`;
const directKeyOf = (professorId, studentId) => `direct:${professorId}:${studentId}`;
const seenStorageKey = (userId) => `smartcollab:prof-chat-seen:${userId || 'anon'}`;

const readSeenMap = (userId) => {
  try {
    return JSON.parse(localStorage.getItem(seenStorageKey(userId)) || '{}') || {};
  } catch {
    return {};
  }
};
const writeSeenMap = (userId, map) => {
  try {
    localStorage.setItem(seenStorageKey(userId), JSON.stringify(map));
  } catch { /* ignore */ }
};

const MESSAGE_TYPES = [
  { id: 'COURSE_NOTE', label: 'Note de cours', Icon: BookOpen, chip: 'bg-sky-50 text-sky-800 border-sky-200', active: 'bg-sky-600 text-white border-sky-600' },
  { id: 'TP_NOTE', label: 'TP / Exercice', Icon: FlaskConical, chip: 'bg-amber-50 text-amber-800 border-amber-200', active: 'bg-amber-500 text-white border-amber-500' },
  { id: 'ANNOUNCEMENT', label: 'Annonce', Icon: Megaphone, chip: 'bg-emerald-50 text-emerald-800 border-emerald-200', active: 'bg-emerald-700 text-white border-emerald-700' },
  { id: 'MESSAGE', label: 'Message', Icon: MessageSquare, chip: 'bg-slate-100 text-slate-700 border-slate-200', active: 'bg-slate-800 text-white border-slate-800' },
];

const TEMPLATES = [
  {
    id: 'cours',
    label: 'Support de cours',
    type: 'COURSE_NOTE',
    title: 'Nouveau support de cours',
    text: 'Bonjour à tous,\n\nVous trouverez ci-joint la note et le support de cours pour cette séance. Merci de le consulter avant notre prochain point.\n\nBon travail !',
  },
  {
    id: 'tp',
    label: 'Travaux pratiques',
    type: 'TP_NOTE',
    title: 'Énoncé du TP',
    text: 'Bonjour à tous,\n\nVoici le sujet du TP à réaliser. Merci de le préparer pour la prochaine séance.\n\nN’hésitez pas à répondre ici si vous avez des questions.',
  },
  {
    id: 'deadline',
    label: 'Rappel échéance',
    type: 'ANNOUNCEMENT',
    title: 'Rappel — date limite de rendu',
    text: 'Bonjour,\n\nPetit rappel : pensez à choisir votre projet / mettre à jour l’avancement de vos tâches, mini-tâches et jalons avant la date limite.\n\nMerci de votre sérieux.',
  },
  {
    id: 'reunion',
    label: 'Point de suivi',
    type: 'ANNOUNCEMENT',
    title: 'Organisation du point de suivi',
    text: 'Bonjour,\n\nNous ferons un point d’avancement lors de la prochaine séance. Préparez une brève démo de ce qui est déjà terminé.\n\nÀ très vite !',
  },
  {
    id: 'note',
    label: 'Remarque importante',
    type: 'MESSAGE',
    title: 'Information importante',
    text: 'Bonjour,\n\nVoici une remarque importante concernant le module et vos projets. Merci d’en prendre connaissance rapidement.',
  },
];

const timeShort = (iso) => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
};

const sizeLabel = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`);

export default function ProfessorMessaging({
  projects = [],
  academicFilter = null,
  initialProjectId = null,
  initialTeamId = null,
  autoOpenBroadcast = false,
  onBroadcastOpened,
  onOpenTracking,
  onUnreadChange,
}) {
  const { user } = useAuth();
  const reduced = useReducedMotion();
  const [sidebarTab, setSidebarTab] = useState('students'); // 'students' | 'teams'
  const [groups, setGroups] = useState([]);
  const [students, setStudents] = useState([]); // TOUS les étudiants enseignés par le professeur
  const [profiles, setProfiles] = useState({});
  const [teamSummaries, setTeamSummaries] = useState({}); // projectId:teamId -> summary
  const [directSummaries, setDirectSummaries] = useState({}); // professorId:studentId -> summary
  const [seenMap, setSeenMap] = useState(() => readSeenMap(user?.id));
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState(''); // team:p:t or direct:prof:student
  const [query, setQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [refreshKey, setRefreshKey] = useState(0);

  // Modal diffusion multiple ("Envoyer à tous")
  const [compose, setCompose] = useState(false);
  const [targetStudents, setTargetStudents] = useState([]); // UUID[]
  const [targetTeams, setTargetTeams] = useState([]); // teamKeyOf[]
  const [recipientTab, setRecipientTab] = useState('students'); // 'students' | 'teams'
  const [messageType, setMessageType] = useState('COURSE_NOTE');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [file, setFile] = useState(null);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const fileInputRef = useRef(null);

  const loadSummaries = useCallback(async (projectIds) => {
    const [teamRes, directRes] = await Promise.allSettled([
      projectIds.length ? fetchConversationsSummary(projectIds) : Promise.resolve([]),
      fetchDirectSummaries(),
    ]);
    if (teamRes.status === 'fulfilled') {
      const map = {};
      (teamRes.value || []).forEach((item) => {
        map[rawTeamKey(item.projectId, item.teamId)] = item;
      });
      setTeamSummaries(map);
    }
    if (directRes.status === 'fulfilled') {
      const map = {};
      (directRes.value || []).forEach((item) => {
        map[rawTeamKey(item.projectId, item.teamId)] = item;
      });
      setDirectSummaries(map);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    const projectIds = projects.map((p) => p.id);

    Promise.all([
      Promise.allSettled(projects.map(async (project) => {
        const { data } = await api.get(`/students/projects/${project.id}/teams`);
        return (data || []).map((team) => ({
          key: teamKeyOf(project.id, team.id),
          rawKey: rawTeamKey(project.id, team.id),
          projectId: project.id,
          teamId: team.id,
          projectTitle: project.title,
          name: team.name || 'Équipe',
          leaderId: team.leaderId,
          leaderName: [team.leaderFirstName, team.leaderLastName].filter(Boolean).join(' '),
          memberIds: team.memberIds || [],
          members: team.memberIds?.length || 0,
          groupe: team.groupe || '',
          niveau: team.niveau || '',
          campus: team.campus || '',
        }));
      })),
      api.get('/users/me/students').catch(() => api.get('/users/students/campus')).catch(() => ({ data: [] })),
      loadSummaries(projectIds),
    ]).then(async ([teamResults, studentsRes]) => {
      if (!active) return;
      const nextGroups = teamResults.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
      const nextStudents = studentsRes.data || [];
      setGroups(nextGroups);
      setStudents(nextStudents);

      if (teamResults.some((r) => r.status === 'rejected')) {
        setLoadError('Certaines équipes n’ont pas pu être chargées.');
      }

      if (initialProjectId && initialTeamId) {
        const exact = nextGroups.find((g) => String(g.projectId) === String(initialProjectId) && String(g.teamId) === String(initialTeamId));
        if (exact) {
          setSidebarTab('teams');
          setSelected(exact.key);
        }
      } else if (initialProjectId) {
        const byProject = nextGroups.find((g) => String(g.projectId) === String(initialProjectId));
        if (byProject) {
          setSidebarTab('teams');
          setSelected(byProject.key);
        }
      } else {
        setSelected((cur) => {
          if (cur && (nextGroups.some((g) => g.key === cur) || nextStudents.some((s) => directKeyOf(user?.id, s.id) === cur))) {
            return cur;
          }
          if (nextStudents.length) {
            setSidebarTab('students');
            return directKeyOf(user?.id, nextStudents[0].id);
          }
          if (nextGroups.length) {
            setSidebarTab('teams');
            return nextGroups[0].key;
          }
          return '';
        });
      }
      setLoading(false);

      const memberIds = [...new Set(nextGroups.flatMap((g) => g.memberIds))];
      if (memberIds.length) {
        const entries = await Promise.all(memberIds.map(async (id) => {
          try { return [id, (await api.get(`/users/${id}`)).data]; }
          catch { return [id, null]; }
        }));
        if (active) setProfiles(Object.fromEntries(entries));
      }
    });

    const timer = window.setInterval(() => loadSummaries(projectIds), 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [projects, initialProjectId, initialTeamId, user?.id, loadSummaries]);

  const markSeen = useCallback((seenKey, timestampIso) => {
    if (!seenKey) return;
    const stamp = timestampIso || new Date().toISOString();
    setSeenMap((prev) => {
      if (prev[seenKey] && new Date(prev[seenKey]) >= new Date(stamp)) return prev;
      const next = { ...prev, [seenKey]: stamp };
      writeSeenMap(user?.id, next);
      return next;
    });
  }, [user?.id]);

  // Quels étudiants appartiennent déjà à une équipe ?
  const studentTeamsMap = useMemo(() => {
    const map = {};
    groups.forEach((g) => {
      g.memberIds.forEach((id) => {
        if (!map[id]) map[id] = [];
        map[id].push(g);
      });
    });
    return map;
  }, [groups]);

  // Comptage non lus (équipes + directs)
  const unreadInfo = useMemo(() => {
    const teamUnread = {};
    const directUnread = {};
    groups.forEach((g) => {
      const last = teamSummaries[g.rawKey]?.lastMessage;
      if (!last || last.senderId === user?.id) { teamUnread[g.key] = false; return; }
      const seenAt = seenMap[g.rawKey];
      teamUnread[g.key] = !seenAt || new Date(last.createdAt) > new Date(seenAt);
    });
    students.forEach((s) => {
      const rk = rawTeamKey(user?.id, s.id);
      const dk = directKeyOf(user?.id, s.id);
      const last = directSummaries[rk]?.lastMessage;
      if (!last || last.senderId === user?.id) { directUnread[dk] = false; return; }
      const seenAt = seenMap[rk];
      directUnread[dk] = !seenAt || new Date(last.createdAt) > new Date(seenAt);
    });
    const teamsCount = Object.values(teamUnread).filter(Boolean).length;
    const studentsCount = Object.values(directUnread).filter(Boolean).length;
    return { teamUnread, directUnread, teamsCount, studentsCount, total: teamsCount + studentsCount };
  }, [groups, students, teamSummaries, directSummaries, seenMap, user?.id]);

  useEffect(() => { onUnreadChange?.(unreadInfo.total); }, [unreadInfo.total, onUnreadChange]);

  // Marquer la conversation active comme lue
  useEffect(() => {
    if (!selected) return;
    if (selected.startsWith('team:')) {
      const group = groups.find((g) => g.key === selected);
      if (group) markSeen(group.rawKey, teamSummaries[group.rawKey]?.lastMessage?.createdAt);
    } else if (selected.startsWith('direct:')) {
      const studentId = selected.split(':')[2];
      const rk = rawTeamKey(user?.id, studentId);
      markSeen(rk, directSummaries[rk]?.lastMessage?.createdAt);
    }
  }, [selected, groups, teamSummaries, directSummaries, markSeen, user?.id]);

  const currentTeam = selected.startsWith('team:') ? groups.find((g) => g.key === selected) : null;
  const currentStudent = selected.startsWith('direct:')
    ? students.find((s) => directKeyOf(user?.id, s.id) === selected)
    : null;
  const activeProject = currentTeam ? projects.find((p) => p.id === currentTeam.projectId) : null;

  const projectOptions = useMemo(() => {
    const map = new Map();
    groups.forEach((g) => {
      if (!map.has(g.projectId)) map.set(g.projectId, { id: g.projectId, title: g.projectTitle, count: 0 });
      map.get(g.projectId).count += 1;
    });
    return [...map.values()];
  }, [groups]);

  const studentsById = useMemo(
    () => Object.fromEntries(students.map((s) => [s.id, s])),
    [students],
  );

  const scopedTeams = useMemo(
    () => (hasActiveAcademicFilter(academicFilter)
      ? groups.filter((g) => teamMatchesAcademic(g, academicFilter, studentsById))
      : groups),
    [groups, academicFilter, studentsById],
  );

  const scopedStudents = useMemo(
    () => (hasActiveAcademicFilter(academicFilter)
      ? students.filter((s) => studentMatchesAcademic(s, academicFilter))
      : students),
    [students, academicFilter],
  );

  const filteredTeams = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('fr');
    return scopedTeams
      .filter((g) => projectFilter === 'ALL' || String(g.projectId) === String(projectFilter))
      .filter((g) => !term || `${g.name} ${g.projectTitle} ${g.leaderName} ${g.groupe}`.toLocaleLowerCase('fr').includes(term))
      .sort((a, b) => {
        const ta = new Date(teamSummaries[a.rawKey]?.lastMessage?.createdAt || 0).getTime();
        const tb = new Date(teamSummaries[b.rawKey]?.lastMessage?.createdAt || 0).getTime();
        return tb !== ta ? tb - ta : a.name.localeCompare(b.name, 'fr');
      });
  }, [scopedTeams, query, projectFilter, teamSummaries]);

  const filteredStudents = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('fr');
    return scopedStudents
      .filter((s) => !term || `${s.firstName} ${s.lastName} ${s.email} ${s.groupe || ''} ${s.filiere || ''} ${s.matricule || ''}`.toLocaleLowerCase('fr').includes(term))
      .sort((a, b) => {
        const ta = new Date(directSummaries[rawTeamKey(user?.id, a.id)]?.lastMessage?.createdAt || 0).getTime();
        const tb = new Date(directSummaries[rawTeamKey(user?.id, b.id)]?.lastMessage?.createdAt || 0).getTime();
        if (tb !== ta) return tb - ta;
        return `${a.lastName || ''} ${a.firstName || ''}`.localeCompare(`${b.lastName || ''} ${b.firstName || ''}`, 'fr');
      });
  }, [scopedStudents, query, directSummaries, user?.id]);

  // Ouvrir la modale "Envoyer à tous" — présélectionne tous les étudiants/équipes du filtre actif (ou tous si aucun filtre)
  const openComposer = useCallback(() => {
    setTargetStudents(scopedStudents.map((s) => s.id));
    setTargetTeams(scopedTeams.map((g) => g.key));
    setRecipientTab('students');
    setMessageType('COURSE_NOTE');
    setTitle('');
    setMessage('');
    setFile(null);
    setFeedback('');
    setCompose(true);
  }, [scopedStudents, scopedTeams]);

  useEffect(() => {
    if (autoOpenBroadcast && !loading && (students.length > 0 || groups.length > 0)) {
      openComposer();
      onBroadcastOpened?.();
    }
  }, [autoOpenBroadcast, loading, students.length, groups.length, openComposer, onBroadcastOpened]);

  const toggleStudent = (id) => setTargetStudents((old) => (old.includes(id) ? old.filter((x) => x !== id) : [...old, id]));
  const toggleAllStudents = () => setTargetStudents((old) => (old.length === scopedStudents.length && scopedStudents.every((s) => old.includes(s.id)) ? [] : scopedStudents.map((s) => s.id)));
  const toggleTeam = (key) => setTargetTeams((old) => (old.includes(key) ? old.filter((x) => x !== key) : [...old, key]));
  const toggleAllTeams = () => setTargetTeams((old) => (old.length === scopedTeams.length && scopedTeams.every((g) => old.includes(g.key)) ? [] : scopedTeams.map((g) => g.key)));
  const selectAllEverything = () => {
    setTargetStudents(scopedStudents.map((s) => s.id));
    setTargetTeams(scopedTeams.map((g) => g.key));
  };

  const applyTemplate = (tpl) => {
    setMessageType(tpl.type);
    setTitle(tpl.title);
    setMessage(tpl.text);
  };

  const totalRecipientsCount = targetStudents.length + targetTeams.length;
  const totalMessagesCount = useMemo(
    () => Object.values(teamSummaries).reduce((s, x) => s + (Number(x.messageCount) || 0), 0)
      + Object.values(directSummaries).reduce((s, x) => s + (Number(x.messageCount) || 0), 0),
    [teamSummaries, directSummaries],
  );

  const broadcast = async (event) => {
    event.preventDefault();
    if (sending || totalRecipientsCount === 0 || (!message.trim() && !file)) return;
    setSending(true);
    setFeedback('');
    try {
      const teamPayload = groups
        .filter((g) => targetTeams.includes(g.key))
        .map((g) => ({ projectId: g.projectId, teamId: g.teamId }));
      const result = file
        ? await broadcastAttachment({
          targets: teamPayload,
          studentIds: targetStudents,
          file,
          text: message.trim(),
          title: title.trim(),
          messageType,
        })
        : await broadcastMessage({
          targets: teamPayload,
          studentIds: targetStudents,
          content: message.trim(),
          title: title.trim(),
          messageType,
        });

      await loadSummaries(projects.map((p) => p.id));
      setRefreshKey((k) => k + 1);

      const summaryText = `Envoyé à ${result.sentStudents} étudiant${result.sentStudents > 1 ? 's' : ''}${result.sentTeams > 0 ? ` et ${result.sentTeams} équipe${result.sentTeams > 1 ? 's' : ''}` : ''}.`;
      if (result.failedCount > 0) {
        setFeedback(`${summaryText} ${result.failedCount} échec(s).`);
        showToast(`${summaryText} (${result.failedCount} échec)`, 'error');
      } else {
        setCompose(false);
        setFeedback(summaryText);
        showToast(summaryText);
      }
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Impossible de diffuser ce message pour le moment.');
    } finally {
      setSending(false);
    }
  };

  const handleMessageReceived = useCallback((msg, isHistory) => {
    if (!msg) return;
    const rk = rawTeamKey(msg.projectId, msg.teamId);
    const setter = msg.channel === 'DIRECT' ? setDirectSummaries : setTeamSummaries;
    setter((prev) => {
      const existing = prev[rk];
      const existingTime = existing?.lastMessage ? new Date(existing.lastMessage.createdAt).getTime() : 0;
      const incomingTime = new Date(msg.createdAt).getTime();
      if (existing && incomingTime < existingTime) return prev;
      return {
        ...prev,
        [rk]: {
          projectId: msg.projectId,
          teamId: msg.teamId,
          messageCount: isHistory ? Math.max(existing?.messageCount || 0, 1) : (existing?.messageCount || 0) + 1,
          lastMessage: msg,
        },
      };
    });
    if (selected === teamKeyOf(msg.projectId, msg.teamId) || selected === directKeyOf(msg.projectId, msg.teamId)) {
      markSeen(rk, msg.createdAt);
    }
  }, [selected, markSeen]);

  const transition = { duration: reduced ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] };

  return (
    <motion.section
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={transition}
      className="space-y-5"
    >
      {/* En-tête héro */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#063a26] via-[#0c5d3e] to-[#0f766e] p-6 text-white shadow-xl sm:p-7">
        <motion.div
          aria-hidden="true"
          animate={reduced ? undefined : { scale: [1, 1.08, 1], opacity: [0.18, 0.28, 0.18] }}
          transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-emerald-300/30 blur-3xl"
        />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-16 h-60 w-60 rounded-full border-[28px] border-white/5" />

        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-100 backdrop-blur">
              <MessageSquare className="h-3.5 w-3.5" /> Messagerie · Tous vos étudiants & équipes
            </p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Centre de communication</h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-6 text-emerald-50/85">
              Échangez en direct avec <strong>tous vos étudiants</strong> (même sans groupe) ou dans le salon privé de chaque équipe projet. Diffusez cours, TP et PDF en un clic.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 backdrop-blur">
                <GraduationCap className="h-3.5 w-3.5 text-emerald-200" /> {scopedStudents.length} étudiant{scopedStudents.length > 1 ? 's' : ''}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 backdrop-blur">
                <FolderKanban className="h-3.5 w-3.5 text-emerald-200" /> {scopedTeams.length} équipe{scopedTeams.length > 1 ? 's' : ''}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 backdrop-blur">
                <MessageSquare className="h-3.5 w-3.5 text-emerald-200" /> {totalMessagesCount} message{totalMessagesCount > 1 ? 's' : ''}
              </span>
              {hasActiveAcademicFilter(academicFilter) && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-300/25 px-3 py-1 text-emerald-50 ring-1 ring-emerald-200/40">
                  Filtre : {[academicFilter.niveau, academicFilter.filiere, academicFilter.groupe].filter(Boolean).join(' · ')}
                </span>
              )}
              {unreadInfo.total > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-slate-950 shadow">
                  <Sparkles className="h-3.5 w-3.5" /> {unreadInfo.total} non lu{unreadInfo.total > 1 ? 's' : ''}
                </span>
              )}
            </div>
          </div>

          <motion.button
            type="button"
            whileHover={reduced ? undefined : { scale: 1.03 }}
            whileTap={reduced ? undefined : { scale: 0.97 }}
            onClick={openComposer}
            disabled={(!scopedStudents.length && !scopedTeams.length) || loading}
            className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-emerald-950 shadow-lg transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" /> Envoyer à tous ({scopedStudents.length})
          </motion.button>
        </div>
      </header>

      {loadError && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{loadError}</p>}
      {!compose && feedback && (
        <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCheck className="h-4 w-4 shrink-0" /> {feedback}
        </motion.p>
      )}

      {/* Espace Inbox + Chat */}
      <div className="grid gap-4 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]">
        {/* Sidebar avec onglets : Tous les étudiants / Équipes projets */}
        <aside className="flex flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm">
          <div className="space-y-3 border-b border-slate-100 p-4">
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setSidebarTab('students')}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${sidebarTab === 'students' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
              >
                <UserRound className="h-3.5 w-3.5" /> Étudiants ({scopedStudents.length})
                {unreadInfo.studentsCount > 0 && <span className="h-2 w-2 rounded-full bg-amber-400" />}
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab('teams')}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${sidebarTab === 'teams' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
              >
                <Users className="h-3.5 w-3.5" /> Équipes ({scopedTeams.length})
                {unreadInfo.teamsCount > 0 && <span className="h-2 w-2 rounded-full bg-amber-400" />}
              </button>
            </div>

            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500 transition focus-within:border-emerald-400 focus-within:bg-white">
              <Search className="h-4 w-4 shrink-0" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={sidebarTab === 'students' ? 'Nom, email, groupe…' : 'Équipe, projet, leader…'}
                className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
              />
            </label>

            {sidebarTab === 'teams' && projectOptions.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setProjectFilter('ALL')}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${projectFilter === 'ALL' ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                >
                  Tous ({groups.length})
                </button>
                {projectOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setProjectFilter(opt.id)}
                    className={`max-w-[160px] shrink-0 truncate rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${projectFilter === opt.id ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                  >
                    {opt.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="max-h-[58vh] flex-1 space-y-1 overflow-y-auto p-2">
            {loading ? (
              <div className="flex items-center justify-center gap-2 p-8 text-sm text-slate-500">
                <LoaderCircle className="h-4 w-4 animate-spin text-emerald-700" /> Chargement…
              </div>
            ) : sidebarTab === 'students' ? (
              !filteredStudents.length ? (
                <div className="px-4 py-12 text-center">
                  <GraduationCap className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-2 text-sm font-semibold text-slate-700">Aucun étudiant trouvé</p>
                </div>
              ) : (
                filteredStudents.map((s) => {
                  const dk = directKeyOf(user?.id, s.id);
                  const rk = rawTeamKey(user?.id, s.id);
                  const isSelected = selected === dk;
                  const last = directSummaries[rk]?.lastMessage;
                  const unread = unreadInfo.directUnread[dk];
                  const studentTeams = studentTeamsMap[s.id] || [];
                  const preview = last
                    ? last.content || (last.attachment ? `Fichier : ${last.attachment.name}` : last.title || 'Nouveau message')
                    : `${s.groupe || 'Étudiant'}${studentTeams.length ? ` · ${studentTeams[0].name}` : ' · Sans groupe'}`;
                  const initials = `${s.firstName?.[0] || ''}${s.lastName?.[0] || ''}`.toUpperCase() || 'ET';
                  return (
                    <button
                      type="button"
                      key={dk}
                      onClick={() => setSelected(dk)}
                      aria-current={isSelected ? 'true' : undefined}
                      className={`group flex w-full items-start gap-3 rounded-2xl p-3 text-left transition ${isSelected ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'hover:bg-slate-50'}`}
                    >
                      <span className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-bold transition ${isSelected ? 'bg-emerald-700 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                        {initials}
                        {unread && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-amber-400 ring-2 ring-white" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className={`truncate text-sm font-bold ${isSelected ? 'text-emerald-950' : 'text-slate-900'}`}>{s.firstName} {s.lastName}</span>
                          {last?.createdAt && <span className="shrink-0 text-[10px] font-medium text-slate-400">{timeShort(last.createdAt)}</span>}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium">
                          {studentTeams.length > 0 ? (
                            <span className="rounded-full bg-emerald-100/80 px-2 py-0.5 text-[10px] font-bold text-emerald-800">{studentTeams[0].name}</span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">Sans groupe</span>
                          )}
                          <span className="truncate text-slate-400">{s.groupe || ''}</span>
                        </span>
                        <span className={`mt-1 flex items-center gap-1 truncate text-xs ${unread ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>
                          {last?.attachment && <Paperclip className="h-3 w-3 shrink-0" />}
                          <span className="truncate">{last ? (last.senderId === user?.id ? 'Vous : ' : '') : ''}{preview}</span>
                        </span>
                      </span>
                      <ChevronRight className={`mt-2 h-4 w-4 shrink-0 transition ${isSelected ? 'translate-x-0.5 text-emerald-700' : 'text-slate-300 group-hover:text-slate-500'}`} />
                    </button>
                  );
                })
              )
            ) : !filteredTeams.length ? (
              <div className="px-4 py-12 text-center">
                <Users className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-700">Aucune équipe projet</p>
                <p className="mt-1 text-xs text-slate-500">Les discussions d’équipes apparaissent dès que les étudiants forment un groupe.</p>
              </div>
            ) : (
              filteredTeams.map((group) => {
                const isSelected = selected === group.key;
                const last = teamSummaries[group.rawKey]?.lastMessage;
                const unread = unreadInfo.teamUnread[group.key];
                const preview = last
                  ? last.content || (last.attachment ? `Fichier : ${last.attachment.name}` : last.title || 'Nouveau message')
                  : 'Aucun message — démarrez la discussion';
                return (
                  <button
                    type="button"
                    key={group.key}
                    onClick={() => setSelected(group.key)}
                    aria-current={isSelected ? 'true' : undefined}
                    className={`group flex w-full items-start gap-3 rounded-2xl p-3 text-left transition ${isSelected ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'hover:bg-slate-50'}`}
                  >
                    <span className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xs font-bold transition ${isSelected ? 'bg-emerald-700 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                      {group.name.slice(0, 2).toUpperCase()}
                      {unread && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-amber-400 ring-2 ring-white" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className={`truncate text-sm font-bold ${isSelected ? 'text-emerald-950' : 'text-slate-900'}`}>{group.name}</span>
                        {last?.createdAt && <span className="shrink-0 text-[10px] font-medium text-slate-400">{timeShort(last.createdAt)}</span>}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] font-medium text-emerald-700/85">{group.projectTitle}</span>
                      <span className={`mt-1 flex items-center gap-1 truncate text-xs ${unread ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>
                        {last?.attachment && <Paperclip className="h-3 w-3 shrink-0" />}
                        <span className="truncate">{last ? (last.senderId === user?.id ? 'Vous : ' : `${last.senderFirstName || 'Étudiant'} : `) : ''}{preview}</span>
                      </span>
                    </span>
                    <ChevronRight className={`mt-2 h-4 w-4 shrink-0 transition ${isSelected ? 'translate-x-0.5 text-emerald-700' : 'text-slate-300 group-hover:text-slate-500'}`} />
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Zone de conversation */}
        <div className="flex min-h-[560px] flex-col overflow-hidden rounded-3xl border border-slate-800/90 bg-gradient-to-br from-[#0e1513] via-[#131d1a] to-[#1b2724] shadow-lg">
          {currentStudent ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-white/[0.04] px-5 py-4 text-white">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-400/20 text-sm font-bold text-emerald-200 ring-1 ring-emerald-400/35">
                    {`${currentStudent.firstName?.[0] || ''}${currentStudent.lastName?.[0] || ''}`.toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-bold">{currentStudent.firstName} {currentStudent.lastName}</h3>
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                        <Lock className="h-2.5 w-2.5" /> Message direct
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-white/60">
                      {currentStudent.email}
                      {currentStudent.groupe ? ` · ${currentStudent.groupe}` : ''}
                      {currentStudent.niveau ? ` · ${currentStudent.niveau}` : ''}
                    </p>
                  </div>
                </div>
                {(studentTeamsMap[currentStudent.id] || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const t = studentTeamsMap[currentStudent.id][0];
                      setSidebarTab('teams');
                      setSelected(t.key);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    <Users className="h-3.5 w-3.5" /> Salon d’équipe ({studentTeamsMap[currentStudent.id][0].name})
                  </button>
                )}
              </div>
              <GroupMessage
                key={directKeyOf(user?.id, currentStudent.id)}
                projectId={user?.id}
                teamId={currentStudent.id}
                channel="DIRECT"
                showProfTools
                onMessageReceived={handleMessageReceived}
                externalRefreshKey={refreshKey}
                emptyTitle={`Discussion directe avec ${currentStudent.firstName}`}
                emptyDescription="Envoyez un message, une note de cours, un TP ou un PDF directement à cet étudiant, même s’il n’a pas encore de groupe."
              />
            </>
          ) : currentTeam ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-white/[0.04] px-5 py-4 text-white">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30">
                    <FolderKanban className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-bold">{currentTeam.name}</h3>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                        <Lock className="h-2.5 w-2.5" /> Prof & équipe uniquement
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-white/60">
                      {currentTeam.projectTitle} · {currentTeam.members} membre{currentTeam.members > 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="hidden items-center -space-x-2 sm:flex">
                    {currentTeam.memberIds.slice(0, 4).map((id) => {
                      const p = profiles[id];
                      const ini = p ? `${p.firstName?.[0] || ''}${p.lastName?.[0] || ''}`.toUpperCase() : 'ET';
                      return (
                        <span key={id} className="grid h-7 w-7 place-items-center rounded-full border-2 border-[#131d1a] bg-emerald-600/80 text-[10px] font-bold text-white">
                          {ini}
                        </span>
                      );
                    })}
                  </div>
                  {activeProject && onOpenTracking && (
                    <button
                      type="button"
                      onClick={() => onOpenTracking(activeProject)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                    >
                      <Activity className="h-3.5 w-3.5" /> Suivi projet
                    </button>
                  )}
                </div>
              </div>
              <GroupMessage
                key={currentTeam.key}
                projectId={currentTeam.projectId}
                teamId={currentTeam.teamId}
                channel="PROF_TEAM"
                showProfTools
                onMessageReceived={handleMessageReceived}
                externalRefreshKey={refreshKey}
                emptyTitle={`Discussion privée — ${currentTeam.name}`}
                emptyDescription="Seuls vous et les membres de cette équipe pouvez voir ces échanges."
              />
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center text-white/60">
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-emerald-400/10 text-emerald-300">
                <MessageSquare className="h-8 w-8" />
              </span>
              <p className="text-base font-semibold text-white/85">Choisissez un étudiant ou une équipe</p>
              <p className="max-w-sm text-xs leading-relaxed text-white/50">
                Ou cliquez sur « Envoyer à tous » pour diffuser une note de cours, un TP ou un PDF à tous vos étudiants.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Modal Diffusion Multiple : TOUS LES ÉTUDIANTS + ÉQUIPES */}
      <AnimatePresence>
        {compose && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={transition}
          >
            <motion.form
              role="dialog"
              aria-modal="true"
              aria-label="Envoyer un message à tous les étudiants"
              onSubmit={broadcast}
              initial={reduced ? false : { y: 18, scale: 0.96, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: 12, scale: 0.97, opacity: 0 }}
              transition={transition}
              className="max-h-[92vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-7"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                    <Sparkles className="h-3.5 w-3.5" /> Diffusion générale
                  </span>
                  <h3 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">Envoyer à tous vos étudiants</h3>
                  <p className="mt-1 text-sm text-slate-500">Partagez un cours, un TP ou un PDF avec <strong>tous vos étudiants</strong> (avec ou sans groupe) et/ou les salons d’équipes.</p>
                </div>
                <button type="button" disabled={sending} onClick={() => { setCompose(false); setFeedback(''); }} aria-label="Fermer" className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Type */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Type de publication</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {MESSAGE_TYPES.map(({ id, label, Icon, chip, active }) => (
                    <button key={id} type="button" onClick={() => setMessageType(id)} className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${messageType === id ? active : `${chip} hover:brightness-95`}`}>
                      <Icon className="h-3.5 w-3.5" /> {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Modèles */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Modèles prêts à l’emploi</p>
                <div className="flex flex-wrap gap-2">
                  {TEMPLATES.map((tpl) => (
                    <button key={tpl.id} type="button" onClick={() => applyTemplate(tpl)} className="rounded-full border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100">
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Objet + Message */}
              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                  Objet / Titre (facultatif)
                  <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Ex. Support Cours #4 — Architecture Microservices" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" />
                </label>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                  Message
                  <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} rows={4} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" placeholder="Rédigez votre message ou choisissez un modèle…" />
                </label>
              </div>

              {/* Fichier */}
              <div onClick={() => fileInputRef.current?.click()} className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 p-4 transition hover:border-emerald-400 hover:bg-emerald-50/80">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-emerald-700 shadow-sm">
                  {file ? <FileText className="h-5 w-5" /> : <UploadCloud className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800">{file ? file.name : 'Joindre un fichier PDF, Word ou PowerPoint (20 Mo max)'}</p>
                  <p className="text-xs text-slate-500">{file ? sizeLabel(file.size) : 'Envoyé à tous les destinataires sélectionnés'}</p>
                </div>
                {file && (
                  <button type="button" onClick={(e) => { e.stopPropagation(); setFile(null); }} className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-rose-600" aria-label="Retirer le fichier">
                    <X className="h-4 w-4" />
                  </button>
                )}
                <input ref={fileInputRef} type="file" accept=".pdf,.doc,.docx,.ppt,.pptx" className="hidden" onChange={(e) => {
                  const f = e.target.files?.[0]; e.target.value = '';
                  if (f && f.size > 20 * 1024 * 1024) { setFeedback('Le fichier dépasse 20 Mo.'); setFile(null); }
                  else { setFile(f || null); setFeedback(''); }
                }} />
              </div>

              {/* Destinataires : Onglets Tous les étudiants / Équipes */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900">
                    Destinataires : <span className="text-emerald-700">{targetStudents.length} étudiant{targetStudents.length > 1 ? 's' : ''}</span>
                    {groups.length > 0 && <> · <span className="text-teal-700">{targetTeams.length} équipe{targetTeams.length > 1 ? 's' : ''}</span></>}
                  </h4>
                  <button type="button" onClick={selectAllEverything} className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white transition hover:bg-emerald-800">
                    Tout sélectionner
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                  <button type="button" onClick={() => setRecipientTab('students')} className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${recipientTab === 'students' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'}`}>
                    Étudiants ({targetStudents.length}/{scopedStudents.length})
                  </button>
                  <button type="button" onClick={() => setRecipientTab('teams')} className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${recipientTab === 'teams' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'}`}>
                    Équipes projets ({targetTeams.length}/{scopedTeams.length})
                  </button>
                </div>

                {recipientTab === 'students' ? (
                  <div className="space-y-2">
                    <div className="flex justify-end">
                      <button type="button" onClick={toggleAllStudents} className="text-xs font-bold text-emerald-700 hover:underline">
                        {scopedStudents.length > 0 && scopedStudents.every((s) => targetStudents.includes(s.id)) ? 'Tout désélectionner (étudiants)' : 'Tout sélectionner (étudiants)'}
                      </button>
                    </div>
                    <div className="max-h-48 space-y-1 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-2">
                      {scopedStudents.length ? scopedStudents.map((s) => {
                        const checked = targetStudents.includes(s.id);
                        const inTeam = (studentTeamsMap[s.id] || []).length > 0;
                        return (
                          <label key={s.id} className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 transition ${checked ? 'bg-white shadow-sm ring-1 ring-emerald-200' : 'hover:bg-white/70'}`}>
                            <input type="checkbox" checked={checked} onChange={() => toggleStudent(s.id)} className="h-4 w-4 accent-emerald-700" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-slate-900">{s.firstName} {s.lastName}</span>
                              <span className="block truncate text-xs text-slate-500">{s.email}{s.groupe ? ` · ${s.groupe}` : ''}</span>
                            </span>
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${inTeam ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                              {inTeam ? studentTeamsMap[s.id][0].name : 'Sans groupe'}
                            </span>
                          </label>
                        );
                      }) : <p className="p-4 text-center text-xs text-slate-500">Aucun étudiant pour ce filtre.</p>}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex justify-end">
                      <button type="button" onClick={toggleAllTeams} className="text-xs font-bold text-emerald-700 hover:underline">
                        {scopedTeams.length > 0 && scopedTeams.every((g) => targetTeams.includes(g.key)) ? 'Tout désélectionner (équipes)' : 'Tout sélectionner (équipes)'}
                      </button>
                    </div>
                    <div className="max-h-48 space-y-1 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-2">
                      {scopedTeams.length ? scopedTeams.map((group) => {
                        const checked = targetTeams.includes(group.key);
                        return (
                          <label key={group.key} className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 transition ${checked ? 'bg-white shadow-sm ring-1 ring-emerald-200' : 'hover:bg-white/70'}`}>
                            <input type="checkbox" checked={checked} onChange={() => toggleTeam(group.key)} className="h-4 w-4 accent-emerald-700" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-slate-900">{group.name}</span>
                              <span className="block truncate text-xs text-slate-500">{group.projectTitle}</span>
                            </span>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">{group.members} membre{group.members > 1 ? 's' : ''}</span>
                          </label>
                        );
                      }) : <p className="p-4 text-center text-xs text-slate-500">Aucune équipe projet pour ce filtre.</p>}
                    </div>
                  </div>
                )}
              </div>

              {feedback && <p role="alert" className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-medium text-amber-900">{feedback}</p>}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" disabled={sending} onClick={() => { setCompose(false); setFeedback(''); }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                  Annuler
                </button>
                <button type="submit" disabled={sending || totalRecipientsCount === 0 || (!message.trim() && !file)} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-6 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
                  {sending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  {sending ? 'Diffusion en cours…' : `Envoyer (${targetStudents.length} étudiant${targetStudents.length > 1 ? 's' : ''}${targetTeams.length > 0 ? ` + ${targetTeams.length} éq.` : ''})`}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
