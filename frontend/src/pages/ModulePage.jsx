import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookOpen, Download, FileText, FlaskConical, FolderKanban } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { ModuleProjectsSection } from '../components/ModuleProjectsSection';
import StudentDirectMessages from '../components/StudentDirectMessages';
import { assignCardHues } from '../utils/cardColors';
import api from '../api/client';

const SECTIONS = [
  { key: 'cours', label: 'Cours', icon: BookOpen, kind: 'COURS' },
  { key: 'projet', label: 'Projet', icon: FolderKanban, kind: 'PROJET' },
  { key: 'tps', label: 'TPs', icon: FlaskConical, kind: 'TP' },
];

export const ModulePage = () => {
  const navigate = useNavigate();
  const { professorId } = useParams();
  const [query] = useSearchParams();
  const moduleName = query.get('module') || '';
  const [section, setSection] = useState('cours');
  const [openedProject, setOpenedProject] = useState(null); // projet ouvert (vue titre + dossier)
  const [materials, setMaterials] = useState([]);
  const [professors, setProfessors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    setLoading(true); setError('');
    Promise.all([
      api.get('/modules', { params: { professorId, moduleName } }),
      api.get('/users/me/professors').catch(() => ({ data: [] })),
    ])
      .then(([{ data }, profRes]) => {
        if (!alive) return;
        setMaterials(data);
        setProfessors(profRes.data || []);
      })
      .catch(() => alive && setError('Les ressources de ce module sont momentanément indisponibles.'))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [professorId, moduleName]);
  const current = SECTIONS.find((item) => item.key === section) || SECTIONS[0];
  // Même teinte que la carte cliquée : transmise par le tableau de bord,
  // sinon (lien direct) recalculée sur la même liste de cartes que lui
  const passedHue = useLocation().state?.hue;
  const [computedHue, setComputedHue] = useState();
  useEffect(() => {
    if (passedHue !== undefined) return undefined;
    let alive = true;
    setComputedHue(undefined);
    api.get('/users/me/professors')
      .then(({ data }) => {
        const keys = data.flatMap((p) => p.modules.map((module) => `${p.id}|${module}`));
        if (alive) setComputedHue(assignCardHues(keys)[`${professorId}|${moduleName}`]);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [passedHue, professorId, moduleName]);
  const hue = passedHue ?? computedHue;
  const isProject = current.key === 'projet';
  const inProject = isProject && Boolean(openedProject);
  const changeSection = (key) => { setSection(key); setOpenedProject(null); };
  const visible = useMemo(() => materials.filter((item) => item.kind === current.kind), [materials, current.kind]);
  const openPdf = async (material) => {
    try {
      const { data } = await api.get(`/modules/materials/${material.id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(data); window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch { setError('Impossible d’ouvrir ce PDF.'); }
  };

  return <div className="module-page-root min-h-screen bg-[#eaf4ee] flex flex-col">
    <Navbar hideSearch accentHue={hue} onBack={() => (inProject ? setOpenedProject(null) : navigate('/'))} moduleNav={{ items: SECTIONS, active: section, onSelect: changeSection }} />
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-8 sm:px-6">
      {!isProject && <header><p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Espace étudiant · Ressources du cours</p><h1 className="mt-1 text-2xl font-bold text-slate-900">{moduleName || 'Module'}</h1></header>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {isProject && <ModuleProjectsSection professorId={professorId} moduleName={moduleName} hue={hue} selected={openedProject} onSelect={setOpenedProject} />}
      {inProject ? null : loading ? (isProject ? null : <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Chargement des ressources…</p>) : visible.length ? <div className="space-y-3">{visible.map((item) => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-bold text-slate-900">{item.title}</h2>{item.description && <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{item.description}</p>}{item.pdfName && <button type="button" onClick={() => openPdf(item)} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"><FileText className="h-4 w-4" />{item.pdfName}<Download className="h-4 w-4" /></button>}</article>)}</div> : isProject ? null : <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Aucune ressource publiée dans la section « {current.label} » pour le moment.</p>}
    </main>
    {!inProject && professors.length > 0 && <StudentDirectMessages professors={professors} initialProfessorId={professorId} />}
  </div>;
};

export default ModulePage;
