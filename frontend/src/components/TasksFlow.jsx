import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Plus, X } from 'lucide-react';
import api from '../api/client';
import { confirmAction, showToast } from '../lib/alerts';
import BranchedMenu from './BranchedMenu';
import MiniTaskManager from './MiniTaskManager';

/**
 * Contenu de la carte « Liste des tâches » (étudiant).
 *  1) première visite : consigne écrite en direct + « Next » ;
 *  2) pour chacune de MES tâches (celles que le leader m'a attribuées) : je saisis mes mini-tâches une par une (4 maximum, facultatif) ;
 *  3) dernier « Next » : animation de chargement pendant l'enregistrement en base de données ;
 *  4) liste de mes tâches avec leurs mini-tâches en dessous.
 * Si les mini-tâches sont déjà enregistrées, on affiche directement la liste (ni consigne, ni saisie).
 * Dans la liste, chaque mini-tâche a un statut (Pas encore / En cours / Fini) ; une mini-tâche « Fini » est définitive.
 * La carte garde toujours la même hauteur : le contenu défile à l'intérieur.
 */

const MAX_MINI = 4;
const MAX_LEN = 100;

const TASKS_TEXT =
  'Vous pouvez présenter chacune de vos tâches sous forme de mini-tâches. ' +
  'Nous vous demandons toutefois de ne pas dépasser 4 mini-tâches par tâche : cette limite vous aide, vous et votre groupe, à mieux organiser la réalisation du projet. ' +
  "Chaque fois qu'une tâche est terminée, elle apparaît chez vos coéquipiers ; chacun peut ainsi savoir où en est l'ensemble du groupe.";

// Effet « machine à écrire » : nombre de caractères déjà écrits (courte pause après la ponctuation)
const useTypewriter = (text, { start = 1300, speed = 22 } = {}) => {
  const [count, setCount] = useState(0);
  useEffect(() => {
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
        timer = setTimeout(tick, speed + (/[.;:]/.test(last) ? 160 : last === ',' ? 80 : 0));
      }
    };
    timer = setTimeout(tick, start);
    return () => clearTimeout(timer);
  }, [text, start, speed]);
  return count;
};

const errorText = (err) => err?.response?.data?.message || err?.response?.data?.error || 'Impossible de contacter le serveur. Réessayez.';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const EASE = [0.22, 1, 0.36, 1];
// Chaque écran sort en s'envolant légèrement vers le haut en se floutant, le suivant arrive du bas
const screen = {
  initial: { opacity: 0, y: 18, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.45, ease: EASE } },
  exit: { opacity: 0, y: -18, filter: 'blur(8px)', transition: { duration: 0.3, ease: 'easeIn' } },
};

const PillButton = ({ children, onClick, disabled, ghost }) => (
  <motion.button
    type="button"
    disabled={disabled}
    onClick={onClick}
    whileHover={disabled ? undefined : { scale: 1.04 }}
    whileTap={disabled ? undefined : { scale: 0.97 }}
    className={`inline-flex items-center gap-2 rounded-full border px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 ${
      ghost ? 'border-white/15 bg-transparent hover:bg-white/10' : 'border-white/25 bg-white/10 hover:bg-white/15'
    }`}
  >
    {children}
  </motion.button>
);

// ---------- 1) consigne ----------
const Intro = ({ onNext }) => {
  const typed = useTypewriter(TASKS_TEXT);
  const finished = typed >= TASKS_TEXT.length;
  return (
    <div className="flex min-h-[316px] flex-col items-center justify-center gap-6 p-6">
      <p className="relative m-0 max-w-lg text-center text-[15.5px] leading-relaxed" aria-label={TASKS_TEXT}>
        {/* texte complet invisible : réserve la place, la carte ne bouge pas pendant l'écriture */}
        <span className="invisible" aria-hidden="true">{TASKS_TEXT}</span>
        <span className="absolute inset-0 text-white/90" aria-hidden="true">
          {TASKS_TEXT.slice(0, typed)}
          {!finished && <span className="ml-0.5 inline-block h-[1.1em] w-[2px] animate-pulse bg-white align-middle" />}
        </span>
      </p>
      <div className="flex min-h-[42px] items-center justify-center">
        {finished && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}>
            <PillButton onClick={onNext}>
              Next
              <ArrowRight className="h-4 w-4" />
            </PillButton>
          </motion.div>
        )}
      </div>
    </div>
  );
};

// ---------- 2) saisie des mini-tâches, une tâche à la fois ----------
const Editor = ({ tasks, index, drafts, setDrafts, error, onBack, onNext }) => {
  const task = tasks[index];
  const list = drafts[task.title] || [];
  const [value, setValue] = useState('');
  const [dup, setDup] = useState(false);
  const full = list.length >= MAX_MINI;
  const listRef = useRef(null);

  // la dernière mini-tâche ajoutée reste visible quand la liste défile
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [list.length]);

  useEffect(() => {
    setValue('');
    setDup(false);
  }, [index]);

  const update = (next) => setDrafts((d) => ({ ...d, [task.title]: next }));
  const add = () => {
    const text = value.trim().replace(/\s+/g, ' ');
    if (!text || full) return;
    if (list.some((m) => m.toLowerCase() === text.toLowerCase())) {
      setDup(true);
      return;
    }
    update([...list, text]);
    setValue('');
    setDup(false);
  };

  return (
    <div className="flex h-[316px] flex-col gap-3 p-4">
      <div className="flex flex-shrink-0 items-center justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-white/50">
          Tâche {index + 1} / {tasks.length}
        </span>
        <span className="flex items-center gap-1.5" aria-hidden="true">
          {tasks.map((t, i) => (
            <span
              key={t.title}
              className="h-1.5 rounded-full transition-all duration-300"
              style={{ width: i === index ? 22 : 8, background: i <= index ? '#fff' : 'rgba(255,255,255,0.25)' }}
            />
          ))}
        </span>
      </div>

      <div className="flex-shrink-0 rounded-2xl px-4 py-2.5" style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)' }}>
        <p className="m-0 break-words text-center text-[15px] font-bold leading-snug text-white">{task.title}</p>
      </div>

      <ul
        ref={listRef}
        className="m-0 flex min-h-0 flex-1 list-none flex-col gap-1.5 overflow-y-auto p-0"
        style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.25) transparent' }}
      >
        <AnimatePresence initial={false}>
          {list.map((m, i) => (
            <motion.li
              key={m}
              layout
              initial={{ opacity: 0, x: -16, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 16, scale: 0.96 }}
              transition={{ duration: 0.28, ease: EASE }}
              className="flex flex-shrink-0 items-center gap-3 rounded-xl px-3 py-1.5 text-[13.5px] text-white/90"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}
            >
              <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-white/15 text-[11px] font-bold">{i + 1}</span>
              <span className="min-w-0 flex-1 break-words">{m}</span>
              <button
                type="button"
                onClick={() => update(list.filter((x) => x !== m))}
                aria-label={`Retirer la mini-tâche ${m}`}
                className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
        {!list.length && <li className="py-1 text-center text-xs italic text-white/40">Aucune mini-tâche pour l'instant (facultatif).</li>}
      </ul>

      <div className="flex flex-shrink-0 flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <input
            value={value}
            maxLength={MAX_LEN}
            disabled={full}
            onChange={(e) => {
              setValue(e.target.value);
              setDup(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
            placeholder={full ? `${MAX_MINI} mini-tâches maximum atteintes` : 'Ajouter une mini-tâche…'}
            aria-label="Nouvelle mini-tâche"
            className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm text-white outline-none placeholder:text-white/35 focus:border-white/40 disabled:opacity-50"
          />
          <button
            type="button"
            onClick={add}
            disabled={full || !value.trim()}
            aria-label="Ajouter la mini-tâche"
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center justify-between text-[11px] text-white/45">
          <span className={dup ? 'text-amber-300' : ''}>{dup ? 'Cette mini-tâche existe déjà.' : 'Appuyez sur Entrée pour ajouter.'}</span>
          <span>{list.length} / {MAX_MINI}</span>
        </div>
        {error && <p className="m-0 text-center text-xs text-red-300" role="alert">{error}</p>}
        <div className="flex items-center justify-center gap-3">
          {index > 0 && (
            <PillButton ghost onClick={onBack}>
              <ArrowLeft className="h-4 w-4" />
              Retour
            </PillButton>
          )}
          <PillButton onClick={onNext}>
            Next
            <ArrowRight className="h-4 w-4" />
          </PillButton>
        </div>
      </div>
    </div>
  );
};

// ---------- 3) chargement pendant l'enregistrement en base de données ----------
const SAVING_STEPS = ['Envoi de vos mini-tâches…', 'Enregistrement dans la base de données…', 'Vérification…'];

const Saving = ({ done }) => {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => Math.min(s + 1, SAVING_STEPS.length - 1)), 650);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex min-h-[316px] flex-col items-center justify-center gap-5 p-6" role="status" aria-live="polite">
      <div className="relative flex h-16 w-16 items-center justify-center">
        <svg className="absolute inset-0" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle cx="32" cy="32" r="27" stroke="rgba(255,255,255,0.12)" strokeWidth="4" />
          <motion.circle
            cx="32"
            cy="32"
            r="27"
            stroke="#fff"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="170"
            initial={{ rotate: -90, strokeDashoffset: 130 }}
            animate={done ? { rotate: -90, strokeDashoffset: 0 } : { rotate: 270, strokeDashoffset: [130, 60, 130] }}
            transition={done ? { duration: 0.4 } : { duration: 1.3, ease: 'linear', repeat: Infinity }}
            style={{ originX: '50%', originY: '50%' }}
          />
        </svg>
        <AnimatePresence>
          {done && (
            <motion.span initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 18 }}>
              <Check className="h-7 w-7 text-white" strokeWidth={3} />
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <div className="relative h-5 w-full text-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={done ? 'ok' : step}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
            className="m-0 text-sm font-semibold text-white/85"
          >
            {done ? 'Enregistré dans la base de données' : SAVING_STEPS[step]}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
};

// ---------- 4) liste finale : mes tâches (sections) + mini-tâches (branches) avec leur statut ----------
const STATUSES = [
  { key: 'PAS_ENCORE', label: 'Pas encore', color: '#d4d4d8', bg: 'rgba(255,255,255,0.18)' },
  { key: 'EN_COURS', label: 'En cours', color: '#fbbf24', bg: 'rgba(251,191,36,0.22)' },
  { key: 'FINI', label: 'Fini', color: '#4ade80', bg: 'rgba(74,222,128,0.22)' },
];

// Sélecteur de statut d'une mini-tâche. « Fini » est définitif : les autres choix sont alors verrouillés.
const StatusSwitch = ({ mini, busy, onChange }) => {
  const locked = mini.status === 'FINI';
  return (
    <span
      role="group"
      aria-label={`Statut de la mini-tâche ${mini.title}`}
      className="inline-flex items-center gap-0.5 rounded-full p-0.5"
      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)' }}
      title={locked ? 'Mini-tâche terminée : elle ne peut plus être modifiée.' : undefined}
    >
      {STATUSES.map((st) => {
        const on = mini.status === st.key;
        return (
          <button
            key={st.key}
            type="button"
            aria-pressed={on}
            disabled={busy || (locked && !on)}
            onClick={() => !on && onChange(mini, st.key)}
            className="inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[11px] font-semibold leading-none transition-colors disabled:cursor-not-allowed"
            style={{
              background: on ? st.bg : 'transparent',
              color: on ? st.color : locked ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.5)',
            }}
          >
            {st.key === 'FINI' && <Check className="h-3 w-3" strokeWidth={3} />}
            {st.label}
          </button>
        );
      })}
    </span>
  );
};

const Count = ({ done, total }) => (
  <span
    className="rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none"
    style={{
      background: done === total ? 'rgba(74,222,128,0.22)' : 'rgba(255,255,255,0.12)',
      color: done === total ? '#4ade80' : 'rgba(255,255,255,0.75)',
    }}
  >
    {done}/{total}
  </span>
);

const TaskList = ({ tasks, busyId, onStatus, openIndex, onEdit }) => {
  const items = tasks.map((t, i) => {
    const minis = t.miniTasks || [];
    const item = { value: `task-${i}`, label: t.title };
    if (minis.length) {
      item.meta = <Count done={minis.filter((m) => m.status === 'FINI').length} total={minis.length} />;
      item.children = minis.map((m) => ({
        value: `mini-${m.id}`,
        label: m.title,
        trailing: <StatusSwitch mini={m} busy={busyId === m.id} onChange={onStatus} />,
      }));
    } else {
      // sans mini-tâche : la tâche elle-même porte le statut
      const self = { id: `task:${t.title}`, title: t.title, status: t.status || 'PAS_ENCORE', task: true };
      item.meta = <Count done={self.status === 'FINI' ? 1 : 0} total={1} />;
      item.children = [
        { value: `self-${i}`, label: t.title, trailing: <StatusSwitch mini={self} busy={busyId === self.id} onChange={onStatus} /> },
      ];
    }
    item.children = [...item.children, { value: `edit-${i}`, label: '✎ Modifier les mini-tâches' }];
    return item;
  });
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="h-[316px] overflow-y-auto px-4 py-3"
      style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.25) transparent' }}
    >
      <BranchedMenu
        items={items}
        defaultOpen={[openIndex]}
        onSelect={(value) => String(value).startsWith('edit-') && onEdit(Number(String(value).slice(5)))}
        exclusive
        width="100%"
        rowHeight={38}
        indent={40}
        fontSize={14}
        trailingWidth={206}
        color="#f5f5f5"
        accentColor="#ffffff"
        lineColor="#52525b"
      />
    </motion.div>
  );
};

const Message = ({ children, action }) => (
  <div className="flex min-h-[316px] flex-col items-center justify-center gap-4 p-6 text-center">
    <p className="m-0 max-w-xs text-sm leading-relaxed text-white/70">{children}</p>
    {action}
  </div>
);

const TasksFlow = ({ projectId, teamId }) => {
  const [phase, setPhase] = useState('loading'); // loading | intro | edit | saving | list | empty | error
  const [tasks, setTasks] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [index, setIndex] = useState(0);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [managing, setManaging] = useState(null); // numéro de la tâche en cours de modification
  const [openIndex, setOpenIndex] = useState(0); // tâche dépliée au retour dans la liste

  const load = useCallback(async () => {
    if (!teamId) {
      setPhase('empty');
      return;
    }
    setPhase('loading');
    try {
      const { data } = await api.get(`/students/projects/${projectId}/teams/${teamId}/tasks/me`);
      const list = data?.tasks || [];
      setTasks(list);
      setDrafts(Object.fromEntries(list.map((t) => [t.title, (t.miniTasks || []).map((m) => m.title)])));
      setPhase(!list.length ? 'empty' : data.done ? 'list' : 'intro');
    } catch {
      setPhase('error');
    }
  }, [projectId, teamId]);

  useEffect(() => {
    load();
  }, [load]);

  const finish = async () => {
    setSaveError('');
    setSaved(false);
    setPhase('saving');
    const started = Date.now();
    try {
      const body = { tasks: tasks.map((t) => ({ title: t.title, miniTasks: drafts[t.title] || [] })) };
      const { data } = await api.put(`/students/projects/${projectId}/teams/${teamId}/tasks/me/mini-tasks`, body);
      await wait(Math.max(0, 1900 - (Date.now() - started))); // l'animation reste visible même si le serveur répond vite
      setSaved(true);
      await wait(800);
      setTasks(data?.tasks || tasks);
      setPhase('list');
    } catch (err) {
      await wait(Math.max(0, 900 - (Date.now() - started)));
      setSaveError(errorText(err));
      setPhase('edit');
    }
  };

  // Changement de statut d'une mini-tâche (enregistré en base ; « Fini » est définitif, donc confirmation)
  const changeStatus = async (mini, status) => {
    if (busyId) return;
    if (status === 'FINI') {
      const ok = await confirmAction({
        title: mini.task ? 'Marquer cette tâche comme terminée ?' : 'Marquer cette mini-tâche comme terminée ?',
        text: `« ${mini.title} » ne pourra plus repasser à « En cours » ni à « Pas encore ».`,
        confirmText: 'Oui, terminée',
      });
      if (!ok) return;
    }
    setBusyId(mini.id);
    try {
      if (mini.task) {
        const { data } = await api.put(`/students/projects/${projectId}/teams/${teamId}/tasks/me/status`, { title: mini.title, status });
        setTasks(data.tasks);
      } else {
        const { data } = await api.put(`/students/projects/${projectId}/teams/${teamId}/tasks/me/mini-tasks/${mini.id}/status`, { status });
        setTasks((list) =>
          list.map((t) => ({ ...t, miniTasks: (t.miniTasks || []).map((m) => (m.id === mini.id ? { ...m, status: data?.status || status } : m)) })),
        );
      }
      window.dispatchEvent(new Event('smartcollab:mini-status')); // le menu Statistiques se met à jour
    } catch (err) {
      showToast(errorText(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  // Ajout / modification / suppression : le serveur renvoie mes tâches à jour
  const miniRequest = async (method, path, body) => {
    const url = `/students/projects/${projectId}/teams/${teamId}/tasks/me/mini-tasks${path}`;
    const { data } = await api.request({ method, url, data: body });
    setTasks(data.tasks);
    window.dispatchEvent(new Event('smartcollab:mini-status')); // avancement et Statistiques se mettent à jour
  };

  const next = () => {
    if (index < tasks.length - 1) setIndex(index + 1);
    else finish();
  };

  let body;
  if (phase === 'loading') {
    body = <Message>Chargement de vos tâches…</Message>;
  } else if (phase === 'error') {
    body = (
      <Message action={<PillButton onClick={load}>Réessayer</PillButton>}>
        Impossible de charger vos tâches pour le moment.
      </Message>
    );
  } else if (phase === 'empty') {
    body = <Message>Aucune tâche ne vous a été attribuée pour le moment. Le leader du groupe peut vous en confier.</Message>;
  } else if (phase === 'intro') {
    body = <Intro onNext={() => setPhase('edit')} />;
  } else if (phase === 'edit') {
    body = (
      <Editor
        tasks={tasks}
        index={index}
        drafts={drafts}
        setDrafts={setDrafts}
        error={saveError}
        onBack={() => setIndex((i) => Math.max(0, i - 1))}
        onNext={next}
      />
    );
  } else if (phase === 'saving') {
    body = <Saving done={saved} />;
  } else if (managing !== null && tasks[managing]) {
    body = <MiniTaskManager task={tasks[managing]} errorText={errorText} onRequest={miniRequest} onClose={() => setManaging(null)} />;
  } else {
    const edit = (i) => {
      setOpenIndex(i);
      setManaging(i);
    };
    body = <TaskList tasks={tasks} busyId={busyId} onStatus={changeStatus} openIndex={openIndex} onEdit={edit} />;
  }

  // une clé par écran : l'ancien s'efface en s'envolant, le nouveau arrive ; passer d'une tâche à l'autre rejoue aussi l'animation
  const key = phase === 'edit' ? `edit-${index}` : phase === 'list' && managing !== null ? `manage-${managing}` : phase;
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={key} {...screen}>
        {body}
      </motion.div>
    </AnimatePresence>
  );
};

export default TasksFlow;
