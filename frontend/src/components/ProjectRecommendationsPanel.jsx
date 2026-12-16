import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Clock3, Filter, LoaderCircle, Search, Users, FileText, Circle, Check } from 'lucide-react';
import api from '../api/client';
import { askText, confirmAction, showToast } from '../lib/alerts';
import { safeErrorMessage } from '../lib/safeErrorMessage';

const statusLabel = { PENDING: 'En attente', APPROVED: 'Approuvée', REJECTED: 'Refusée' };

function scoreProject(project, skillLevels) {
  const requirements = project.requirements || [];
  if (!requirements.length) return { score: 0, missing: [], breakdown: [] };
  const breakdown = requirements.map((requirement) => {
    const level = skillLevels.get(requirement.skillId) || 0;
    return { ...requirement, level, matched: level > 0 };
  });
  return { score: Math.round(breakdown.filter((item) => item.matched).length / breakdown.length * 100), missing: [], breakdown };
}

const progressState = (app, milestoneId) => app?.milestoneProgress?.[milestoneId] || 'NOT_STARTED';

export const ProjectRecommendationsPanel = ({ user }) => {
  const [projects, setProjects] = useState([]);
  const [skills, setSkills] = useState([]);
  const [mySkills, setMySkills] = useState([]);
  const [students, setStudents] = useState([]);
  const [applications, setApplications] = useState([]);
  const applicationsRef = useRef([]);
  const [team, setTeam] = useState({});
  const [teamSkills, setTeamSkills] = useState({});
  const [loadingTeam, setLoadingTeam] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [savingMilestone, setSavingMilestone] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try {
      const [projectsRes, skillsRes, mineRes, appsRes, studentsRes] = await Promise.all([
        api.get('/projects/published'), api.get('/skills'), api.get('/students/me/skills'), api.get('/projects/applications/mine'), api.get('/users/students'),
      ]);
      setProjects(projectsRes.data); setSkills(skillsRes.data); setMySkills(mineRes.data); setApplications(appsRes.data); applicationsRef.current = appsRes.data; setStudents(studentsRes.data);
      setTeam((previous) => ({ ...previous, [user.id]: [user.id] }));
      const ownLevels = new Map(mineRes.data.map((skill) => [skill.skillId, Number(skill.proficiencyLevel) || 0]));
      setTeamSkills(Object.fromEntries(projectsRes.data.filter((project) => project.minTeamSize > 1 || project.maxTeamSize > 1).map((project) => [project.id, ownLevels])));
    } catch (err) { setError(safeErrorMessage(err, 'Impossible de charger les sujets et votre profil.')); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [user.id]);
  useEffect(() => {
    const refreshApplications = async () => {
      try {
        const next = (await api.get('/projects/applications/mine')).data;
        const previous = new Map(applicationsRef.current.map((application) => [application.id, application.status]));
        if (next.some((application) => previous.has(application.id) && previous.get(application.id) !== application.status)) setNotice('Mise à jour : le statut d’une candidature a changé.');
        applicationsRef.current = next;
        setApplications(next);
      } catch { /* the current application state remains visible while the service is unavailable */ }
    };
    const timer = window.setInterval(refreshApplications, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const mine = useMemo(() => new Map(mySkills.map((skill) => [skill.skillId, skill.proficiencyLevel])), [mySkills]);
  const catalog = useMemo(() => new Map(skills.map((skill) => [skill.id, skill])), [skills]);
  const categories = useMemo(() => ['ALL', ...new Set(skills.map((skill) => skill.category))], [skills]);
  const projectCatalog = useMemo(() => [...new Map([...projects, ...applications.map((application) => application.project).filter(Boolean)].map((project) => [project.id, project])).values()], [projects, applications]);
  const visible = useMemo(() => projectCatalog.map((project) => ({ project, match: scoreProject(project, teamSkills[project.id] || mine) }))
    .filter(({ project, match }) => {
      const term = search.trim().toLowerCase();
      const inCategory = category === 'ALL' || project.requirements?.some((requirement) => catalog.get(requirement.skillId)?.category === category);
      return inCategory && (!term || `${project.title} ${project.description || ''}`.toLowerCase().includes(term));
    }).sort((a, b) => b.match.score - a.match.score), [projectCatalog, mine, search, category, catalog, teamSkills]);

  const fetchTeamSkills = async (project, memberIds) => {
    setLoadingTeam(project.id);
    try {
      const profiles = await Promise.all(memberIds.map(async (memberId) => memberId === user.id ? mySkills : (await api.get(`/students/${memberId}/skills`)).data));
      const maxLevels = new Map();
      profiles.flat().forEach((skill) => maxLevels.set(skill.skillId, Math.max(maxLevels.get(skill.skillId) || 0, Number(skill.proficiencyLevel) || 0)));
      setTeamSkills((previous) => ({ ...previous, [project.id]: maxLevels }));
    } catch { setError('Impossible de charger les compétences de tous les membres de l’équipe.'); }
    finally { setLoadingTeam(''); }
  };

  const setTeamValue = (project, memberId, checked) => {
    const current = team[project.id] || [user.id];
    if (memberId === user.id && !checked) return;
    const next = checked ? [...new Set([...current, memberId])] : current.filter((id) => id !== memberId);
    if (next.length > project.maxTeamSize) return;
    setTeam((previous) => ({ ...previous, [project.id]: next }));
    fetchTeamSkills(project, next);
  };

  const apply = async (project) => {
    setBusy(project.id); setError(''); setNotice('');
    const memberIds = team[project.id] || [user.id];
    const group = project.minTeamSize > 1 || project.maxTeamSize > 1;
    let teamName = null;
    if (group) {
      const answer = await askText({ title: 'Nom de votre équipe', text: 'Ce nom sera visible par le professeur.', placeholder: 'Ex. Team Innovators', required: true, confirmText: 'Continuer' });
      if (!answer.confirmed) { setBusy(''); return; }
      teamName = answer.value;
    }
    if (memberIds.length < project.minTeamSize || memberIds.length > project.maxTeamSize) {
      setError(`Choisissez entre ${project.minTeamSize} et ${project.maxTeamSize} membres avant d’envoyer la candidature.`); setBusy(''); return;
    }
    const confirmed = await confirmAction({ title: 'Envoyer votre candidature ?', text: `Votre demande pour « ${project.title} » sera transmise au professeur.`, confirmText: 'Envoyer la candidature' });
    if (!confirmed) { setBusy(''); return; }
    try {
      await api.post(`/projects/${project.id}/visit`).catch(() => {});
      await api.post(`/projects/${project.id}/applications`, { teamName, memberIds });
      setNotice(`Votre candidature pour « ${project.title} » a été envoyée.`);
      showToast('Candidature envoyée.');
      await load();
    } catch (err) { const message = safeErrorMessage(err, 'La candidature n’a pas pu être envoyée.'); setError(message); showToast(message, 'error'); }
    finally { setBusy(''); }
  };

  const updateMilestone = async (application, milestone) => {
    const current = progressState(application, milestone.id);
    const next = current === 'NOT_STARTED' ? 'IN_PROGRESS' : current === 'IN_PROGRESS' ? 'COMPLETED' : 'NOT_STARTED';
    const key = `${application.id}:${milestone.id}`;
    setSavingMilestone(key); setError('');
    try {
      await api.post(`/projects/${application.projectId}/visit`).catch(() => {});
      const { data } = await api.patch(`/projects/applications/${application.id}/milestones`, { milestoneId: milestone.id, status: next });
      setApplications((previous) => previous.map((item) => item.id === data.id ? data : item));
    } catch (err) { setError(safeErrorMessage(err, 'Impossible d’enregistrer cet avancement.')); }
    finally { setSavingMilestone(''); }
  };

  const openProjectPdf = async (project) => {
    try {
      const { data } = await api.get(`/projects/${project.id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(data); window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch { setError('Impossible d’ouvrir le PDF de description de ce projet.'); }
  };

  return (
    <section className="md:col-span-2 space-y-5">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">Projets</h2><p className="mt-1 text-sm text-slate-500">Les projets sont rapprochés de vos compétences. Après approbation, suivez les étapes avec votre équipe.</p></div><span className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">{mySkills.length} compétence{mySkills.length === 1 ? '' : 's'} dans mon profil</span></div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row"><label className="relative flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un sujet…" className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500" /></label><label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3"><Filter className="h-4 w-4 text-slate-400" /><select value={category} onChange={(e) => setCategory(e.target.value)} className="min-w-36 bg-transparent py-2 text-sm text-slate-700 outline-none">{categories.map((item) => <option key={item} value={item}>{item === 'ALL' ? 'Toutes compétences' : item.replace('_', ' / ')}</option>)}</select></label></div>
      </div>
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}{notice && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}
      {loading ? <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-500"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin" />Chargement des sujets…</div>
      : visible.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><BookOpenEmpty /><p className="mt-3 text-sm font-semibold text-slate-700">Aucun sujet publié pour ces filtres</p><p className="mt-1 text-xs text-slate-500">Les nouveaux projets de vos professeurs s’afficheront ici.</p></div>
      : <div className="space-y-4">{visible.map(({ project, match }) => {
        const group = project.minTeamSize > 1 || project.maxTeamSize > 1;
        const members = team[project.id] || [user.id];
        const app = applications.find((application) => application.projectId === project.id);
        return <article key={project.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">{project.academicYear}</span><span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600"><Users className="h-3 w-3" /> {project.minTeamSize === project.maxTeamSize ? `${project.minTeamSize}` : `${project.minTeamSize}–${project.maxTeamSize}`} membre(s)</span></div><h3 className="mt-3 text-base font-bold text-slate-900">{project.title}</h3><p className="mt-1 text-sm leading-6 text-slate-600">{project.description || 'Aucune description fournie.'}</p></div><div className="min-w-[86px] rounded-2xl bg-indigo-50 px-4 py-3 text-center"><span className="block text-2xl font-bold text-indigo-800">{match.score}%</span><span className="text-[10px] font-semibold text-indigo-600">{group ? 'MATCH ÉQUIPE' : 'MATCH'}</span></div></div>
          {project.descriptionPdfName && <button type="button" onClick={() => openProjectPdf(project)} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800"><FileText className="h-4 w-4" />PDF du projet : {project.descriptionPdfName}</button>}
          {project.requirements?.length > 0 && <div className="mt-4"><p className="mb-2 text-xs font-semibold text-slate-500">Compétences utiles</p><div className="flex flex-wrap gap-2">{match.breakdown.map((item) => { const skill = catalog.get(item.skillId); return <span key={item.skillId} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${item.matched ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-600'}`}><span>{skill?.name || 'Compétence'}</span>{item.matched && <Check className="h-3 w-3" />}</span>; })}</div></div>}
          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 text-xs text-slate-500"><span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" /> {project.submissionDeadline ? `Date limite : ${new Date(project.submissionDeadline).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Pas de date limite'}</span></div>
          {group && !app && <div className="mt-4 rounded-xl bg-slate-50 p-4"><div className="flex items-center justify-between gap-3"><div><h4 className="text-sm font-semibold text-slate-800">Composer l’équipe</h4><p className="mt-1 text-xs text-slate-500">Choisissez vos coéquipiers après avoir confirmé leur accord. {members.length}/{project.maxTeamSize} sélectionnés.</p></div><Users className="h-5 w-5 text-slate-400" /></div><div className="mt-3 grid max-h-44 gap-2 overflow-auto sm:grid-cols-2">{students.map((student) => <label key={student.id} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${student.id === user.id ? 'border-indigo-200 bg-indigo-50' : 'border-slate-200 bg-white'}`}><input type="checkbox" checked={members.includes(student.id)} disabled={student.id !== user.id && !members.includes(student.id) && members.length >= project.maxTeamSize} onChange={(e) => setTeamValue(project, student.id, e.target.checked)} /><span className="font-medium text-slate-700">{student.firstName} {student.lastName}{student.id === user.id ? ' (moi)' : ''}</span></label>)}</div>{loadingTeam === project.id && <p className="mt-2 text-xs text-slate-500">Recalcul du score de l’équipe…</p>}</div>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">{app ? <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${app.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-800' : app.status === 'REJECTED' ? 'bg-slate-100 text-slate-600' : 'bg-amber-50 text-amber-800'}`}>Candidature : {statusLabel[app.status] || app.status}{app.decisionNote ? ` · ${app.decisionNote}` : ''}</span> : <span className="text-xs text-slate-500">{group ? 'Candidature d’équipe' : 'Candidature individuelle'}</span>}{!app && <button type="button" onClick={() => apply(project)} disabled={busy === project.id || (group && members.length < project.minTeamSize)} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45">{busy === project.id ? 'Envoi…' : 'Candidater'}<ArrowUpRight className="h-4 w-4" /></button>}</div>
          {app?.status === 'APPROVED' && (app.project?.milestones || project.milestones || []).length > 0 && <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4"><div className="mb-3 flex items-center justify-between gap-3"><h4 className="text-sm font-semibold text-slate-800">Avancement de l’équipe</h4><span className="text-xs text-slate-500">Cliquez sur une étape pour changer son état</span></div><div className="space-y-2">{(app.project?.milestones || project.milestones || []).map((milestone, index) => { const status = progressState(app, milestone.id); const style = status === 'COMPLETED' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : status === 'IN_PROGRESS' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-slate-200 bg-white text-slate-600'; const label = status === 'COMPLETED' ? 'Terminée' : status === 'IN_PROGRESS' ? 'En cours' : 'À faire'; return <button key={milestone.id} type="button" role="checkbox" aria-checked={status === 'IN_PROGRESS' ? 'mixed' : status === 'COMPLETED'} disabled={savingMilestone === `${app.id}:${milestone.id}`} onClick={() => updateMilestone(app, milestone)} className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition disabled:opacity-60 ${style}`}><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/80 text-xs font-bold">{status === 'COMPLETED' ? <Check className="h-4 w-4" /> : status === 'IN_PROGRESS' ? '…' : <Circle className="h-3.5 w-3.5" />}</span><span className="flex-1 text-sm font-medium">{index + 1}. {milestone.title}</span><span className="text-[11px] font-semibold">{label}</span></button>; })}</div></div>}
        </article>;
      })}</div>}
    </section>
  );
};

const BookOpenEmpty = () => <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500"><CheckCircle2 className="h-5 w-5" /></span>;
