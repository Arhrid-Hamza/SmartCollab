import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  FileText,
  MessageSquare,
  RefreshCw,
  Send,
  Sparkles,
  TrendingUp,
  Users,
  Wand2,
  Zap,
} from 'lucide-react';
import api from '../api/client';
import {
  broadcastMessage,
  fetchConversationsSummary,
  fetchDirectSummaries,
  fetchHistory,
  sendTextMessage,
} from '../services/chatService';
import { showToast } from '../lib/alerts';
import { safeErrorMessage } from '../lib/safeErrorMessage';

const SUB_TABS = [
  { id: 'stats', label: 'Statistiques IA', Icon: BarChart3 },
  { id: 'notes', label: 'Notes & Publication', Icon: FileText },
  { id: 'autoreply', label: 'Réponses Automatisées', Icon: Bot },
];

const NOTE_TYPES = [
  { id: 'COURSE_NOTE', label: 'Note de cours', desc: 'Synthèse pédagogique ou points clés à retenir' },
  { id: 'ANNOUNCEMENT', label: 'Annonce / Rappel', desc: 'Information générale pour vos étudiants' },
  { id: 'PROGRESS_REPORT', label: 'Bilan d’avancement', desc: 'Résumé IA basé sur les statistiques des équipes' },
  { id: 'DEADLINE_REMINDER', label: 'Rappel d’échéance', desc: 'Alerte sur les jalons et livrables à venir' },
];

const QUESTION_RE = /(\?|comment|quand|pourquoi|est-ce|puis-je|peut-on|aide|aider|probl[eè]me|erreur|bug|bloqué|livrable|deadline|[ée]ch[ée]ance|t[aâ]che|jalon|[ée]tape|github|tp|cours|note)/i;

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Non définie';

const generateSmartReply = (questionText, project, teamProgress) => {
  const text = (questionText || '').toLowerCase();
  const projectTitle = project?.title || 'votre projet';
  const deadlineStr = project?.deadline ? formatDate(project.deadline) : null;
  const milestoneCount = project?.milestones?.length || 0;

  if (/deadline|[ée]ch[ée]ance|quand|date|rendre|livrable/.test(text)) {
    return deadlineStr
      ? `Bonjour ! Pour le projet « ${projectTitle} », l'échéance actuelle est fixée au ${deadlineStr}. Veillez à finaliser vos ${milestoneCount > 0 ? `${milestoneCount} étapes` : 'tâches'} et à vérifier votre dépôt avant cette date. N'hésitez pas si un point bloque !`
      : `Bonjour ! Aucune date limite stricte n'est encore verrouillée sur « ${projectTitle} », mais je vous conseille d'avancer régulièrement sur les étapes prévues. Je vous tiendrai informés dès que la date finale est confirmée.`;
  }

  if (/github|repo|git|d[ée]p[oô]t|commit|branch/.test(text)) {
    return `Bonjour ! Assurez-vous que le lien du dépôt GitHub est bien rattaché à votre équipe sur « ${projectTitle} », avec des commits réguliers et un README clair décrivant l'installation et les fonctionnalités réalisées.`;
  }

  if (/t[aâ]che|mini|[ée]tape|jalon|avancement|pourcentage/.test(text)) {
    const pct = typeof teamProgress === 'number' ? ` (avancement actuel : ${teamProgress}%)` : '';
    return `Bonjour ! Pensez à mettre à jour le statut de vos mini-tâches (À faire → En cours → Fini) et de vos jalons dans l'espace projet « ${projectTitle} »${pct}. Cela me permet de suivre votre progression en temps réel.`;
  }

  if (/erreur|bug|probl[eè]me|bloqu[ée]|marche pas|ne fonctionne/.test(text)) {
    return `Bonjour ! Merci pour votre message concernant « ${projectTitle} ». Pouvez-vous me préciser l'étape exacte où le problème apparaît (ainsi que le message d'erreur ou une capture) afin que je puisse vous débloquer rapidement ?`;
  }

  if (/cours|tp|pdf|support|document|ressource/.test(text)) {
    return `Bonjour ! Vous pouvez retrouver l'ensemble des supports de cours, TP et notes publiées directement dans votre espace « Cours & TP » du module. Dites-moi s'il vous manque un document spécifique.`;
  }

  return `Bonjour ! Merci pour votre question concernant « ${projectTitle} ». J'ai bien pris note de votre message et je reviens vers vous très rapidement avec les précisions nécessaires. En attendant, continuez à documenter votre avancement sur la plateforme.`;
};

const buildGeneratedNote = ({ noteType, topic, project, enrichedProjects, campusStudentCount, pendingApps }) => {
  const cleanTopic = (topic || '').trim();
  const projectTitle = project?.title || '';
  const totalProjects = enrichedProjects.length;
  const totalTeams = enrichedProjects.reduce((s, r) => s + (r.teamCount || 0), 0);
  const avgProgress = totalProjects
    ? Math.round(enrichedProjects.reduce((s, r) => s + (r.overall || 0), 0) / totalProjects)
    : 0;

  if (noteType === 'COURSE_NOTE') {
    const subject = cleanTopic || (projectTitle ? `Points clés — ${projectTitle}` : 'Synthèse de séance & bonnes pratiques');
    return {
      title: `Note de cours : ${subject}`,
      content: [
        `Bonjour à toutes et à tous,`,
        ``,
        `Voici les points essentiels à retenir concernant « ${subject} » :`,
        `1. Architecture & structure : gardez une séparation claire des responsabilités et un code lisible.`,
        `2. Suivi collaboratif : mettez à jour vos tâches et mini-tâches après chaque séance de travail.`,
        `3. Qualité & validation : testez chaque fonctionnalité avant de passer le jalon à l'état terminé.`,
        projectTitle ? `\nProjet concerné : ${projectTitle}${project?.deadline ? ` (échéance : ${formatDate(project.deadline)})` : ''}.` : '',
        ``,
        `Bon travail à toute la promotion !`,
      ].filter((line) => line !== undefined).join('\n').trim(),
    };
  }

  if (noteType === 'PROGRESS_REPORT') {
    const scope = projectTitle ? `du projet « ${projectTitle} »` : 'de vos projets';
    return {
      title: `Bilan d'avancement IA — ${projectTitle || 'Vue globale'}`,
      content: [
        `Bonjour à tous,`,
        ``,
        `Voici le point d'avancement automatique ${scope} :`,
        `• Projets actifs suivis : ${totalProjects} (${totalTeams} équipe${totalTeams > 1 ? 's' : ''})`,
        `• Avancement moyen constaté : ${avgProgress}%`,
        `• Étudiants concernés : ${campusStudentCount}`,
        pendingApps > 0 ? `• Candidatures en attente de validation : ${pendingApps}` : null,
        cleanTopic ? `\nFocus particulier : ${cleanTopic}` : null,
        ``,
        `Merci aux équipes déjà avancées et bon courage à celles qui finalisent leurs jalons !`,
      ].filter((line) => line !== null).join('\n'),
    };
  }

  if (noteType === 'DEADLINE_REMINDER') {
    const deadlineText = project?.deadline ? formatDate(project.deadline) : 'prochainement';
    return {
      title: `Rappel d'échéance${projectTitle ? ` — ${projectTitle}` : ''}`,
      content: [
        `Bonjour à toutes et à tous,`,
        ``,
        `Ceci est un rappel concernant l'échéance ${projectTitle ? `du projet « ${projectTitle} »` : 'de vos livrables'} prévue pour le ${deadlineText}.`,
        cleanTopic ? `Consigne spécifique : ${cleanTopic}` : `Merci de vérifier que vos jalons, mini-tâches et dépôts GitHub sont bien à jour avant la date limite.`,
        ``,
        `N'hésitez pas à poser vos questions dans la messagerie de votre équipe si besoin.`,
      ].join('\n'),
    };
  }

  // ANNOUNCEMENT
  const subject = cleanTopic || (projectTitle ? `Mise à jour — ${projectTitle}` : 'Information importante');
  return {
    title: `Annonce : ${subject}`,
    content: [
      `Bonjour à toutes et à tous,`,
      ``,
      cleanTopic
        ? `${cleanTopic}`
        : `Une nouvelle information a été publiée${projectTitle ? ` concernant le projet « ${projectTitle} »` : ''}.`,
      ``,
      `Merci de consulter votre espace étudiant pour rester à jour. Bonne continuation !`,
    ].join('\n'),
  };
};

export const ProfAiAssistant = ({
  projects = [],
  enrichedProjects = [],
  campusStudentRows = [],
  applicationStats = { total: 0, pending: 0 },
  unreadMessages = 0,
  onOpenTracking,
}) => {
  const [subTab, setSubTab] = useState('stats');

  // --- Notes & Publication state ---
  const [modules, setModules] = useState([]);
  const [selectedModule, setSelectedModule] = useState('');
  const [noteType, setNoteType] = useState('COURSE_NOTE');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [topic, setTopic] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [generatingNote, setGeneratingNote] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishedHistory, setPublishedHistory] = useState([]);

  // --- AI Insights state ---
  const [aiInsights, setAiInsights] = useState(null);
  const [loadingInsights, setLoadingInsights] = useState(false);

  // --- Auto-reply state ---
  const [questions, setQuestions] = useState([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [regeneratingId, setRegeneratingId] = useState('');
  const [sendingId, setSendingId] = useState('');
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(false);
  const [autoRepliedLog, setAutoRepliedLog] = useState([]);

  useEffect(() => {
    let active = true;
    api.get('/users/me')
      .then(({ data }) => {
        if (!active) return;
        const list = [...new Set((data?.enseignements || []).flatMap((e) => e.matieres || []))];
        setModules(list);
        if (list.length) setSelectedModule(list[0]);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  // --- AI Statistics computation ---
  const aiStats = useMemo(() => {
    const totalProjects = enrichedProjects.length;
    const activeCount = enrichedProjects.filter((r) => r.isActive).length;
    const totalTeams = enrichedProjects.reduce((s, r) => s + (r.teamCount || 0), 0);
    const totalTasks = enrichedProjects.reduce((s, r) => s + (r.minisTotal || 0), 0);
    const doneTasks = enrichedProjects.reduce((s, r) => s + (r.minisDone || 0), 0);
    const taskCompletionRate = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
    const avgProgress = totalProjects > 0
      ? Math.round(enrichedProjects.reduce((s, r) => s + (r.overall || 0), 0) / totalProjects)
      : 0;

    const studentsWithProjects = campusStudentRows.filter((s) => s.joinedProjects.length > 0);
    const atRiskStudents = studentsWithProjects.filter((s) => {
      const maxProg = Math.max(...s.joinedProjects.map((j) => j.progress || 0), 0);
      return maxProg < 25 || !s.lastVisit;
    });

    const upcomingDeadlines = projects.filter((p) => {
      if (!p.deadline) return false;
      const diffDays = (new Date(p.deadline) - new Date()) / (1000 * 60 * 60 * 24);
      return diffDays >= 0 && diffDays <= 14;
    });

    const recommendations = [];
    if (applicationStats.pending > 0) {
      recommendations.push(`${applicationStats.pending} candidature(s) en attente de validation : traitez-les pour débloquer les équipes.`);
    }
    if (atRiskStudents.length > 0) {
      recommendations.push(`${atRiskStudents.length} étudiant(s) inscrit(s) ont un avancement < 25% ou aucune visite récente.`);
    }
    if (upcomingDeadlines.length > 0) {
      recommendations.push(`${upcomingDeadlines.length} projet(s) ont une échéance dans les 14 prochains jours : pensez à publier un rappel.`);
    }
    if (unreadMessages > 0) {
      recommendations.push(`${unreadMessages} message(s) non lu(s) : activez ou consultez les réponses automatisées IA.`);
    }
    if (!recommendations.length) {
      recommendations.push('Tous les indicateurs sont au vert. Continuez à publier des notes régulières pour maintenir l’engagement.');
    }

    return {
      totalProjects,
      activeCount,
      totalTeams,
      totalTasks,
      doneTasks,
      taskCompletionRate,
      avgProgress,
      studentsWithProjectsCount: studentsWithProjects.length,
      atRiskCount: atRiskStudents.length,
      upcomingDeadlines,
      recommendations,
    };
  }, [enrichedProjects, campusStudentRows, projects, applicationStats.pending, unreadMessages]);

  const handleGenerateNote = async () => {
    const project = projects.find((p) => String(p.id) === String(selectedProjectId)) || null;
    setGeneratingNote(true);
    try {
      const statsSummary = `${aiStats.totalProjects} projets, ${aiStats.totalTeams} équipes, avancement moyen ${aiStats.avgProgress}%, tâches complétées ${aiStats.taskCompletionRate}%, ${aiStats.atRiskCount} étudiants à suivre.`;
      const { data } = await api.post('/projects/ai/generate-note', {
        noteType,
        topic: topic.trim(),
        projectTitle: project?.title || '',
        deadline: project?.deadline ? formatDate(project.deadline) : '',
        statsSummary,
      });
      if (data?.title || data?.content) {
        setDraftTitle(data.title || '');
        setDraftContent(data.content || '');
        showToast('Note générée par Gemini IA !');
        return;
      }
    } catch {
      // Fallback local si Gemini indisponible
    } finally {
      setGeneratingNote(false);
    }
    const generated = buildGeneratedNote({
      noteType,
      topic,
      project,
      enrichedProjects,
      campusStudentCount: campusStudentRows.length,
      pendingApps: applicationStats.pending,
    });
    setDraftTitle(generated.title);
    setDraftContent(generated.content);
  };

  const handleAnalyzeWithGemini = async () => {
    setLoadingInsights(true);
    try {
      const statsSummary = [
        `Projets: ${aiStats.totalProjects} (${aiStats.activeCount} actifs), Équipes: ${aiStats.totalTeams}`,
        `Avancement moyen: ${aiStats.avgProgress}%, Mini-tâches terminées: ${aiStats.doneTasks}/${aiStats.totalTasks} (${aiStats.taskCompletionRate}%)`,
        `Étudiants inscrits: ${aiStats.studentsWithProjectsCount}, Étudiants à suivre (<25% ou sans visite): ${aiStats.atRiskCount}`,
        `Candidatures en attente: ${applicationStats.pending}, Échéances <=14j: ${aiStats.upcomingDeadlines.length}, Messages non lus: ${unreadMessages}`,
      ].join('\n');
      const { data } = await api.post('/projects/ai/insights', { statsSummary });
      setAiInsights(data);
      showToast('Analyse Gemini mise à jour.');
    } catch (e) {
      showToast(safeErrorMessage(e, 'Impossible de contacter Gemini pour l’analyse.'), 'error');
    } finally {
      setLoadingInsights(false);
    }
  };

  const handlePublishToChat = async () => {
    if (!draftTitle.trim() || !draftContent.trim()) {
      showToast('Générez ou saisissez un titre et un contenu avant de publier.', 'error');
      return;
    }
    setPublishing(true);
    try {
      let targets = [];
      let studentIds = [];
      if (selectedProjectId) {
        const row = enrichedProjects.find((r) => String(r.project.id) === String(selectedProjectId));
        targets = (row?.teams || [])
          .map((t) => t?.team?.id)
          .filter(Boolean)
          .map((teamId) => ({ projectId: row.project.id, teamId }));
      } else {
        targets = enrichedProjects.flatMap((row) =>
          (row?.teams || [])
            .map((t) => t?.team?.id)
            .filter(Boolean)
            .map((teamId) => ({ projectId: row.project.id, teamId })),
        );
        studentIds = campusStudentRows.map((s) => s.id).filter(Boolean);
      }
      if (!targets.length && !studentIds.length) {
        studentIds = campusStudentRows.map((s) => s.id).filter(Boolean);
      }
      if (!targets.length && !studentIds.length) {
        showToast('Aucun destinataire disponible (aucune équipe ni étudiant sur ce campus).', 'error');
        setPublishing(false);
        return;
      }
      const messageType = noteType === 'COURSE_NOTE' ? 'COURSE_NOTE' : 'ANNOUNCEMENT';
      await broadcastMessage({
        targets,
        studentIds,
        title: draftTitle.trim(),
        content: draftContent.trim(),
        messageType,
      });
      setPublishedHistory((prev) => [
        { id: Date.now(), title: draftTitle.trim(), channel: 'Messagerie', at: new Date().toISOString() },
        ...prev,
      ]);
      showToast('Note publiée dans la messagerie des étudiants !');
    } catch (e) {
      showToast(safeErrorMessage(e, 'Impossible de publier la note en messagerie.'), 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handlePublishToModule = async () => {
    if (!selectedModule) {
      showToast('Sélectionnez un module enseigné pour publier dans Cours & TP.', 'error');
      return;
    }
    if (!draftTitle.trim() || !draftContent.trim()) {
      showToast('Générez ou saisissez un titre et un contenu avant de publier.', 'error');
      return;
    }
    setPublishing(true);
    try {
      const form = new FormData();
      form.append('moduleName', selectedModule);
      form.append('kind', 'COURS');
      form.append('title', draftTitle.trim());
      form.append('description', draftContent.trim());
      await api.post('/modules', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      setPublishedHistory((prev) => [
        { id: Date.now(), title: draftTitle.trim(), channel: `Cours & TP (${selectedModule})`, at: new Date().toISOString() },
        ...prev,
      ]);
      showToast(`Note publiée dans le module « ${selectedModule} » !`);
    } catch (e) {
      showToast(safeErrorMessage(e, 'Impossible de publier dans Cours & TP.'), 'error');
    } finally {
      setPublishing(false);
    }
  };

  // --- Scan student questions ---
  const scanQuestions = useCallback(async () => {
    setLoadingQuestions(true);
    try {
      const projectIds = projects.map((p) => p.id);
      const [teamSummaries, directSummaries] = await Promise.all([
        projectIds.length ? fetchConversationsSummary(projectIds).catch(() => []) : Promise.resolve([]),
        fetchDirectSummaries().catch(() => []),
      ]);

      const detected = [];
      const draftMap = {};

      const inspectSummary = async (summary, channel) => {
        const last = summary?.lastMessage;
        if (!last) return;
        const senderRole = String(last.senderRole || '').toUpperCase();
        if (senderRole === 'PROFESSOR') return; // Dernier message déjà du prof

        const text = last.content || '';
        const looksLikeQuestion = QUESTION_RE.test(text) || text.trim().length > 0;
        if (!looksLikeQuestion) return;

        const key = `${channel}:${summary.projectId}:${summary.teamId || summary.studentId}`;
        const project = projects.find((p) => String(p.id) === String(summary.projectId));
        const teamRow = enrichedProjects.find((r) => String(r.project.id) === String(summary.projectId));
        const teamEntry = teamRow?.teams?.find((t) => String(t?.team?.id) === String(summary.teamId));

        let recentText = text;
        try {
          const hist = await fetchHistory(summary.projectId, summary.teamId || summary.studentId, channel, 5);
          const lastStudentMsgs = [...(hist || [])].reverse().filter((m) => String(m.senderRole || '').toUpperCase() !== 'PROFESSOR');
          if (lastStudentMsgs.length && lastStudentMsgs[0]?.content) {
            recentText = lastStudentMsgs[0].content;
          }
        } catch {
          // fallback to summary.lastMessage
        }

        let suggested = generateSmartReply(recentText, project, teamEntry?.progress?.overall);
        try {
          const { data } = await api.post('/projects/ai/reply-student', {
            question: recentText,
            studentName: `${last.senderFirstName || 'Étudiant'} ${last.senderLastName || ''}`.trim(),
            projectTitle: project?.title || 'Projet',
            deadline: project?.deadline ? formatDate(project.deadline) : '',
            teamProgress: typeof teamEntry?.progress?.overall === 'number' ? `${teamEntry.progress.overall}%` : '',
          });
          if (data?.reply) suggested = data.reply;
        } catch {
          // fallback local
        }
        detected.push({
          key,
          channel,
          projectId: summary.projectId,
          teamId: summary.teamId || summary.studentId,
          projectTitle: project?.title || 'Projet',
          deadline: project?.deadline ? formatDate(project.deadline) : '',
          teamProgress: typeof teamEntry?.progress?.overall === 'number' ? `${teamEntry.progress.overall}%` : '',
          senderName: `${last.senderFirstName || 'Étudiant'} ${last.senderLastName || ''}`.trim(),
          question: recentText,
          createdAt: last.createdAt,
          isExplicitQuestion: QUESTION_RE.test(recentText),
        });
        draftMap[key] = suggested;
      };

      await Promise.all([
        ...(teamSummaries || []).map((s) => inspectSummary(s, 'PROF_TEAM')),
        ...(directSummaries || []).map((s) => inspectSummary({ ...s, teamId: s.studentId }, 'DIRECT')),
      ]);

      detected.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setQuestions(detected);
      setReplyDrafts((prev) => ({ ...draftMap, ...prev }));
    } finally {
      setLoadingQuestions(false);
    }
  }, [projects, enrichedProjects]);

  useEffect(() => {
    if (subTab === 'autoreply') {
      scanQuestions();
    }
  }, [subTab, scanQuestions]);

  const sendReply = useCallback(async (item, customText, isAuto = false) => {
    const content = (customText ?? replyDrafts[item.key] ?? '').trim();
    if (!content) return;
    setSendingId(item.key);
    try {
      await sendTextMessage(item.projectId, item.teamId, content, {
        channel: item.channel,
        messageType: 'MESSAGE',
      });
      setQuestions((prev) => prev.filter((q) => q.key !== item.key));
      if (isAuto) {
        setAutoRepliedLog((prev) => [
          { id: Date.now() + item.key, to: item.senderName, project: item.projectTitle, reply: content, at: new Date().toISOString() },
          ...prev,
        ]);
      } else {
        showToast(`Réponse envoyée à ${item.senderName}.`);
      }
    } catch (e) {
      if (!isAuto) showToast(safeErrorMessage(e, 'Impossible d’envoyer la réponse.'), 'error');
    } finally {
      setSendingId('');
    }
  }, [replyDrafts]);

  // Auto-reply mode: automatically responds to explicit questions when enabled
  useEffect(() => {
    if (!autoReplyEnabled || !questions.length) return;
    const explicit = questions.filter((q) => q.isExplicitQuestion);
    if (!explicit.length) return;
    (async () => {
      for (const q of explicit) {
        await sendReply(q, replyDrafts[q.key], true);
      }
      showToast(`${explicit.length} réponse(s) automatisée(s) envoyée(s) par l'IA.`);
    })();
  }, [autoReplyEnabled, questions, replyDrafts, sendReply]);

  return (
    <section className="space-y-6">
      {/* Header Assistant IA */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-[#063a26] via-[#0c5d3e] to-[#0f766e] p-6 text-white shadow-lg sm:flex-row sm:items-center">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-100">
            <Sparkles className="h-3.5 w-3.5 text-emerald-300" /> Intelligence Artificielle Professeur
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight">Assistant IA Pédagogique</h2>
          <p className="mt-1 text-sm text-emerald-50/85">
            Analysez vos statistiques en temps réel, générez et publiez vos notes, et automatisez les réponses aux questions des étudiants.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-2xl bg-black/20 p-1.5 backdrop-blur">
          {SUB_TABS.map(({ id, label, Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active ? 'bg-white text-emerald-950 shadow' : 'text-emerald-100 hover:bg-white/10'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. STATISTIQUES IA */}
      {subTab === 'stats' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Avancement moyen</span>
                <TrendingUp className="h-5 w-5 text-emerald-600" />
              </div>
              <p className="mt-2 text-3xl font-extrabold text-slate-950">{aiStats.avgProgress}%</p>
              <p className="mt-1 text-xs text-slate-500">Sur {aiStats.totalProjects} projet(s) et {aiStats.totalTeams} équipe(s)</p>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Tâches complétées</span>
                <CheckCircle2 className="h-5 w-5 text-teal-600" />
              </div>
              <p className="mt-2 text-3xl font-extrabold text-slate-950">{aiStats.taskCompletionRate}%</p>
              <p className="mt-1 text-xs text-slate-500">{aiStats.doneTasks} / {aiStats.totalTasks} mini-tâches terminées</p>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Étudiants à suivre</span>
                <AlertTriangle className="h-5 w-5 text-amber-500" />
              </div>
              <p className="mt-2 text-3xl font-extrabold text-slate-950">{aiStats.atRiskCount}</p>
              <p className="mt-1 text-xs text-slate-500">Sur {aiStats.studentsWithProjectsCount} inscrit(s) à un projet</p>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Échéances ≤ 14j</span>
                <Clock className="h-5 w-5 text-emerald-700" />
              </div>
              <p className="mt-2 text-3xl font-extrabold text-slate-950">{aiStats.upcomingDeadlines.length}</p>
              <p className="mt-1 text-xs text-slate-500">{applicationStats.pending} candidature(s) en attente</p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.3fr_0.9fr]">
            {/* Performance par projet */}
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-950">Analyse IA par projet</h3>
              <p className="mt-0.5 text-xs text-slate-500">Progression des équipes et état d’activité en direct.</p>

              {enrichedProjects.length ? (
                <div className="mt-4 space-y-3">
                  {enrichedProjects.map(({ project, teamCount = 0, studentCount = 0, overall = 0, minisDone = 0, minisTotal = 0 }) => (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => onOpenTracking?.(project)}
                      className="block w-full rounded-2xl border border-slate-100 bg-slate-50/70 p-4 text-left transition hover:border-emerald-200 hover:bg-emerald-50/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-bold text-slate-900">{project.title}</p>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">{overall}%</span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full rounded-full bg-gradient-to-r from-[#0c5d3e] to-[#0f766e]" style={{ width: `${overall}%` }} />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                        <span>{teamCount} équipe(s)</span>
                        <span>{studentCount} étudiant(s)</span>
                        <span>{minisDone}/{minisTotal} mini-tâches</span>
                        {project.deadline && <span>Échéance : {formatDate(project.deadline)}</span>}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-6 text-sm text-slate-400">Aucun projet créé pour le moment.</p>
              )}
            </div>

            {/* Recommandations IA */}
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-6 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-900">
                  <Sparkles className="h-5 w-5 text-emerald-600" />
                  <h3 className="text-base font-bold">Recommandations IA</h3>
                </div>
                <button
                  type="button"
                  onClick={handleAnalyzeWithGemini}
                  disabled={loadingInsights}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  {loadingInsights ? 'Analyse…' : 'Analyser avec Gemini'}
                </button>
              </div>
              <p className="mt-1 text-xs text-emerald-800/80">
                {aiInsights?.summary || 'Actions prioritaires détectées à partir de vos données.'}
              </p>
              <ul className="mt-4 space-y-2.5">
                {(aiInsights?.recommendations?.length ? aiInsights.recommendations : aiStats.recommendations).map((rec, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 rounded-2xl bg-white p-3.5 text-xs font-medium text-slate-700 shadow-sm">
                    <Zap className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* 2. NOTES & PUBLICATION */}
      {subTab === 'notes' && (
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-950">Générateur & Publication de notes</h3>
                <p className="text-xs text-slate-500">Rédigez automatiquement une note et publiez-la vers vos étudiants ou dans Cours & TP.</p>
              </div>
              <button
                type="button"
                disabled={generatingNote}
                onClick={handleGenerateNote}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#0c5d3e] to-[#0f766e] px-4 py-2 text-xs font-bold text-white shadow transition hover:opacity-95 disabled:opacity-50"
              >
                <Wand2 className="h-4 w-4" /> {generatingNote ? 'Génération…' : 'Générer avec Gemini IA'}
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Type de note</label>
                <select
                  value={noteType}
                  onChange={(e) => setNoteType(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                >
                  {NOTE_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Projet cible (optionnel)</label>
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                >
                  <option value="">Tous les étudiants / Projets</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Sujet ou consigne pour l’IA</label>
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Ex : Architecture microservices, rappel soutenance vendredi, bonnes pratiques Git..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Titre de la note</label>
                <input
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Titre généré ou personnalisé..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Contenu</label>
                <textarea
                  rows={7}
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  placeholder="Cliquez sur « Générer avec l’IA » ou rédigez votre note ici..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={publishing}
                onClick={handlePublishToChat}
                className="inline-flex items-center gap-2 rounded-2xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow transition hover:bg-emerald-800 disabled:opacity-50"
              >
                <Send className="h-4 w-4" /> Publier aux étudiants (Messagerie)
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {modules.length > 0 && (
                  <select
                    value={selectedModule}
                    onChange={(e) => setSelectedModule(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold outline-none"
                  >
                    {modules.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={publishing || !modules.length}
                  onClick={handlePublishToModule}
                  className="inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-50"
                >
                  <BookOpen className="h-4 w-4" /> Publier dans Cours & TP
                </button>
              </div>
            </div>
          </div>

          {/* Historique des notes publiées */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-950">Notes publiées (session)</h3>
            <p className="mt-0.5 text-xs text-slate-500">Suivi des notes diffusées depuis l’assistant IA.</p>
            {publishedHistory.length ? (
              <ul className="mt-4 space-y-2.5">
                {publishedHistory.map((item) => (
                  <li key={item.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                    <p className="text-xs font-bold text-slate-900">{item.title}</p>
                    <p className="mt-1 text-[11px] text-emerald-700 font-semibold">{item.channel}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-10 text-center text-xs text-slate-400">
                <FileText className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                Aucune note publiée pour le moment.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. RÉPONSES AUTOMATISÉES */}
      {subTab === 'autoreply' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <h3 className="text-base font-bold text-slate-950">Réponses automatisées aux questions étudiants</h3>
              <p className="text-xs text-slate-500">
                Détecte les questions en attente dans vos discussions (équipes & direct) et propose ou envoie une réponse IA contextuelle.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setAutoReplyEnabled((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-bold transition ${
                  autoReplyEnabled
                    ? 'bg-emerald-600 text-white shadow'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Zap className="h-4 w-4" />
                {autoReplyEnabled ? 'Auto-Réponse IA : ACTIVÉE' : 'Activer Auto-Réponse IA'}
              </button>
              <button
                type="button"
                onClick={scanQuestions}
                disabled={loadingQuestions}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingQuestions ? 'animate-spin' : ''}`} /> Actualiser
              </button>
            </div>
          </div>

          {loadingQuestions ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Analyse des conversations étudiantes en cours…
            </div>
          ) : questions.length ? (
            <div className="space-y-4">
              {questions.map((item) => (
                <div key={item.key} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        <Users className="h-3 w-3" /> {item.senderName}
                      </span>
                      <span className="text-xs font-semibold text-slate-600">{item.projectTitle}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                        {item.channel === 'DIRECT' ? 'Direct' : 'Équipe'}
                      </span>
                    </div>
                    {item.isExplicitQuestion && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                        Question détectée
                      </span>
                    )}
                  </div>

                  <div className="rounded-2xl bg-slate-50 p-3.5 text-sm text-slate-800">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Message étudiant</p>
                    <p className="mt-1">{item.question}</p>
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                      <Bot className="h-3.5 w-3.5" /> Réponse suggérée par l’IA (modifiable)
                    </label>
                    <textarea
                      rows={3}
                      value={replyDrafts[item.key] || ''}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [item.key]: e.target.value }))}
                      className="w-full rounded-2xl border border-emerald-200 bg-emerald-50/30 p-3 text-sm text-slate-800 outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={regeneratingId === item.key}
                      onClick={async () => {
                        setRegeneratingId(item.key);
                        try {
                          const { data } = await api.post('/projects/ai/reply-student', {
                            question: item.question,
                            studentName: item.senderName,
                            projectTitle: item.projectTitle,
                            deadline: item.deadline || '',
                            teamProgress: item.teamProgress || '',
                          });
                          if (data?.reply) {
                            setReplyDrafts((prev) => ({ ...prev, [item.key]: data.reply }));
                          }
                        } catch (e) {
                          showToast(safeErrorMessage(e, 'Impossible de régénérer avec Gemini.'), 'error');
                        } finally {
                          setRegeneratingId('');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <Wand2 className="h-3.5 w-3.5" /> {regeneratingId === item.key ? 'Génération…' : 'Régénérer Gemini'}
                    </button>
                    <button
                      type="button"
                      disabled={sendingId === item.key}
                      onClick={() => sendReply(item)}
                      className="inline-flex items-center gap-2 rounded-2xl bg-[#0c5d3e] px-4 py-2 text-xs font-bold text-white shadow transition hover:bg-[#09472f] disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" /> Envoyer la réponse
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
              <MessageSquare className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="mt-3 text-sm font-bold text-slate-800">Aucune question en attente</p>
              <p className="mt-1 text-xs text-slate-500">Tous les échanges récents avec vos étudiants ont déjà reçu une réponse.</p>
            </div>
          )}

          {autoRepliedLog.length > 0 && (
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900">Journal des réponses automatiques</h4>
              <ul className="mt-2.5 space-y-2">
                {autoRepliedLog.map((entry) => (
                  <li key={entry.id} className="rounded-2xl bg-white p-3 text-xs text-slate-700 shadow-sm">
                    <span className="font-bold text-emerald-800">{entry.to}</span> ({entry.project}) : {entry.reply}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default ProfAiAssistant;
