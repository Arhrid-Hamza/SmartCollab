import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Loader2, Mail, X } from 'lucide-react';
import api, { assetUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ParticleRays from './ParticleRays';
import AgentRelay from './AgentRelay';
import ProjectWorkspace from './ProjectWorkspace';
import smartcollabLogo from '../assets/emsicollab-logo.png';
import wordIconPng from '../assets/word-icon.png';
import powerpointIconPng from '../assets/powerpoint-icon.png';

// HSL -> #rrggbb (ParticleRays attend des couleurs hexadécimales)
const hslToHex = (h, sat, light) => {
  const a = (sat / 100) * Math.min(light / 100, 1 - light / 100);
  const channel = (n) => {
    const k = (n + h / 30) % 12;
    const c = light / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
};

const GLASS = {
  background: 'linear-gradient(135deg, rgba(255,255,255,0.24), rgba(255,255,255,0.07))',
  border: '1px solid rgba(255,255,255,0.38)',
  backdropFilter: 'blur(18px) saturate(1.5)',
  WebkitBackdropFilter: 'blur(18px) saturate(1.5)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.55), 0 24px 60px -24px rgba(0,0,0,0.65)',
};

// Cadre du nom du projet : verre teinté à la couleur du module, presque opaque (le texte reste bien lisible)
const NAME_GLASS = (hue) => ({
  background: `linear-gradient(135deg, hsl(${hue} 55% 30% / 0.92), hsl(${hue} 62% 17% / 0.94))`,
  border: '1px solid rgba(255,255,255,0.42)',
  backdropFilter: 'blur(14px) saturate(1.4)',
  WebkitBackdropFilter: 'blur(14px) saturate(1.4)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45), 0 14px 34px -14px rgba(0,0,0,0.7)',
});

// Effet « machine à écrire » : renvoie le nombre de caractères déjà écrits (petite pause après la ponctuation)
const useTypewriter = (text, enabled, { start = 900, speed = 24 } = {}) => {
  // `text` est un tableau de caractères (Array.from) : text.length / text[i] comptent des caractères entiers, emojis compris
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setCount(text.length);
      return undefined;
    }
    setCount(0);
    let i = 0;
    let timer;
    const tick = () => {
      i += 1;
      setCount(i);
      if (i < text.length) {
        const last = text[i - 1];
        timer = setTimeout(tick, speed + (/[.!?;:]/.test(last) ? 170 : last === ',' ? 90 : last === '\n' ? 280 : 0));
      }
    };
    timer = setTimeout(tick, start);
    return () => clearTimeout(timer);
  }, [text, enabled, start, speed]);
  return count;
};

// Icône monochrome tirée d'un PNG : le PNG sert de masque, la couleur vient de currentColor (change avec la sélection)
const MaskIcon = ({ src, size }) => (
  <span
    aria-hidden="true"
    style={{
      display: 'block',
      width: size,
      height: size,
      backgroundColor: 'currentColor',
      WebkitMaskImage: `url(${src})`,
      maskImage: `url(${src})`,
      WebkitMaskSize: 'contain',
      maskSize: 'contain',
      WebkitMaskRepeat: 'no-repeat',
      maskRepeat: 'no-repeat',
      WebkitMaskPosition: 'center',
      maskPosition: 'center',
    }}
  />
);

const svgProps = { viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
const GithubIcon = () => (
  <svg viewBox="0 0 16 16" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
  </svg>
);
const doneKey = (projectId, userId) => `smartcollab:welcome-done:${projectId}:${userId}`;
const readDoneFlag = (projectId, userId) => {
  try {
    return window.localStorage.getItem(doneKey(projectId, userId)) === '1';
  } catch {
    return false;
  }
};
const writeDoneFlag = (projectId, userId) => {
  try {
    window.localStorage.setItem(doneKey(projectId, userId), '1');
  } catch {
    /* stockage indisponible : la carte se réaffichera au prochain chargement */
  }
};
const WordIcon = () => <MaskIcon src={wordIconPng} size={24} />;
const PowerPointIcon = () => <MaskIcon src={powerpointIconPng} size={24} />;

// Même règle que le serveur (qui reste l'autorité) : seul https://github.com/{owner}/{repo} est accepté
// Bouton à maintenir appuyé (vert) : la barre se remplit, l'action part quand elle est pleine ; relâcher avant annule
const HoldButton = ({ onComplete, loading = false, disabled = false, duration = 1100, children }) => {
  const [progress, setProgress] = useState(0);
  const raf = useRef(0);
  const startedAt = useRef(0);
  const fired = useRef(false);

  const reset = () => {
    cancelAnimationFrame(raf.current);
    startedAt.current = 0;
    setProgress(0);
  };
  const tick = (now) => {
    if (!startedAt.current) startedAt.current = now;
    const p = Math.min(1, (now - startedAt.current) / duration);
    setProgress(p);
    if (p >= 1) {
      if (!fired.current) {
        fired.current = true;
        onComplete?.();
      }
      return;
    }
    raf.current = requestAnimationFrame(tick);
  };
  const begin = () => {
    if (disabled || loading || fired.current) return;
    startedAt.current = 0;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tick);
  };
  const end = () => {
    if (!fired.current) reset();
  };
  // action terminée avec une erreur (loading repasse à false) : on peut réessayer
  useEffect(() => {
    if (!loading && fired.current) {
      fired.current = false;
      reset();
    }
  }, [loading]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label="Terminer : maintenez le bouton appuyé"
      onPointerDown={begin}
      onPointerUp={end}
      onPointerLeave={end}
      onPointerCancel={end}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') end();
      }}
      onContextMenu={(e) => e.preventDefault()}
      className="relative inline-flex select-none items-center gap-2 overflow-hidden rounded-full px-7 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
      style={{
        touchAction: 'none',
        background: 'rgba(22,163,74,0.22)',
        border: '1px solid rgba(74,222,128,0.65)',
        boxShadow: `0 0 ${10 + progress * 22}px rgba(34,197,94,${0.2 + progress * 0.45})`,
        transform: `scale(${1 - progress * 0.04})`,
        transition: 'transform 80ms linear',
      }}
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0" style={{ width: `${progress * 100}%`, background: 'linear-gradient(90deg,#16a34a,#4ade80)', opacity: 0.9 }} />
      <span className="relative z-10 inline-flex items-center gap-2">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{children}</span>
    </button>
  );
};

const initialsOf = (m) => `${(m?.firstName || '?')[0] || ''}${(m?.lastName || '')[0] || ''}`.toUpperCase();
const fullNameOf = (m) => `${m?.firstName ?? ''} ${m?.lastName ?? ''}`.trim();

const Avatar = ({ member, size = 52 }) => (
  <span
    className="flex flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/20 font-bold text-white"
    style={{ width: size, height: size, fontSize: size / 2.8, border: '2px solid rgba(255,255,255,0.55)' }}
  >
    {member?.avatarUrl ? (
      <img src={assetUrl(member.avatarUrl)} alt="" draggable={false} className="h-full w-full object-cover" />
    ) : (
      initialsOf(member)
    )}
  </span>
);

// Stepper sous le nom du projet : 1 = bienvenue, 2 = lien du dépôt. La ligne se remplit et le rond suivant s'allume à chaque « Next ».
const Stepper = ({ current, done }) => {
  const steps = [1, 2, 3];
  return (
    <div className="flex items-center" style={{ width: 210 }} role="list" aria-label="Étapes">
      {steps.map((n, i) => {
        const active = current === n;
        const complete = done && n === 3;
        const reached = current >= n;
        return (
          <React.Fragment key={n}>
            <motion.div
              role="listitem"
              aria-current={active ? 'step' : undefined}
              animate={{ scale: active ? 1.12 : 1, opacity: reached ? 1 : 0.55 }}
              transition={{ type: 'spring', stiffness: 380, damping: 22 }}
              className="relative flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-black"
              style={{ boxShadow: active ? '0 0 0 3px rgba(255,255,255,0.35)' : 'none' }}
            >
              {complete ? <Check className="h-4 w-4" strokeWidth={3} /> : n}
            </motion.div>
            {i < steps.length - 1 && (
              <div className="relative mx-1 h-[2px] flex-1 overflow-hidden rounded-full bg-white/25">
                <motion.div
                  className="absolute inset-y-0 left-0 bg-white"
                  initial={false}
                  animate={{ width: current > n ? '100%' : '0%' }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};

const GITHUB_RE = /^https:\/\/(?:www\.)?github\.com\/[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}?(?:\.git)?\/?$/i;

const salutation = (user) => {
  const civility = user?.sexe === 'FEMME' ? 'Madame' : user?.sexe === 'HOMME' ? 'Monsieur' : '';
  const name = `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim();
  return [civility, name].filter(Boolean).join(' ');
};

/**
 * Espace du projet choisi (l'étudiant est déjà dans un groupe) :
 *  - leader  : nom du projet dans un cadre en verre + salutation animée + router (GitHub / Rapport / PowerPoint) ; « Next » s'active quand le lien GitHub est valide et public
 *  - membre  : pas de carte animée ; seulement un grand message gravé dans le fond de la page (page fermée tant que le leader n'a pas rempli les infos)
 */
export const ProjectWelcome = ({ hue = 152, project, onNext }) => {
  const { user } = useAuth();
  const [role, setRole] = useState('loading'); // loading | leader | member
  const [step, setStep] = useState('welcome'); // welcome (carte écrite) | github (router) | info (page encore vide)
  const [teamId, setTeamId] = useState(null);
  const [memberIds, setMemberIds] = useState([]);
  const [members, setMembers] = useState(null); // null = pas encore chargé
  const [pool, setPool] = useState([]); // tâches pas encore attribuées
  const [assigned, setAssigned] = useState({}); // userId -> [tâches]
  const [active, setActive] = useState(0);
  const [membersError, setMembersError] = useState('');
  const [choice, setChoice] = useState('github');
  const [link, setLink] = useState('');
  const [check, setCheck] = useState({ status: 'idle', message: '' }); // idle | checking | ok | error
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const requestId = useRef(0);
  const [welcomeSeen, setWelcomeSeen] = useState(false); // carte de bienvenue déjà écrite : pas de nouvelle animation au retour
  const [routerSeen, setRouterSeen] = useState(false);
  // Côté membre (pas leader) : la page s'ouvre quand le leader a cliqué sur « Terminer » (lien GitHub enregistré)
  const [memberReady, setMemberReady] = useState(false);
  // Fin du parcours d'accueil (leader : « Terminer », membre : dernier « Next ») : la carte disparaît et il ne reste que la zone vide,
  // identique pour le leader et les membres : tout ce qu'on ajoutera ensuite à cette zone s'affichera chez les deux.
  const [leaving, setLeaving] = useState(false);
  const [workspace, setWorkspace] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [mStep, setMStep] = useState('welcome'); // welcome | tasks
  const [mSeen, setMSeen] = useState(false);
  const [myTasks, setMyTasks] = useState(null); // null = chargement
  const [myAvatar, setMyAvatar] = useState(user?.avatarUrl || null);
  const rays = hslToHex(hue, 68, 42); // même teinte que la navbar (un peu plus claire pour rester visible sur fond sombre)

  useEffect(() => {
    let alive = true;
    setRole('loading');
    api
      .get(`/students/projects/${project.id}/teams`)
      .then((res) => {
        if (!alive) return;
        const mine = (res.data || []).find((t) => (t.memberIds || []).includes(user?.id));
        const leader = !!mine && mine.leaderId === user?.id;
        setRole(leader ? 'leader' : 'member');
        if (!leader) {
          setTeamId(mine?.id || null);
          setGroupName(mine?.name || '');
          setMemberReady(!!mine?.githubUrl);
          if (mine?.githubUrl && readDoneFlag(project.id, user?.id)) setWorkspace(true);
        }
        if (leader) {
          setTeamId(mine.id);
          setMemberIds(mine.memberIds || []);
          if (mine.githubUrl) setWorkspace(true); // le leader a déjà cliqué sur « Terminer »
        }
      })
      .catch(() => alive && setRole('member'));
    return () => {
      alive = false;
    };
  }, [project.id, user?.id]);

  // Vérification du lien (après une courte pause de frappe) : format côté client, puis dépôt public côté serveur
  useEffect(() => {
    const value = link.trim();
    requestId.current += 1;
    const mine = requestId.current;
    setSaveError('');
    if (!value) {
      setCheck({ status: 'idle', message: '' });
      return undefined;
    }
    if (!GITHUB_RE.test(value)) {
      setCheck({ status: 'error', message: 'Lien refusé : utilisez le format https://github.com/nom/depot.' });
      return undefined;
    }
    setCheck({ status: 'checking', message: 'Vérification du dépôt…' });
    const timer = setTimeout(() => {
      api
        .post(`/students/projects/${project.id}/teams/github/check`, { url: value }, { params: teamId ? { teamId } : undefined })
        .then((res) => {
          if (mine !== requestId.current) return;
          if (res.data?.url) setLink((cur) => (cur.trim() === value ? res.data.url : cur));
          setCheck({ status: 'ok', message: 'Dépôt public vérifié.' });
        })
        .catch((err) => {
          if (mine !== requestId.current) return;
          setCheck({ status: 'error', message: err.response?.data?.message || 'Impossible de vérifier ce lien pour le moment.' });
        });
    }, 600);
    return () => clearTimeout(timer);
  }, [link, project.id, teamId]);

  const message = useMemo(
    () =>
      `Bienvenue ${salutation(user)} 👋\n` +
      `merci d'avoir choisi le projet « ${project.title} »\n` +
      `Vous êtes le leader de votre groupe: vous en êtes le responsable et c'est vous qui communiquez avec votre professeur. ` +
      `Votre groupe sera suivi par votre professeur tout au long du projet, et c'est à vous de montrer toutes vos compétences\n` +
      `Nous vous souhaitons un très beau parcours avec ce projet 😊!`,
    [user, project.title]
  );
  const chars = useMemo(() => Array.from(message), [message]);
  const typedLive = useTypewriter(chars, role === 'leader' && step === 'welcome' && !welcomeSeen);
  const typed = welcomeSeen ? chars.length : typedLive;
  const finished = role === 'leader' && typed >= chars.length;

  // Membre : tant que le leader n'a pas terminé, on revérifie toutes les 8 s pour ouvrir la page automatiquement
  useEffect(() => {
    if (role !== 'member' || memberReady) return undefined;
    const timer = setInterval(() => {
      api
        .get(`/students/projects/${project.id}/teams`)
        .then((res) => {
          const mine = (res.data || []).find((t) => (t.memberIds || []).includes(user?.id));
          if (mine?.githubUrl) {
            setTeamId(mine.id);
            setGroupName(mine.name || '');
            setMemberReady(true);
          }
        })
        .catch(() => {});
    }, 8000);
    return () => clearInterval(timer);
  }, [role, memberReady, project.id, user?.id]);

  // Membre : mes tâches (répartition faite par le leader) et ma photo de profil
  useEffect(() => {
    if (role !== 'member' || !memberReady || !teamId) return undefined;
    let alive = true;
    api
      .get(`/students/projects/${project.id}/teams/${teamId}/tasks`)
      .then((res) => alive && setMyTasks(((res.data || []).find((r) => r.userId === user?.id) || {}).tasks || []))
      .catch(() => alive && setMyTasks([]));
    api
      .get('/users/me')
      .then((res) => alive && res.data?.avatarUrl && setMyAvatar(res.data.avatarUrl))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [role, memberReady, teamId, project.id, user?.id]);

  const memberMessage = useMemo(
    () =>
      `Bienvenue ${salutation(user)} 👋\n` +
      `ce projet « ${project.title} » est là pour vous aider à développer vos compétences, apprendre de nouvelles choses et améliorer encore vos compétences\n` +
      `Vous êtes membre de ce projet : une part de la réussite du groupe repose sur vous, alors soyez à la hauteur des défis qui vous attendent\n` +
      `Nous vous souhaitons un très beau parcours, plein de réussite, dans ce projet 😊!`,
    [user, project.title]
  );
  const memberChars = useMemo(() => Array.from(memberMessage), [memberMessage]);
  const memberTypedLive = useTypewriter(memberChars, role === 'member' && memberReady && mStep === 'welcome' && !mSeen);
  const memberTyped = mSeen ? memberChars.length : memberTypedLive;
  const memberFinished = role === 'member' && memberReady && memberTyped >= memberChars.length;
  const canNext = check.status === 'ok' && !saving && !!teamId;

  // Étape 2 -> 3 : rien n'est enregistré ici, le lien GitHub et les tâches sont envoyés ensemble au clic sur « Terminer »
  const goNext = () => {
    if (!canNext) return;
    setSaveError('');
    loadMembers();
    setStep('tasks');
  };

  const taskListOf = () => [...new Set((project.tasks || []).map((t) => String(t).trim()).filter(Boolean))];

  const loadMembers = async () => {
    if (members) return;
    setMembersError('');
    setPool(taskListOf());
    const me = { id: user.id, firstName: user.firstName, lastName: user.lastName, avatarUrl: user.avatarUrl, leader: true };
    try {
      const [mates, mine] = await Promise.all([
        api.get('/users/me/classmates'),
        api.get('/users/me').catch(() => null),
      ]);
      if (mine?.data?.avatarUrl) me.avatarUrl = mine.data.avatarUrl;
      const byId = new Map((mates.data || []).map((c) => [c.id, c]));
      const others = memberIds.filter((id) => id !== user.id).map((id) => byId.get(id)).filter(Boolean);
      setMembers([me, ...others]);
    } catch {
      setMembers([me]);
      setMembersError('Impossible de charger les membres du groupe.');
    }
  };

  const current = members?.[Math.min(active, (members?.length || 1) - 1)];
  const mineTasks = (current && assigned[current.id]) || [];
  const allDone = members !== null && pool.length === 0;
  const cycle = () => members && members.length > 1 && setActive((i) => (i + 1) % members.length);
  const assignTask = (task) => {
    if (!current) return;
    setPool((cur) => cur.filter((t) => t !== task));
    setAssigned((cur) => ({ ...cur, [current.id]: [...(cur[current.id] || []), task] }));
  };
  const unassignTask = (task) => {
    if (!current) return;
    setAssigned((cur) => ({ ...cur, [current.id]: (cur[current.id] || []).filter((t) => t !== task) }));
    setPool((cur) => [...cur, task]);
  };

  // Retour dans la fin de l'étape 3 : on recommence la répartition depuis le début (premier membre = le leader)
  const restart = () => {
    setPool(taskListOf());
    setAssigned({});
    setActive(0);
    setSaveError('');
  };

  const leave = () => {
    setLeaving(true);
    setTimeout(() => setWorkspace(true), 450);
  };

  const finish = async () => {
    if (!teamId || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      const res = await api.put(`/students/projects/${project.id}/teams/${teamId}/setup`, {
        githubUrl: link.trim(),
        assignments: (members || []).map((m) => ({ userId: m.id, tasks: assigned[m.id] || [] })),
      });
      if (res.data?.githubUrl) setLink(res.data.githubUrl);
      onNext?.();
      leave();
    } catch (err) {
      setSaveError(err.response?.data?.message || "La configuration n'a pas pu être enregistrée. Réessayez.");
    } finally {
      setSaving(false);
    }
  };

  const statusIcon =
    check.status === 'checking' ? (
      <Loader2 className="h-4 w-4 animate-spin text-white/70" />
    ) : check.status === 'ok' ? (
      <Check className="h-4 w-4 text-emerald-400" />
    ) : check.status === 'error' ? (
      <X className="h-4 w-4 text-red-400" />
    ) : null;

  const githubInput = (
    <div className="relative w-full">
      <input
        type="url"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        maxLength={200}
        value={link}
        onChange={(e) => setLink(e.target.value)}
        onFocus={() => setChoice('github')}
        placeholder="https://github.com/nom/depot"
        aria-label="Lien du dépôt GitHub"
        aria-invalid={check.status === 'error'}
        className="h-9 w-full rounded-xl bg-white/10 py-2 pl-3 pr-9 text-[13px] text-white placeholder-white/40 outline-none"
        style={{
          border: `1px solid ${check.status === 'error' ? 'rgba(248,113,113,0.8)' : check.status === 'ok' ? 'rgba(52,211,153,0.8)' : 'rgba(255,255,255,0.28)'}`,
        }}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">{statusIcon}</span>
    </div>
  );

  const agents = [
    { id: 'github', name: 'GitHub', task: 'Lien du dépôt', color: '#a689ff', icon: <GithubIcon />, extra: githubInput },
    {
      id: 'rapport',
      name: 'Rapport',
      task: 'À rédiger quand le projet est en phase de réalisation et près de se terminer, avant de le remettre au professeur.',
      color: '#4f9dff',
      icon: <WordIcon />,
    },
    {
      id: 'presentation',
      name: 'Présentation PowerPoint',
      task: 'À préparer quand le projet est en phase de réalisation et près de se terminer, avant de le remettre au professeur.',
      color: '#fc995c',
      icon: <PowerPointIcon />,
    },
  ];

  // Chargement : rien (évite d'afficher la carte animée une fraction de seconde à un membre)
  if (role === 'loading') return <div className="w-full" style={{ minHeight: '60vh' }} aria-busy="true" />;

  // Zone vide commune au leader et aux membres (la suite de l'interface viendra ici)
  if (workspace) return <ProjectWorkspace project={project} hue={hue} />;

  // Membre (pas leader) : pas de carte animée, seulement un grand message « gravé » dans le fond de la page
  if (role === 'member' && !memberReady) {
    return (
      <div className="flex w-full items-center justify-center px-4" style={{ minHeight: '60vh' }}>
        <motion.p
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="m-0 max-w-3xl text-center font-extrabold leading-tight"
          style={{
            fontSize: 'clamp(26px, 4.2vw, 52px)',
            color: `hsl(${hue} 22% 74%)`,
            // une seule couleur + ombres claire (dessous) et sombre (dessus) = texte imprimé / gravé dans la page
            textShadow: '0 2px 1px rgba(255,255,255,0.95), 0 -1px 1px rgba(0,0,0,0.22)',
            letterSpacing: '-0.01em',
          }}
        >
          Cette page est fermée pour le moment. Veuillez patienter pendant que le leader de votre groupe remplit les informations.
        </motion.p>
      </div>
    );
  }

  // Nom du projet : cadre rectangulaire en verre, tout en haut de la carte, peu transparent pour rester lisible
  const nameTag = (
    <div className="pointer-events-none absolute inset-x-0 top-5 z-20 flex justify-center px-4">
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-xl rounded-xl px-6 py-2.5 text-center"
        style={NAME_GLASS(hue)}
      >
        <h2 className="m-0 text-base font-bold text-white sm:text-lg" style={{ textShadow: '0 1px 6px rgba(0,0,0,0.45)' }}>
          {project.title}
        </h2>
      </motion.div>
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 26, scale: 0.97 }}
      animate={leaving ? { opacity: 0, y: 10, scale: 0.96 } : { opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: leaving ? 0.4 : 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto w-full max-w-5xl overflow-hidden rounded-3xl border shadow-2xl"
      style={{
        height: 'clamp(520px, 78vh, 660px)',
        borderColor: `hsl(${hue} 45% 32% / 0.65)`,
        background: `radial-gradient(ellipse at 50% 0%, hsl(${hue} 60% 15%), hsl(${hue} 55% 5%) 72%)`,
        boxShadow: `0 30px 80px -30px hsl(${hue} 70% 20% / 0.7)`,
      }}
    >
      <div className="absolute inset-0" aria-hidden="true">
        <ParticleRays
          color={rays}
          particleColor="#ffffff"
          angle={0}
          spread={1}
          particleCount={16500}
          sparkle={1}
          rippleStrength={1}
          intro
          intensity={1.5}
          length={1}
          originX={0.5}
          rayCount={12}
          particleSize={1}
          speed={1}
          hoverRadius={0.16}
          rippleSpeed={1}
          introDuration={1.6}
          lightMode={false}
        />
      </div>

      {nameTag}

      {role === 'leader' && (
        <div className="pointer-events-none absolute inset-x-0 top-[84px] z-20 flex justify-center">
          <Stepper current={step === 'welcome' ? 1 : step === 'github' ? 2 : 3} done={step === 'info'} />
        </div>
      )}

      {role === 'member' && (
        <div className="relative z-10 flex h-full flex-col items-center justify-center gap-4 overflow-y-auto px-5 pb-5 pt-24 sm:px-8">
          <AnimatePresence mode="wait" initial={false}>
            {mStep === 'welcome' ? (
              <motion.div
                key="m-welcome"
                initial={mSeen ? { opacity: 0, scale: 0.9 } : { opacity: 0, y: 18, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.88, y: -10 }}
                transition={{ duration: mSeen ? 0.3 : 0.7, delay: mSeen ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="flex w-full flex-col items-center gap-4"
              >
                <div className="relative w-full max-w-xl rounded-3xl px-6 pb-5 pt-10 sm:px-8 sm:pb-6" style={GLASS}>
                  <Mail className="absolute left-5 top-4 h-5 w-5 text-white" strokeWidth={2} aria-hidden="true" style={{ filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.35))' }} />
                  <p className="relative m-0 whitespace-pre-line text-left text-[13px] leading-relaxed sm:text-sm" aria-label={memberMessage}>
                    <span className="invisible" aria-hidden="true">{memberMessage}</span>
                    <span className="absolute inset-0 text-white" aria-hidden="true" style={{ textShadow: '0 2px 10px rgba(0,0,0,0.3)' }}>
                      {memberChars.slice(0, memberTyped).join('')}
                      {!memberFinished && <span className="ml-0.5 inline-block h-[1.1em] w-[2px] animate-pulse bg-white align-middle" />}
                    </span>
                  </p>
                </div>
                <div className="flex min-h-[48px] items-center justify-center">
                  {memberFinished && (
                    <motion.button
                      type="button"
                      initial={mSeen ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => {
                        setMSeen(true);
                        setMStep('tasks');
                      }}
                      className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-white"
                      style={GLASS}
                    >
                      Next
                      <ArrowRight className="h-4 w-4" />
                    </motion.button>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="m-tasks"
                initial={{ opacity: 0, scale: 0.9, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.88 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="flex w-full max-w-md flex-col items-center gap-4 rounded-3xl px-6 py-6"
                style={GLASS}
              >
                <Avatar member={{ firstName: user?.firstName, lastName: user?.lastName, avatarUrl: myAvatar }} size={72} />
                <div className="text-center">
                  <p className="m-0 text-base font-bold text-white">{fullNameOf(user)}</p>
                  <p className="m-0 mt-0.5 text-xs text-white/65">Membre{groupName ? ` · groupe « ${groupName} »` : ''}</p>
                </div>

                <div className="w-full text-center">
                  {myTasks === null ? (
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-white/80" />
                  ) : myTasks.length > 0 ? (
                    <>
                      <p className="m-0 mb-2 text-sm text-white">
                        Votre leader vous a confié {myTasks.length > 1 ? `ces ${myTasks.length} tâches` : 'cette tâche'} :
                      </p>
                      <ul className="m-0 flex list-none flex-wrap justify-center gap-2 p-0">
                        {myTasks.map((task, i) => (
                          <motion.li
                            key={task}
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.15 + i * 0.07, duration: 0.3 }}
                            className="rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-medium text-white"
                          >
                            {task}
                          </motion.li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="m-0 text-sm text-white/80">Aucune tâche ne vous a été confiée pour le moment.</p>
                  )}
                </div>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    writeDoneFlag(project.id, user?.id);
                    leave();
                  }}
                  className="inline-flex items-center gap-2 rounded-full px-6 py-2 text-sm font-semibold text-white"
                  style={GLASS}
                >
                  Next
                  <ArrowRight className="h-4 w-4" />
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {role === 'leader' && step === 'welcome' && (
        <div className="relative z-10 flex h-full flex-col items-center justify-center gap-4 overflow-y-auto px-5 pb-5 pt-32 sm:px-8">
          {/* Carte de bienvenue : petite enveloppe en haut à gauche, petit texte écrit comme à la machine */}
          <motion.div
            initial={welcomeSeen ? false : { opacity: 0, y: 18, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.5, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-xl rounded-3xl px-6 pb-5 pt-10 sm:px-8 sm:pb-6"
            style={GLASS}
          >
            <Mail className="absolute left-5 top-4 h-5 w-5 text-white" strokeWidth={2} aria-hidden="true" style={{ filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.35))' }} />
            <p className="relative m-0 whitespace-pre-line text-left text-[13px] leading-relaxed sm:text-sm" aria-label={message}>
              {/* texte complet invisible : réserve la place pour que la carte ne grandisse pas pendant l'écriture */}
              <span className="invisible" aria-hidden="true">{message}</span>
              <span className="absolute inset-0 text-white" aria-hidden="true" style={{ textShadow: '0 2px 10px rgba(0,0,0,0.3)' }}>
                {chars.slice(0, typed).join('')}
                {!finished && <span className="ml-0.5 inline-block h-[1.1em] w-[2px] animate-pulse bg-white align-middle" />}
              </span>
            </p>
          </motion.div>

          {/* Bouton « Next » : apparaît quand l'écriture est terminée */}
          <div className="flex min-h-[48px] items-center justify-center">
            {finished && (
              <motion.button
                type="button"
                initial={welcomeSeen ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  setWelcomeSeen(true);
                  setStep('github');
                }}
                className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-white"
                style={GLASS}
              >
                Next
                <ArrowRight className="h-4 w-4" />
              </motion.button>
            )}
          </div>
        </div>
      )}

      {role === 'leader' && step === 'github' && (
        <div className="relative z-10 flex h-full flex-col items-center justify-center gap-5 overflow-y-auto px-4 pb-5 pt-32 sm:px-8">
          {/* Router : SmartCollab au centre, GitHub (violet) + lien, Rapport (bleu), PowerPoint (orange) */}
          <motion.div
            initial={routerSeen ? false : { opacity: 0, scale: 0.9 }}
            onAnimationComplete={() => setRouterSeen(true)}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="w-full max-w-[760px]"
          >
            <AgentRelay
              agents={agents}
              value={choice}
              onChange={setChoice}
              label="SmartCollab"
              hub={<MaskIcon src={smartcollabLogo} size={34} />}
              spinHub={false}
              taskLines={2}
              width="100%"
              spacing={12}
            />
          </motion.div>

          <div className="flex min-h-[64px] flex-col items-center justify-start gap-2">
            <p
              role="status"
              aria-live="polite"
              className="m-0 min-h-[18px] text-center text-xs"
              style={{ color: check.status === 'error' || saveError ? '#fca5a5' : check.status === 'ok' ? '#6ee7b7' : 'rgba(255,255,255,0.7)' }}
            >
              {saveError || check.message || 'Collez le lien de votre dépôt GitHub public pour continuer.'}
            </p>
            <motion.button
              key={check.status === 'ok' ? 'next' : 'back'}
              type="button"
              disabled={check.status === 'ok' && !canNext}
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              onClick={check.status === 'ok' ? goNext : () => setStep('welcome')}
              className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
              style={GLASS}
            >
              {check.status === 'ok' ? (
                <>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Next
                  <ArrowRight className="h-4 w-4" />
                </>
              ) : (
                <>
                  <ArrowLeft className="h-4 w-4" />
                  Retour
                </>
              )}
            </motion.button>
          </div>
        </div>
      )}

      {role === 'leader' && step === 'tasks' && (
        <div className="relative z-10 flex h-full flex-col items-center justify-center gap-4 overflow-y-auto px-4 pb-5 pt-32 sm:px-8">
          <AnimatePresence mode="wait" initial={false}>
            {members === null ? (
              <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Loader2 className="h-6 w-6 animate-spin text-white/80" />
              </motion.div>
            ) : allDone ? (
              <motion.p
                key="done"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                className="m-0 max-w-md text-center text-base font-semibold text-white"
                style={{ textShadow: '0 2px 12px rgba(0,0,0,0.45)' }}
              >
                Toutes les tâches sont réparties.
              </motion.p>
            ) : (
              <motion.div
                key="cards"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                className="grid w-full max-w-[760px] gap-4 sm:grid-cols-2"
              >
                {/* Carte de gauche : membre courant (photo + nom), ses tâches, Next = membre suivant */}
                <div className="flex min-h-[270px] flex-col rounded-3xl p-4" style={GLASS}>
                  <button
                    type="button"
                    onClick={cycle}
                    disabled={members.length < 2}
                    aria-label="Membre suivant"
                    className="flex items-center text-left disabled:cursor-default"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={current.id}
                        initial={{ opacity: 0, x: 18 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -18 }}
                        transition={{ duration: 0.18 }}
                        className="flex items-center gap-3"
                      >
                        <Avatar member={current} />
                        <span className="flex flex-col">
                          <span className="text-sm font-bold text-white">{fullNameOf(current)}</span>
                          <span className="text-xs text-white/65">
                            {current.leader ? 'Leader' : 'Membre'} · {mineTasks.length} tâche{mineTasks.length > 1 ? 's' : ''}
                          </span>
                        </span>
                      </motion.span>
                    </AnimatePresence>
                  </button>

                  <ul className="m-0 mt-4 flex flex-1 list-none flex-col gap-2 p-0">
                    <AnimatePresence initial={false}>
                      {mineTasks.map((task) => (
                        <motion.li
                          key={task}
                          layout
                          initial={{ opacity: 0, y: 44 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                          className="flex items-center justify-between gap-2 rounded-xl bg-white/15 px-3 py-2 text-[13px] font-medium text-white"
                        >
                          <span className="min-w-0 truncate">{task}</span>
                          <button type="button" onClick={() => unassignTask(task)} aria-label={`Retirer ${task}`} className="flex-shrink-0 text-white/70 hover:text-white">
                            <X className="h-4 w-4" />
                          </button>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                    {mineTasks.length === 0 && <li className="m-0 text-xs text-white/55">Choisissez une tâche à droite pour {current.firstName || 'ce membre'}.</li>}
                  </ul>

                  {members.length > 1 && (
                    <button
                      type="button"
                      onClick={cycle}
                      className="mt-3 inline-flex items-center justify-center gap-2 self-center rounded-full px-5 py-2 text-sm font-semibold text-white"
                      style={GLASS}
                    >
                      Next
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Carte de droite : tâches restantes ; chaque tâche donnée disparaît d'ici */}
                <div className="flex min-h-[270px] flex-col rounded-3xl p-4" style={GLASS}>
                  <p className="m-0 mb-3 text-sm font-bold text-white">
                    Tâches restantes <span className="font-medium text-white/65">({pool.length})</span>
                  </p>
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    <AnimatePresence initial={false}>
                      {pool.map((task) => (
                        <motion.li
                          key={task}
                          layout
                          initial={{ opacity: 0, x: 24 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -60, scale: 0.9 }}
                          transition={{ duration: 0.25 }}
                        >
                          <button
                            type="button"
                            onClick={() => assignTask(task)}
                            className="w-full rounded-xl bg-white/10 px-3 py-2 text-left text-[13px] font-medium text-white transition-colors hover:bg-white/25"
                          >
                            {task}
                          </button>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex min-h-[64px] flex-col items-center justify-start gap-2">
            <p role="status" aria-live="polite" className="m-0 min-h-[18px] text-center text-xs" style={{ color: saveError || membersError ? '#fca5a5' : 'rgba(255,255,255,0.7)' }}>
              {saveError || membersError}
            </p>
            {allDone ? (
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center gap-3">
                  <motion.button
                    key="restart"
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={taskListOf().length > 0 ? restart : () => setStep('github')}
                    className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-white"
                    style={GLASS}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Retour
                  </motion.button>
                  <HoldButton onComplete={finish} loading={saving} disabled={!teamId}>
                    Terminer
                  </HoldButton>
                </div>
                <span className="text-[11px] text-white/55">Maintenez « Terminer » appuyé pour enregistrer</span>
              </div>
            ) : (
              <motion.button
                key="back"
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setStep('github')}
                className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-white"
                style={GLASS}
              >
                <ArrowLeft className="h-4 w-4" />
                Retour
              </motion.button>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default ProjectWelcome;
