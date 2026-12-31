import React, { cloneElement, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import ActivityTimeline from './ActivityTimeline';
import { pinsFor } from './ProjectPins';
import GroupMessage from './StudentGroupMessage';
import Dock from './Dock';
import StudentAiChat from './StudentAiChat';
import './ProjectDock.css';

// Même fond que les cartes de l'espace projet
const PANEL = {
  background: 'linear-gradient(150deg, #0e0e10 0%, #19191b 38%, #2c2d31 100%)',
  boxShadow: '0 0 0 1px rgba(255,255,255,0.06), -18px 0 40px -18px #00000066',
  color: '#fafafa',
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
const ProjectSidePanel = ({ id, project, teamId, isLeader = false, hue, badges = {}, activity, members, onChange, onClose }) => {
  const pins = pinsFor(hue);
  const [opened, setOpened] = useState({ [id]: true }); // un chat ouvert reste monté : brouillon et messages conservés

  useEffect(() => {
    setOpened((cur) => (cur[id] ? cur : { ...cur, [id]: true }));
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
      badgeColor: p.color, // sinon le Dock met sa couleur rouge par défaut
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
      {opened['groupe-message'] && (
        <div className={id === 'groupe-message' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          <GroupMessage key={`${project.id}:${teamId}`} projectId={project.id} teamId={teamId} />
        </div>
      )}
      {opened.prof && (
        <div className={id === 'prof' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          <GroupMessage
            key={`${project.id}:${teamId}:prof`}
            projectId={project.id}
            teamId={teamId}
            channel="prof"
            canWrite={isLeader}
            accent={pins.find((p) => p.id === 'prof').color}
            emptyHint={isLeader ? 'Écrivez au professeur au nom de votre groupe.' : 'Les échanges entre votre leader et le professeur apparaîtront ici.'}
          />
        </div>
      )}
      {opened.ia && (
        <div className={id === 'ia' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          <StudentAiChat key={project.id} projectId={project.id} active={id === 'ia'} />
        </div>
      )}
      {id !== 'groupe-message' && id !== 'prof' && id !== 'ia' && (
        <motion.div
          key={id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="min-h-0 flex-1 overflow-y-auto p-5"
          style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.25) transparent' }}
        >
          {id === 'statistiques' ? (
            <ActivityTimeline activity={teamId ? activity : { events: [] }} members={members} />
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
