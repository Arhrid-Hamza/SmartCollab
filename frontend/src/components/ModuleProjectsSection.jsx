import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { FileText, GraduationCap, Users } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import Counter from './Counter';
import Folder from './Folder';
import FoldText from './FoldText';
import ProjectWelcome from './ProjectWelcome';
import ProjectGroupsCard from './ProjectGroupsCard';
import ScrollHint from './ScrollHint';
import appLogo from '../assets/emsicollab-logo.png';
import './ModuleProjects.css';

const dateFr = (value) =>
  value ? new Date(value).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
// Temps restant (ms) avant une date, recalculé chaque seconde
const useRemaining = (deadline) => {
  const target = deadline ? new Date(deadline).getTime() : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (target === null) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [target]);
  return target === null ? null : Math.max(0, target - now);
};

// Crono animé (Counter) : size "md" = dans la carte Projet, "sm" = dans une ligne du tableau
const Countdown = ({ deadline, hue, size = 'md' }) => {
  const remaining = useRemaining(deadline);
  const small = size === 'sm';
  if (remaining === 0) {
    return <span className={`font-semibold text-red-600 ${small ? 'text-xs' : 'text-sm'}`}>Date limite dépassée</span>;
  }
  const total = Math.floor((remaining ?? 0) / 1000);
  const units = [
    [Math.floor(total / 86400), 'Jours'],
    [Math.floor((total % 86400) / 3600), 'Heures'],
    [Math.floor((total % 3600) / 60), 'Minutes'],
    [total % 60, 'Secondes'],
  ];
  const tile = { background: `hsl(${hue} 62% 20%)`, borderRadius: '0.16em', padding: '0 0.1em', boxShadow: `inset 0 1px 0 hsl(${hue} 60% 40% / 0.5)` };

  return (
    <div className={`flex items-start ${small ? 'justify-start gap-1' : 'justify-center gap-1.5 sm:gap-3'}`}>
      {units.map(([value, unit], i) => (
        <React.Fragment key={unit}>
          <div className="flex flex-col items-center gap-1">
            <Counter
              value={value}
              minDigits={2}
              fontSize={small ? '17px' : 'clamp(20px, 4.5vw, 32px)'}
              fontWeight={700}
              textColor="#fff"
              gap={small ? 2 : 3}
              padding={small ? 6 : 10}
              duration={0.6}
              digitStyle={tile}
            />
            <span className={`${small ? 'text-[9px]' : 'text-[11px]'} font-medium`} style={{ color: `hsl(${hue} 40% 30%)` }}>{unit}</span>
          </div>
          {i < units.length - 1 && (
            <span className={`font-bold ${small ? 'pt-[1px] text-sm' : 'pt-[0.3em] text-lg sm:text-2xl'}`} style={{ color: `hsl(${hue} 40% 45%)` }}>:</span>
          )}
        </React.Fragment>
      ))}
    </div>
  );
};

const dateTimeFr = (value) =>
  value ? new Date(value).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null;

// Un papier du dossier : titre centré en haut + contenu
const Paper = ({ title, hue, children }) => (
  <div className="mp-paper" style={{ '--mh': hue }}>
    <h4 className="mp-paper__title">{title}</h4>
    <span className="mp-paper__rule" />
    <div className="mp-paper__body">{children}</div>
  </div>
);

// Vue d'un projet : seulement le titre (gras, centré) et un dossier avec 3 papiers (Description, Règles, Compétences)
const ProjectDetail = ({ project, hue, skills, onOpenPdf }) => {
  const color = `hsl(${hue} 68% 30%)`; // même couleur que la navbar / la carte du professeur
  const catalog = useMemo(() => new Map(skills.map((skill) => [skill.id, skill])), [skills]);

  // Appartenance à un groupe de CE projet (lue côté serveur : elle survit à la déconnexion / au retour) :
  //   loading → on n'affiche encore ni dossier ni carte (évite un flash) | free → dossier + carte | member → page vide
  const { user: me } = useAuth();
  const [membership, setMembership] = useState('loading');
  useEffect(() => {
    let alive = true;
    setMembership('loading');
    api
      .get(`/students/projects/${project.id}/teams`)
      .then((res) => {
        if (!alive) return;
        const inTeam = (res.data || []).some((t) => (t.memberIds || []).includes(me?.id));
        setMembership(inTeam ? 'member' : 'free');
      })
      .catch(() => alive && setMembership('free'));
    return () => {
      alive = false;
    };
  }, [project.id, me?.id]);
  const deadline = dateTimeFr(project.submissionDeadline);
  const requirements = project.requirements || [];
  const shown = requirements.slice(0, 7);

  const items = useMemo(() => [
    <Paper key="description" title="Description" hue={hue}>
      <p className="mp-paper__clamp">{project.description?.trim() || 'Le professeur n’a pas encore rédigé de description pour ce projet.'}</p>
    </Paper>,
    <Paper key="regles" title="Règles" hue={hue}>
      <ul className="mp-paper__list">
        <li><b>Groupe :</b> minimum {project.minTeamSize}, maximum {project.maxTeamSize} étudiant{project.maxTeamSize > 1 ? 's' : ''}.</li>
        <li><b>Livraison :</b> {deadline ? `avant le ${deadline}.` : 'aucune date limite fixée pour le moment.'}</li>
        <li>Chaque fois que vous ouvrez le projet et avancez dessus, la carte du professeur met à jour la date de votre dernière visite.</li>
        <li>Respectez le cadre fixé par le professeur{project.descriptionPdfName ? ` (PDF « ${project.descriptionPdfName} »)` : ' dans le sujet'}.</li>
      </ul>
    </Paper>,
    <Paper key="competences" title="Compétences" hue={hue}>
      {requirements.length ? (
        <>
          <p className="mp-paper__lead">Compétences à respecter pour ce projet :</p>
          <ul className="mp-paper__list">
            {shown.map((req) => (
              <li key={req.skillId}>
                <b>{catalog.get(req.skillId)?.name || 'Compétence'}</b>
              </li>
            ))}
            {requirements.length > shown.length && <li>+ {requirements.length - shown.length} autre{requirements.length - shown.length > 1 ? 's' : ''}</li>}
          </ul>
        </>
      ) : (
        <p className="mp-paper__empty">Aucune compétence particulière n’est exigée pour ce projet.</p>
      )}
    </Paper>,
  ], [project, hue, deadline, requirements, shown, catalog]);

  return (
    <div className="flex flex-col items-center">
      {/* Indicateur « Scroll down » : disparaît dès que l'utilisateur scrolle */}
      {membership === 'free' && <ScrollHint hue={hue} />}

      {/* Titre du projet : animation FoldText (lettres qui se déplient) — masqué une fois dans un groupe */}
      {membership === 'free' && (
      <h1 className="m-0 text-center">
        <FoldText
          key={project.id}
          text={project.title}
          foldStyle="paper"
          splitBy="char"
          hinge="top"
          trigger="mount"
          foldAngle={92}
          duration={0.65}
          stagger={0.045}
          staggerFrom="start"
          ease="power3.out"
          loopDelay={1.4}
          hoverRefold
          refoldRadius={140}
          refoldAngle={45}
          perspective={700}
          creaseShading={0.55}
          fontSize="clamp(38px, 6vw, 72px)"
          fontWeight={800}
          color={`hsl(${hue} 70% 16%)`}
        />
      </h1>
      )}

      {membership === 'free' && (
        <>
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="mt-6 flex w-full flex-col items-center justify-center px-2 pb-10 pt-36"
        style={{ minHeight: 640 }}
      >
        <Folder
          key={project.id}
          label="Projet"
          items={items}
          logo={appLogo}
          mode="flap"
          variant="solid"
          layout="spread"
          color={color}
          paperColor="#ffffff"
          tabPosition="right"
          openOn="click"
          size={2}
          tilt={0.5}
          speed={1}
          bounce={0.4}
          peek
          intro
          draggable
          zoomOnClick
          theme="light"
        />
        <p className="mt-8 text-center text-sm" style={{ color: `hsl(${hue} 35% 30%)` }}>
          Cliquez sur le dossier pour l’ouvrir, puis sur un papier pour le lire.
        </p>
        {project.descriptionPdfName && (
          <button
            type="button"
            onClick={() => onOpenPdf(project)}
            className="mt-4 inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm font-semibold shadow-sm transition hover:shadow-md"
            style={{ borderColor: `hsl(${hue} 45% 80%)`, color: `hsl(${hue} 70% 22%)` }}
          >
            <FileText className="h-4 w-4" />
            Ouvrir le cadre du projet (PDF)
          </button>
        )}
      </motion.div>

      {/* Plus bas dans la page (scroll) : informations du groupe pour ce projet */}
      <ProjectGroupsCard key={project.id} project={project} hue={hue} onCreated={() => setMembership('member')} />
        </>
      )}

      {/* Déjà dans un groupe : espace du projet (leader : message de bienvenue animé ; membre : page fermée) */}
      {membership === 'member' && <ProjectWelcome hue={hue} project={project} />}
    </div>
  );
};

// Onglet « Projet » d'un module : carte projet + groupe, compte à rebours (si même date limite) et tableau des projets du professeur
export const ModuleProjectsSection = ({ professorId, moduleName, hue = 152, selected = null, onSelect }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [approved, setApproved] = useState([]);
  const [state, setState] = useState('loading'); // loading | ready | error
  const [allowed, setAllowed] = useState(false);
  const [projects, setProjects] = useState([]);
  const [skills, setSkills] = useState([]);
  const [pdfError, setPdfError] = useState('');

  useEffect(() => {
    let alive = true;
    setState('loading');
    Promise.all([api.get('/users/me/professors'), api.get('/projects/published'), api.get('/skills').catch(() => ({ data: [] })), api.get('/projects/applications/mine')])
      .then(async ([profs, published, catalog, applications]) => {
        if (!alive) return;
        setSkills(Array.isArray(catalog.data) ? catalog.data : []);
        // Condition : le professeur enseigne ce module au niveau ET au groupe de l'étudiant connecté
        // (auth-service ne renvoie que les professeurs dont l'affectation correspond à son niveau / groupe)
        const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
        const prof = profs.data.find((p) => same(p.id, professorId));
        const ok = Boolean(prof && (!moduleName || prof.modules.includes(moduleName)));
        const all = Array.isArray(published.data) ? published.data : [];
        const mine = ok ? all.filter((p) => same(p.professorId, professorId)) : [];
        const accepted = (applications.data || []).filter((item) => item.status === 'APPROVED' && same(item.project?.professorId, professorId));
        setApproved(accepted);
        const combined = [...new Map([...mine, ...accepted.map((item) => item.project).filter(Boolean)].map((project) => [project.id, project])).values()];
        setAllowed(ok);
        setProjects(combined);
        setState('ready');
      })
      .catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, [professorId, moduleName, user?.id]);

  // Compte à rebours uniquement si TOUS les projets ont la même date limite
  const sharedDeadline = useMemo(() => {
    if (!projects.length || projects.some((p) => !p.submissionDeadline)) return null;
    const times = new Set(projects.map((p) => new Date(p.submissionDeadline).getTime()));
    return times.size === 1 ? projects[0].submissionDeadline : null;
  }, [projects]);

  const header = (
    <motion.section
      initial={{ opacity: 0, y: -20, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl border p-5 shadow-sm"
      style={{ borderColor: `hsl(${hue} 45% 82%)`, background: `linear-gradient(135deg, hsl(${hue} 75% 94%), #fff 70%)` }}
    >
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-3 text-center">
        <h2 className="text-xl font-bold" style={{ color: `hsl(${hue} 70% 16%)` }}>Projet</h2>
        <div className="flex flex-wrap items-center justify-center gap-2 text-sm font-semibold">
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1" style={{ background: `hsl(${hue} 80% 90%)`, color: `hsl(${hue} 70% 22%)` }}>
            <Users className="h-4 w-4" />
            {user?.groupe ? `Groupe ${user.groupe}` : 'Groupe non renseigné'}
          </span>
          {user?.niveau && (
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1" style={{ background: `hsl(${hue} 80% 90%)`, color: `hsl(${hue} 70% 22%)` }}>
              <GraduationCap className="h-4 w-4" />
              {user.niveau}
            </span>
          )}
        </div>
      </div>
      {sharedDeadline && (
        <div className="mt-5 border-t pt-4" style={{ borderColor: `hsl(${hue} 45% 86%)` }}>
          <Countdown deadline={sharedDeadline} hue={hue} />
        </div>
      )}
    </motion.section>
  );

  if (state === 'loading') return <div className="space-y-4">{header}<p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Chargement des projets…</p></div>;
  if (state === 'error') return <div className="space-y-4">{header}<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">Les projets sont momentanément indisponibles.</p></div>;

  const openPdf = async (project) => {
    try {
      const { data } = await api.get(`/projects/${project.id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setPdfError('Impossible d’ouvrir le PDF de ce projet.');
    }
  };

  // Ouverture d'un projet : on note la visite (la carte du professeur affiche la date de dernière visite)
  const choose = (project) => {
    const application = approved.find((item) => item.projectId === project.id);
    if (application) { navigate(`/assigned-projects/${application.id}`); return; }
    if (moduleName) api.post('/students/me/visits', { professorId, module: moduleName }).catch(() => {});
    api.post(`/projects/${project.id}/visit`).catch(() => {});
    onSelect?.(project);
  };

  // Un projet est ouvert : on cache la carte et le tableau, il ne reste que le titre et le dossier
  const current = selected ? projects.find((p) => p.id === selected.id) || selected : null;
  if (current) {
    return (
      <>
        {pdfError && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{pdfError}</p>}
        <ProjectDetail project={current} hue={hue} skills={skills} onOpenPdf={openPdf} />
      </>
    );
  }

  const th = 'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide';
  return (
    <div className="space-y-4">
      {header}
      {projects.length ? (
        <motion.div
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-x-auto rounded-2xl border bg-white shadow-sm"
          style={{ borderColor: `hsl(${hue} 35% 85%)` }}
        >
          <table className="w-full min-w-[560px] text-sm">
            <thead style={{ background: `hsl(${hue} 70% 94%)`, color: `hsl(${hue} 65% 22%)` }}>
              <tr>
                <th className={th}>Titre du projet</th>
                <th className={`${th} text-center`}>Statut</th>
                <th className={`${th} text-center`}>Groupe min.</th>
                <th className={`${th} text-center`}>Groupe max.</th>
                <th className={th}>Date de création</th>
                {!sharedDeadline && <th className={th}>Date limite</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projects.map((p, i) => {
                return (
                  <motion.tr
                    key={p.id}
                    initial={{ opacity: 0, x: -18 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.45, delay: 0.7 + i * 0.09, ease: [0.22, 1, 0.36, 1] }}
                    onClick={() => choose(p)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), choose(p))}
                    tabIndex={0}
                    role="button"
                    aria-label={`Ouvrir le projet ${p.title}`}
                    className="cursor-pointer transition-colors hover:bg-slate-50/80 focus-visible:bg-slate-50 focus-visible:outline-none"
                  >
                    <td className="px-4 py-3 font-semibold text-slate-900">{p.title}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${p.status === 'ASSIGNED' ? 'bg-amber-100 text-amber-800' : p.status === 'COMPLETED' ? 'bg-green-100 text-green-800' : 'bg-emerald-100 text-emerald-800'}`}>
                        {p.status === 'ASSIGNED' ? 'Attribué' : p.status === 'COMPLETED' ? 'Terminé' : 'Publié'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center text-slate-700">{p.minTeamSize}</td>
                    <td className="px-4 py-3 text-center text-slate-700">{p.maxTeamSize}</td>
                    <td className="px-4 py-3 text-slate-600">{dateFr(p.createdAt)}</td>
                    {!sharedDeadline && (
                      <td className="px-4 py-3">
                        {p.submissionDeadline ? <Countdown deadline={p.submissionDeadline} hue={hue} size="sm" /> : <span className="text-slate-400">—</span>}
                      </td>
                    )}
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </motion.div>
      ) : (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          {allowed ? 'Aucun projet publié par ce professeur pour le moment.' : 'Ce module n’est pas associé à votre niveau et à votre groupe.'}
        </p>
      )}
    </div>
  );
};

export default ModuleProjectsSection;
