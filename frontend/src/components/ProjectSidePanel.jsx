import React, { cloneElement, useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import api from '../api/client';
import { pinsFor } from './ProjectPins';
import GroupMessage from './GroupMessage';
import Dock from './Dock';
import './ProjectDock.css';

// Même fond que les cartes de l'espace projet
const PANEL = {
  background: 'linear-gradient(150deg, #0e0e10 0%, #19191b 38%, #2c2d31 100%)',
  boxShadow: '0 0 0 1px rgba(255,255,255,0.06), -18px 0 40px -18px #00000066',
  color: '#fafafa',
};

const STATUSES = [
  { key: 'PAS_ENCORE', label: 'Pas encore', color: '#d4d4d8' },
  { key: 'EN_COURS', label: 'En cours', color: '#fbbf24' },
  { key: 'FINI', label: 'Fini', color: '#4ade80' },
];

// ---------- Statistiques : mes mini-tâches par statut, et l'avancement de chaque tâche ----------
const Stats = ({ projectId, teamId }) => {
  const [data, setData] = useState(null); // null = chargement, false = erreur
  const load = useCallback(async () => {
    if (!teamId) {
      setData({ done: false, tasks: [] });
      return;
    }
    try {
      const res = await api.get(`/students/projects/${projectId}/teams/${teamId}/tasks/me`);
      setData(res.data);
    } catch {
      setData(false);
    }
  }, [projectId, teamId]);

  useEffect(() => {
    load();
    // la liste des tâches (à côté) prévient quand un statut change
    window.addEventListener('smartcollab:mini-status', load);
    return () => window.removeEventListener('smartcollab:mini-status', load);
  }, [load]);

  if (data === null) return <p className="m-0 text-sm text-white/60">Chargement…</p>;
  if (data === false) return <p className="m-0 text-sm text-white/60">Impossible de charger vos statistiques pour le moment.</p>;

  const minis = (data.tasks || []).flatMap((t) => t.miniTasks || []);
  if (!data.done || !minis.length) {
    return (
      <p className="m-0 text-sm leading-relaxed text-white/60">
        {!data.done
          ? 'Renseignez vos mini-tâches dans « Liste des tâches » : vos statistiques apparaîtront ici.'
          : "Vous n'avez enregistré aucune mini-tâche : il n'y a rien à compter pour le moment."}
      </p>
    );
  }
  const count = (key) => minis.filter((m) => m.status === key).length;
  const total = minis.length;
  const percent = Math.round((count('FINI') / total) * 100);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="m-0 text-[11px] uppercase tracking-wide text-white/50">Mon avancement</p>
          <p className="m-0 mt-1 text-4xl font-bold leading-none text-white">{percent} %</p>
        </div>
        <p className="m-0 text-xs text-white/55">
          {count('FINI')} / {total} mini-tâches terminées
        </p>
      </div>

      {/* barre empilée : fini / en cours / pas encore */}
      <div className="flex h-3 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.08)' }} role="img" aria-label={`${percent} % de mini-tâches terminées`}>
        {[STATUSES[2], STATUSES[1], STATUSES[0]].map((s) => (
          <motion.div
            key={s.key}
            initial={{ width: 0 }}
            animate={{ width: `${(count(s.key) / total) * 100}%` }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            style={{ background: s.color, opacity: s.key === 'PAS_ENCORE' ? 0.35 : 1 }}
          />
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3">
        {STATUSES.map((s) => (
          <div key={s.key} className="rounded-2xl px-3 py-3" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <p className="m-0 text-2xl font-bold leading-none" style={{ color: s.color }}>{count(s.key)}</p>
            <p className="m-0 mt-1.5 text-[11px] font-semibold text-white/60">{s.label}</p>
          </div>
        ))}
      </div>

      <div>
        <p className="m-0 mb-2 text-[11px] uppercase tracking-wide text-white/50">Par tâche</p>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {data.tasks.map((t) => {
            const list = t.miniTasks || [];
            const done = list.filter((m) => m.status === 'FINI').length;
            return (
              <li key={t.title}>
                <div className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="min-w-0 flex-1 truncate font-semibold text-white/90" title={t.title}>{t.title}</span>
                  <span className="flex-shrink-0 text-xs text-white/55">{list.length ? `${done}/${list.length}` : 'Aucune mini-tâche'}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.08)' }}>
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: list.length ? `${(done / list.length) * 100}%` : 0 }}
                    transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full rounded-full"
                    style={{ background: '#4ade80' }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

/**
 * Menu qui sort du côté droit de l'écran quand on clique sur un raccourci du Pin Cluster.
 * Même fond que les cartes ; se ferme avec la croix ou Échap.
 */
/**
 * Menu qui sort du côté droit de l'écran quand on clique sur un raccourci du Pin Cluster.
 * En haut, centré : un Dock (React Bits) avec les mêmes icônes que le Pin Cluster (blanches ; l'icône du menu ouvert prend la couleur
 * de sa pastille). Le nom s'écrit au-dessus de l'icône survolée, un clic change de menu, le point sous l'icône marque le menu ouvert,
 * et la croix à la fin ferme le menu (Échap aussi).
 * badges : { [idDuRaccourci]: nombre } pour afficher une notification (dans la couleur du raccourci) sur une icône.
 */
const ProjectSidePanel = ({ id, project, teamId, hue, badges = {}, onChange, onClose }) => {
  const pins = pinsFor(hue);
  const [chatSeen, setChatSeen] = useState(id === 'groupe-message'); // le chat reste monté une fois ouvert : brouillon et messages conservés
  const [profSeen, setProfSeen] = useState(id === 'prof');

  useEffect(() => {
    if (id === 'groupe-message') setChatSeen(true);
    if (id === 'prof') setProfSeen(true);
  }, [id]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const current = pins.find((p) => p.id === id);
  // Icône d'une tuile du Dock. Tout est en style direct (pas de dépendance à une feuille CSS) :
  //  - au repos : icône BLANCHE sur la tuile sombre du Dock ;
  //  - menu ouvert : la tuile prend la couleur de la pastille du Pin Cluster et l'icône redevient sombre.
  const glyph = (el, on, color) => (
    <span
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: on ? color : 'transparent',
        transition: 'background-color 0.25s ease',
      }}
    >
      {cloneElement(el, {
        width: undefined,
        height: undefined,
        style: { width: '58%', height: '58%', filter: on ? 'none' : 'brightness(0) invert(1)', transition: 'filter 0.25s ease' },
      })}
    </span>
  );
  const items = [
    ...pins.map((p) => ({
      icon: glyph(p.icon, p.id === id, p.color),
      label: p.title,
      className: `pin-${p.id}${p.id === id ? ' is-active' : ''}`,
      active: p.id === id,
      badge: badges[p.id] > 0 ? badges[p.id] : undefined,
      onClick: () => p.id !== id && onChange?.(p.id),
    })),
    { separator: true },
    { icon: <X size="1em" strokeWidth={2.2} aria-hidden="true" />, label: 'Fermer', onClick: onClose },
  ];
  const dockColors = Object.fromEntries(pins.map((p) => [`--pin-${p.id}`, p.color]));

  return createPortal(
    <motion.aside
      role="dialog"
      aria-label={current?.title || 'Menu'}
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', stiffness: 210, damping: 28 }}
      className="fixed bottom-0 right-0 z-40 flex w-[580px] max-w-full flex-col overflow-hidden rounded-tl-[22px]"
      style={{ ...PANEL, top: 64 }}
    >
      <header className="relative h-[108px] flex-shrink-0" style={{ background: 'rgba(255,255,255,0.045)', borderBottom: '1px solid rgba(255,255,255,0.09)' }}>
        <Dock
          className="pin-dock"
          items={items}
          position="bottom"
          baseItemSize={40}
          magnification={54}
          distance={110}
          panelHeight={58}
          gap={8}
          roundness={1}
          accentColor="#ffffff"
          showLabels
          showIndicators
          showBadges
          style={{ ...dockColors, '--dock-dot': current?.color }}
        />
      </header>
      {chatSeen && (
        <div className={id === 'groupe-message' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          <GroupMessage key={`team:${project.id}:${teamId}`} projectId={project.id} teamId={teamId} channel="TEAM" />
        </div>
      )}
      {profSeen && (
        <div className={id === 'prof' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          <GroupMessage
            key={`prof:${project.id}:${teamId}`}
            projectId={project.id}
            teamId={teamId}
            channel="PROF_TEAM"
            emptyTitle="Discussion avec le professeur"
            emptyDescription="Posez vos questions ou consultez les notes de cours, TP et PDF partagés avec votre équipe."
          />
        </div>
      )}
      {id !== 'groupe-message' && id !== 'prof' && (
        <motion.div
          key={id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="min-h-0 flex-1 overflow-y-auto p-5"
          style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.25) transparent' }}
        >
          {id === 'statistiques' ? (
            <Stats projectId={project.id} teamId={teamId} />
          ) : (
            <p className="m-0 text-sm leading-relaxed text-white/60">Cette section arrive bientôt.</p>
          )}
        </motion.div>
      )}
    </motion.aside>,
    document.body,
  );
};

export default ProjectSidePanel;
