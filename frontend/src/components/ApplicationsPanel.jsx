import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, ClipboardList, Download, FileText, LayoutGrid, List, LoaderCircle, RefreshCw, Search, ShieldAlert, UserRound, Users, X } from 'lucide-react';
import api from '../api/client';

const STATUS = {
  PENDING: { label: 'À examiner', tone: 'bg-amber-50 text-amber-800 border-amber-200' },
  APPROVED: { label: 'Approuvée', tone: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  REJECTED: { label: 'Refusée', tone: 'bg-slate-100 text-slate-700 border-slate-200' },
};

function evaluate(project, members) {
  const requirements = project.requirements || [];
  if (!requirements.length) return { score: 0, blocked: false, missing: [], breakdown: [] };
  const levels = new Map();
  members.forEach((member) => (member.skills || []).forEach((skill) => {
    levels.set(skill.skillId, Math.max(levels.get(skill.skillId) || 0, Number(skill.proficiencyLevel) || 0));
  }));
  const breakdown = requirements.map((requirement) => {
    const level = levels.get(requirement.skillId) || 0;
    const ratio = Math.min(1, level / requirement.minimumLevel);
    return { ...requirement, level, ratio };
  });
  const weightTotal = breakdown.reduce((sum, item) => sum + Number(item.weight), 0);
  const score = weightTotal ? Math.round(breakdown.reduce((sum, item) => sum + item.ratio * Number(item.weight), 0) / weightTotal * 100) : 0;
  const missing = breakdown.filter((item) => item.mandatory && item.level < item.minimumLevel);
  return { score, blocked: missing.length > 0, missing, breakdown };
}

export const ApplicationsPanel = ({ projects, onDecision, onStatsChange }) => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useState('table');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [decisionId, setDecisionId] = useState('');
  const [expanded, setExpanded] = useState(null);

  const load = async (quiet = false) => {
    if (quiet) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const skillResponse = await api.get('/skills');
      const names = Object.fromEntries(skillResponse.data.map((skill) => [skill.id, skill.name]));
      const candidatesByProject = await Promise.all(projects.map(async (project) => {
        if (!['PUBLISHED', 'ASSIGNED', 'COMPLETED'].includes(project.status)) return [];
        const response = await api.get(`/projects/${project.id}/applications`);
        return response.data.map((application) => ({ application, project }));
      }));
      const candidates = candidatesByProject.flat();
      const memberIds = [...new Set(candidates.flatMap(({ application }) => application.memberIds || [application.applicantId]))];
      const profiles = await Promise.all(memberIds.map(async (id) => {
        try {
          const [profile, skillResponse] = await Promise.all([api.get(`/users/${id}`), api.get(`/students/${id}/skills`)]);
          return [id, { profile: profile.data, skills: skillResponse.data }];
        } catch { return [id, { profile: null, skills: [] }]; }
      }));
      const profileMap = new Map(profiles);
      const enriched = candidates.map(({ application, project }) => {
        const members = (application.memberIds || [application.applicantId]).map((id) => ({ id, ...profileMap.get(id) }));
        return { application, project, members, match: evaluate(project, members), skillNames: names };
      });
      enriched.sort((a, b) => b.match.score - a.match.score || new Date(a.application.submittedAt) - new Date(b.application.submittedAt));
      setRows(enriched);
      onStatsChange?.({ total: enriched.length, pending: enriched.filter(({ application }) => application.status === 'PENDING').length });
    } catch (err) {
      setError(err.response?.data?.message || 'Impossible de charger les candidatures.');
    } finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => { load(); /* fetch the selected projects and their submitted applications */ }, [projects]);

  const visible = useMemo(() => rows.filter(({ application, project, members }) => {
    const statusOk = statusFilter === 'ALL' || application.status === statusFilter;
    const term = search.trim().toLowerCase();
    const text = [project.title, application.applicantName, application.applicantEmail, application.teamName, ...members.map((m) => `${m.profile?.firstName || ''} ${m.profile?.lastName || ''} ${m.profile?.email || ''}`)].join(' ').toLowerCase();
    return statusOk && (!term || text.includes(term));
  }), [rows, statusFilter, search]);

  const decide = async (row, status) => {
    const note = status === 'REJECTED' ? window.prompt('Ajoutez un retour pour le candidat (facultatif) :', '') : '';
    if (note === null) return;
    setDecisionId(row.application.id);
    setError('');
    try {
      await api.patch(`/projects/applications/${row.application.id}/decision`, { status, note });
      await load(true);
      onDecision?.();
    } catch (err) { setError(err.response?.data?.message || 'La décision n’a pas pu être enregistrée.'); }
    finally { setDecisionId(''); }
  };

  const exportCsv = () => {
    const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const lines = [['Projet','Candidat','Email','Équipe','Membres','Score','Veto','Statut','Date de candidature'], ...visible.map(({ application, project, members, match }) => [project.title, application.applicantName, application.applicantEmail, application.teamName || '', members.map((m) => `${m.profile?.firstName || ''} ${m.profile?.lastName || ''}`.trim() || m.id).join(' / '), `${match.score}%`, match.blocked ? 'Oui' : 'Non', STATUS[application.status]?.label || application.status, new Date(application.submittedAt).toLocaleDateString('fr-FR')])];
    const blob = new Blob([`\ufeff${lines.map((line) => line.map(escape).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'candidatures-professeur.csv'; link.click(); URL.revokeObjectURL(url);
  };

  const counts = { PENDING: rows.filter((r) => r.application.status === 'PENDING').length, APPROVED: rows.filter((r) => r.application.status === 'APPROVED').length, REJECTED: rows.filter((r) => r.application.status === 'REJECTED').length };
  const statusChip = (status) => <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${STATUS[status]?.tone || STATUS.PENDING.tone}`}>{STATUS[status]?.label || status}</span>;
  const renderCard = (row) => <ApplicationCard key={row.application.id} row={row} statusChip={statusChip} expanded={expanded === row.application.id} onExpand={() => setExpanded(expanded === row.application.id ? null : row.application.id)} onDecide={decide} busy={decisionId === row.application.id} />;
  const content = loading
    ? <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-14 text-sm text-slate-500"><LoaderCircle className="mr-2 h-4 w-4 animate-spin" />Chargement des candidatures…</div>
    : !visible.length
      ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center"><ClipboardEmpty /><h3 className="mt-3 text-sm font-semibold text-slate-800">{rows.length ? 'Aucun résultat avec ces filtres' : 'Pas encore de candidature'}</h3><p className="mt-1 text-xs text-slate-500">Les dossiers envoyés par les étudiants apparaîtront ici, classés par score de compatibilité.</p></div>
      : view === 'kanban'
        ? <div className="grid gap-4 xl:grid-cols-3">{[['PENDING','À examiner'],['APPROVED','Approuvées'],['REJECTED','Refusées']].map(([status,title]) => <div key={status} className="min-h-60 rounded-2xl border border-slate-200 bg-slate-100/70 p-3"><div className="mb-3 flex items-center justify-between px-1"><h3 className="text-sm font-bold text-slate-700">{title}</h3><span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-500">{visible.filter((r) => r.application.status === status).length}</span></div><div className="space-y-3">{visible.filter((r) => r.application.status === status).map(renderCard)}</div></div>)}</div>
        : <div className="space-y-3">{visible.map(renderCard)}</div>;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-bold text-slate-900">Candidatures reçues</h2><p className="mt-1 text-sm text-slate-600">Classement pondéré, vérification des critères obligatoires et décision par sujet.</p></div><div className="flex gap-2"><button type="button" onClick={exportCsv} disabled={!visible.length} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"><Download className="h-4 w-4" /> Exporter CSV</button><button type="button" onClick={() => window.print()} disabled={!visible.length} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"><FileText className="h-4 w-4" /> Imprimer / PDF</button></div></div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{[['PENDING','À examiner','text-amber-800 bg-amber-50'],['APPROVED','Approuvées','text-emerald-800 bg-emerald-50'],['REJECTED','Refusées','text-slate-700 bg-slate-100']].map(([key,label,tone]) => <div key={key} className="flex items-center justify-between rounded-2xl border border-slate-200/70 bg-white px-4 py-3 shadow-sm"><span className="text-sm font-medium text-slate-600">{label}</span><span className={`rounded-lg px-3 py-1 text-sm font-bold ${tone}`}>{counts[key]}</span></div>)}</div>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"><label className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Chercher un projet ou un candidat…" className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500" /></label><select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700"><option value="ALL">Tous les statuts</option><option value="PENDING">À examiner</option><option value="APPROVED">Approuvées</option><option value="REJECTED">Refusées</option></select><div className="flex rounded-xl bg-slate-100 p-1"><button type="button" onClick={() => setView('table')} aria-label="Vue liste" className={`rounded-lg p-2 ${view === 'table' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-500'}`}><List className="h-4 w-4" /></button><button type="button" onClick={() => setView('kanban')} aria-label="Vue Kanban" className={`rounded-lg p-2 ${view === 'kanban' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-500'}`}><LayoutGrid className="h-4 w-4" /></button></div><button type="button" onClick={() => load(true)} aria-label="Actualiser les candidatures" className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /></button></div>
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {content}
    </section>
  );
};

const ClipboardEmpty = () => <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500"><ClipboardList className="h-5 w-5" /></span>;

function ApplicationCard({ row, statusChip, expanded, onExpand, onDecide, busy }) {
  const { application, project, members, match } = row;
  return <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><button type="button" onClick={onExpand} className="flex min-w-0 flex-1 items-start gap-3 text-left"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${match.blocked ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>{members.length > 1 ? <Users className="h-5 w-5" /> : <UserRound className="h-5 w-5" />}</span><span className="min-w-0"><span className="block truncate text-sm font-bold text-slate-900">{application.teamName || application.applicantName}</span><span className="mt-0.5 block truncate text-xs text-slate-500">{members.length > 1 ? `${members.length} membres` : application.applicantEmail} · {project.title}</span></span></button><div className="flex items-center gap-2">{statusChip(application.status)}<span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${match.blocked ? 'bg-red-50 text-red-700' : match.score >= 85 ? 'bg-emerald-50 text-emerald-800' : match.score >= 70 ? 'bg-blue-50 text-blue-800' : match.score >= 50 ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>{match.score}%</span></div></div>
    {match.blocked && <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /><span>Bloqué par critère obligatoire : {match.missing.map((item) => `niveau ${item.minimumLevel} requis (niveau ${item.level})`).join(' · ')}</span></div>}
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-1.5">{match.breakdown.slice(0,5).map((item) => <span key={item.skillId} className={`rounded-full px-2 py-1 text-[10px] font-medium ${item.level >= item.minimumLevel ? 'bg-emerald-50 text-emerald-800' : item.mandatory ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>Niv. {item.level}/{item.minimumLevel}{item.mandatory ? ' · veto' : ''}</span>)}</div><div className="flex items-center gap-2">{application.status === 'PENDING' && <><button type="button" disabled={busy} onClick={() => onDecide(row, 'REJECTED')} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><X className="h-3.5 w-3.5" /> Refuser</button><button type="button" disabled={busy || match.blocked} title={match.blocked ? 'Une compétence obligatoire est manquante' : 'Valider la candidature'} onClick={() => onDecide(row, 'APPROVED')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45"><Check className="h-3.5 w-3.5" /> {busy ? 'Enregistrement…' : 'Approuver'}</button></>}</div></div>
    {expanded && <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-[1.1fr_1fr]"><div><h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Candidat{members.length > 1 ? 's' : ''}</h4><ul className="mt-2 space-y-2">{members.map((member) => <li key={member.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs"><div className="flex items-center justify-between gap-2"><span className="font-semibold text-slate-800">{member.profile ? `${member.profile.firstName} ${member.profile.lastName}` : member.id}</span><span className="text-slate-500">{member.profile?.studentIdentifier || member.profile?.email || ''}</span></div>{member.profile?.bio && <p className="mt-1.5 leading-5 text-slate-600">{member.profile.bio}</p>}<div className="mt-2 flex flex-wrap gap-1">{(member.skills || []).map((skill) => <span key={skill.skillId} className="rounded-full bg-white px-2 py-1 text-[10px] text-slate-600">{row.skillNames?.[skill.skillId] || skill.skillName} · {skill.proficiencyLevel}/5</span>)}</div></li>)}</ul>{application.decisionNote && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">Retour : {application.decisionNote}</p>}</div><div><h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Détail du matching</h4><p className="mt-1 text-[11px] text-slate-400">Pour chaque compétence, le meilleur niveau du groupe est retenu.</p><ul className="mt-2 space-y-1.5">{match.breakdown.map((item) => <li key={item.skillId} className="flex items-center justify-between gap-2 text-xs"><span className="text-slate-700">{row.skillNames?.[item.skillId] || 'Compétence'}</span><span className={item.level >= item.minimumLevel ? 'font-semibold text-emerald-700' : item.mandatory ? 'font-semibold text-red-700' : 'font-semibold text-amber-700'}>{item.level} / {item.minimumLevel} · poids {Number(item.weight).toFixed(2)}</span></li>)}</ul><p className="mt-3 text-[11px] text-slate-400">Soumise le {new Date(application.submittedAt).toLocaleString('fr-FR')}</p></div></div>}
  </article>;
}
