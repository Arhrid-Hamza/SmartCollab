import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { createPortal } from 'react-dom';
import { FileText, Inbox, Paperclip } from 'lucide-react';
import api, { assetUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ContextMeter from './ContextMeter';
import TasksFlow from './TasksFlow';
import ProjectPins from './ProjectPins';
import useUnread from '../services/useUnread';
import useActivity, { useUnseenActivity } from '../services/useActivity';
import ProjectSidePanel from './ProjectSidePanel';
import WaveBackground from './WaveBackground';
import { colorFor } from '../utils/memberColors';
import appLogo from '../assets/emsicollab-logo.png';
import { downloadAttachment, fetchHistory as fetchChatHistory } from '../services/StudentChatService';

/**
 * Zone de travail du projet, identique pour le leader et pour les membres du groupe.
 * En haut au centre : « État d'avancement du projet » (tout le groupe), avec une ligne par membre.
 * L'avancement vient des tâches terminées (voir `useActivity`).
 */

// Cartes noires dégradées vers le gris, même teinte de base que la carte d'avancement (#19191b)
const CARD = {
  background: 'linear-gradient(150deg, #0e0e10 0%, #19191b 38%, #2c2d31 100%)',
  boxShadow: '0 0 0 1px rgba(255,255,255,0.06), 0 2px 3px #0000000a, 0 10px 24px -10px #00000050',
  color: '#fafafa',
};

// Bandeau du titre : fait partie de la même carte, séparé du corps par un filet
const HEAD = {
  background: 'rgba(255,255,255,0.045)',
  borderBottom: '1px solid rgba(255,255,255,0.09)',
};

const initialsOf = (m) => `${(m?.firstName || '?')[0] || ''}${(m?.lastName || '')[0] || ''}`.toUpperCase();

const ProfAvatar = ({ prof, size = 52 }) => (
  <span
    className="flex flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/15 font-bold text-white"
    style={{ width: size, height: size, fontSize: size / 2.8, border: '2px solid rgba(255,255,255,0.5)' }}
  >
    {prof?.avatarUrl ? <img src={assetUrl(prof.avatarUrl)} alt="" draggable={false} className="h-full w-full object-cover" /> : initialsOf(prof)}
  </span>
);

// Logo SmartCollab en blanc (le PNG sert de masque, la couleur vient de background)
const WhiteLogo = ({ size = 64 }) => (
  <span
    role="img"
    aria-label="SmartCollab"
    style={{
      display: 'block',
      width: size,
      height: size,
      backgroundColor: '#fff',
      WebkitMaskImage: `url(${appLogo})`,
      maskImage: `url(${appLogo})`,
      WebkitMaskSize: 'contain',
      maskSize: 'contain',
      WebkitMaskRepeat: 'no-repeat',
      maskRepeat: 'no-repeat',
      WebkitMaskPosition: 'center',
      maskPosition: 'center',
    }}
  />
);

const nameOf = (m) => `${m?.firstName ?? ''} ${m?.lastName ?? ''}`.trim() || 'Membre';

const ProjectWorkspace = ({ project, hue = 152 }) => {
  const { user } = useAuth();
  // Fond ondulé de la page : la racine de la page devient transparente tant que l'espace projet est affiché
  useEffect(() => {
    document.body.classList.add('has-wave-bg');
    return () => document.body.classList.remove('has-wave-bg');
  }, []);

  const [members, setMembers] = useState(null);
  const [teamId, setTeamId] = useState(null);
  const [leaderId, setLeaderId] = useState(null);
  const [panel, setPanel] = useState(null); // raccourci du Pin Cluster ouvert (menu à droite)
  const [cardsDone, setCardsDone] = useState(false); // les cartes ont fini leur animation : le Pin Cluster peut apparaître
  const [prof, setProf] = useState(null);
  const [profBroadcasts, setProfBroadcasts] = useState([]);
  const box = useRef(null);
  const applied = useRef({ x: 0, y: 0 });
  const wide = useRef(null);
  const [bleed, setBleed] = useState(null); // cartes pleine largeur de l'écran (sortent du conteneur centré de la page)
  const [offset, setOffset] = useState(null); // décalage pour aligner la carte sur le pill nav de la barre du haut

  // Aligne la carte sur le centre du pill nav (celui-ci n'est pas exactement au centre de la page) et la remonte
  // juste sous la barre. Mesure refaite au redimensionnement et pendant l'intro du pill nav.
  useLayoutEffect(() => {
    const measure = () => {
      const el = box.current;
      if (!el) return;
      const pill = document.querySelector('[data-module-nav]');
      const r = el.getBoundingClientRect();
      const baseCenter = r.left + r.width / 2 - applied.current.x;
      const baseTop = r.top - applied.current.y;
      let next = { x: 0, y: -28 };
      if (pill) {
        const p = pill.getBoundingClientRect();
        next = { x: Math.round(p.left + p.width / 2 - baseCenter), y: Math.round(p.bottom + 26 - baseTop) };
      }
      if (wide.current) {
        const w = wide.current.getBoundingClientRect();
        const full = document.documentElement.clientWidth; // sans la barre de défilement
        const b = { left: Math.round(-(w.left - (wide.current.dataset.bx ? Number(wide.current.dataset.bx) : 0))), width: full };
        wide.current.dataset.bx = String(b.left);
        setBleed((cur) => (cur && cur.left === b.left && cur.width === b.width ? cur : b));
      }
      applied.current = next;
      setOffset((cur) => (cur && cur.x === next.x && cur.y === next.y ? cur : next));
    };
    measure();
    const timers = [setTimeout(measure, 300), setTimeout(measure, 900)];
    window.addEventListener('resize', measure);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const teams = await api.get(`/students/projects/${project.id}/teams`);
        const mine = (teams.data || []).find((t) => (t.memberIds || []).includes(user?.id));
        if (alive) {
          setTeamId(mine?.id || null);
          setLeaderId(mine?.leaderId || null);
        }
        const ids = mine?.memberIds || [user?.id];
        const [mates, me] = await Promise.all([
          api.get('/users/me/classmates').catch(() => ({ data: [] })),
          api.get('/users/me').catch(() => ({ data: null })), // ma photo de profil
        ]);
        const byId = new Map((mates.data || []).map((c) => [c.id, c]));
        const list = ids
          .map((id) => (id === user?.id ? { id, firstName: user.firstName, lastName: user.lastName, avatarUrl: me.data?.avatarUrl } : byId.get(id)))
          .filter(Boolean)
          .sort((a, b) => (b.id === mine?.leaderId) - (a.id === mine?.leaderId)); // le leader en premier
        if (alive) setMembers(list);
      } catch {
        if (alive) setMembers([{ id: user?.id, firstName: user?.firstName, lastName: user?.lastName }]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [project.id, user?.id]);

  // Notifications des deux discussions (l'IA n'envoie pas encore de messages)
  const chat = { projectId: project.id, teamId, userId: user?.id };
  const badges = {
    'groupe-message': useUnread({ ...chat, channel: 'group', open: panel === 'groupe-message' }),
    prof: useUnread({ ...chat, channel: 'prof', open: panel === 'prof' }),
  };

  // Professeur du projet (photo + nom)
  useEffect(() => {
    let alive = true;
    api
      .get('/users/me/professors')
      .then((res) => {
        const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
        const found = (res.data || []).find((p) => same(p.id, project.professorId));
        if (alive) setProf(found || null);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [project.id, project.professorId]);

  // Les diffusions générales de l'enseignant sont présentées ici; les messages de groupe restent dans le chat à droite.
  useEffect(() => {
    if (!teamId) { setProfBroadcasts([]); return undefined; }
    let alive = true;
    const load = () => fetchChatHistory(project.id, teamId, 'prof')
      .then((items) => {
        if (alive) setProfBroadcasts((items || []).filter((item) => item.broadcast && !item.deleted).reverse());
      })
      .catch(() => {});
    load();
    const timer = window.setInterval(load, 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [project.id, teamId]);

  const activity = useActivity(project.id, teamId);
  badges.statistiques = useUnseenActivity(activity, { userId: user?.id, teamId, open: panel === 'statistiques' });
  const percentOf = (id) => (activity && activity.members.find((m) => m.userId === id)?.percent) || 0;
  const items = (members || []).map((m) => ({ label: nameOf(m), tokens: percentOf(m.id), color: colorFor(m.id) }));

  const ready = !!members && !!offset;
  // même apparition que la carte d'avancement : fondu + zoom depuis le centre, tout en même temps
  const appear = {
    initial: { opacity: 0, scale: 0.55, filter: 'blur(10px)' },
    animate: { opacity: 1, scale: 1, filter: 'blur(0px)' },
    transition: { type: 'spring', stiffness: 220, damping: 22, opacity: { duration: 0.35 }, filter: { duration: 0.4 } },
  };

  // Les deux cartes arrivent après la carte d'avancement, avec un décalage, depuis la gauche (de rien : fondu + zoom + flou)
  const slideIn = (delay) => ({
    initial: { opacity: 0, x: -140, scale: 0.6, filter: 'blur(10px)' },
    animate: { opacity: 1, x: 0, scale: 1, filter: 'blur(0px)' },
    transition: { type: 'spring', stiffness: 170, damping: 22, delay, opacity: { duration: 0.4, delay }, filter: { duration: 0.45, delay } },
  });

  return (
    <div className="w-full px-4" data-project-workspace="">
      {/* Carte d'avancement : alignée sur le pill nav ; hauteur fixe pour que son ouverture ne déplace pas les deux cartes */}
      <div
        ref={box}
        className="relative z-20 flex items-start justify-center"
        style={{ height: 56, transform: offset ? `translate(${offset.x}px, ${offset.y}px)` : undefined }}
      >
        {ready && (
          <motion.div {...appear} style={{ transformOrigin: '50% 50%', maxWidth: '100%' }}>
            <ContextMeter
              title="État d'avancement du projet"
              compactLabel="État d'avancement du projet"
              compactWidth={310}
              remainingLabel="Reste à réaliser"
              formatValue={(n) => `${n} %`}
              limit={100}
              segments={48}
              items={items}
              showRemaining
              surfaceColor="#19191b"
              color="#fafafa"
              duration={360}
              width={380}
              radius={22}
            />
          </motion.div>
        )}
      </div>

      {/* Deux grandes cartes sur les côtés (pleine largeur de l'écran) ; le centre reste libre pour l'ouverture de la carte d'avancement */}
      <div
        ref={wide}
        className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_440px_minmax(0,1fr)]"
        style={{ marginTop: -5, ...(bleed ? { marginLeft: bleed.left, width: bleed.width, paddingInline: 40 } : null) }}
      >
        {ready && (
          <motion.section {...slideIn(0.5)} aria-label="Liste des tâches" className="overflow-hidden rounded-[22px]" style={{ ...CARD, transformOrigin: '50% 50%' }}>
            <header className="flex min-h-[56px] items-center justify-center px-6 py-3" style={HEAD}>
              <h2 className="m-0 text-center text-base font-bold text-white">Liste des tâches</h2>
            </header>
            <TasksFlow projectId={project.id} teamId={teamId} />
          </motion.section>
        )}
        <div className="hidden lg:block" aria-hidden="true" />
        {ready && (
          <motion.section
            {...slideIn(0.75)}
            // quand un menu s'ouvre à droite, la carte glisse sous « Liste des tâches » (animation de déplacement)
            layout="position"
            transition={{ ...slideIn(0.75).transition, layout: { type: 'spring', stiffness: 170, damping: 24 } }}
            onAnimationComplete={() => setCardsDone(true)}
            aria-label="Ressources et annonces du professeur"
            className={`overflow-hidden rounded-[22px] ${panel ? 'lg:col-start-1 lg:row-start-2' : ''}`}
            style={{ ...CARD, transformOrigin: '50% 50%' }}
          >
            <header className="flex min-h-[56px] items-center justify-center px-6 py-3" style={HEAD}>
              <h2 className="m-0 mx-auto max-w-md text-center text-base font-bold leading-snug text-white">
                Ressources et annonces du professeur
              </h2>
            </header>
            <div className="flex min-h-[316px]">
              {/* Colonne de gauche : professeur (photo + nom), nom du groupe, logo en bas */}
              <aside className="flex w-[230px] flex-shrink-0 flex-col p-4" style={{ borderRight: '1px solid rgba(255,255,255,0.1)' }}>
                <div className="flex items-center gap-3">
                  <ProfAvatar prof={prof} />
                  <span
                    className="min-w-0 flex-1 truncate text-sm font-semibold leading-tight text-white"
                    title={prof ? `${prof.firstName ?? ''} ${prof.lastName ?? ''}`.trim() : 'Professeur'}
                  >
                    {prof ? `${prof.firstName ?? ''} ${prof.lastName ?? ''}`.trim() : 'Professeur'}
                  </span>
                </div>
                <div className="my-4" style={{ height: 1, background: 'rgba(255,255,255,0.12)' }} />
                <p className="m-0 text-[11px] uppercase tracking-wide text-white/50">Groupe</p>
                <p className="m-0 mt-1 break-words text-sm font-semibold text-white">{user?.groupe || '—'}</p>
                <div className="mt-auto flex justify-center pt-4">
                  <WhiteLogo size={64} />
                </div>
              </aside>
              {/* Messages et ressources du professeur */}
              <div className="flex max-h-[440px] min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
                {profBroadcasts.length ? profBroadcasts.map((item) => (
                  <article key={item.id} className="rounded-xl border border-white/10 bg-white/[0.045] p-3 text-left">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-violet-400/15 px-2 py-1 text-[10px] font-bold text-violet-200">
                        {item.messageType === 'COURSE_NOTE' ? 'Note de projet' : item.messageType === 'TP_NOTE' ? 'TP / Exercice' : item.messageType === 'ANNOUNCEMENT' ? 'Annonce' : 'Message général'}
                      </span>
                      <time className="shrink-0 text-[10px] text-white/40">{new Date(item.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}</time>
                    </div>
                    {item.title && <h3 className="mb-1 mt-2 text-sm font-semibold text-white">{item.title}</h3>}
                    {item.content && <p className="m-0 whitespace-pre-wrap text-sm leading-relaxed text-white/75">{item.content}</p>}
                    {item.attachment && <button type="button" onClick={() => downloadAttachment(item.attachment)} className="mt-2 inline-flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-2 text-xs font-semibold text-white hover:bg-white/15"><Paperclip className="h-3.5 w-3.5" /><FileText className="h-3.5 w-3.5" /><span className="max-w-[220px] truncate">{item.attachment.name}</span></button>}
                  </article>
                )) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 p-4 text-center">
                    <Inbox className="h-7 w-7 text-white/35" strokeWidth={1.6} aria-hidden="true" />
                    <p className="m-0 text-sm font-semibold text-white/75">Aucun message pour le moment</p>
                    <p className="m-0 max-w-[220px] text-xs leading-relaxed text-white/45">Les annonces et les ressources de votre professeur apparaîtront ici</p>
                  </div>
                )}
              </div>
            </div>
          </motion.section>
        )}
      </div>
      <AnimatePresence>{cardsDone && !panel && <ProjectPins key="pins" onSelect={setPanel} hue={hue} badges={badges} />}</AnimatePresence>
      <AnimatePresence>
        {panel && <ProjectSidePanel key="panel" id={panel} project={project} teamId={teamId} isLeader={!!leaderId && leaderId === user?.id} hue={hue} badges={badges} activity={activity} members={members} onChange={setPanel} onClose={() => setPanel(null)} />}
      </AnimatePresence>
      {createPortal(<WaveBackground hue={hue} />, document.body)}
    </div>
  );
};

export default ProjectWorkspace;
