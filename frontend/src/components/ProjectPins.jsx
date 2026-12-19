import React from 'react';
import { createPortal } from 'react-dom';
import PinCluster from './PinCluster';
import profIcon from '../assets/pins/prof.png';
import statsIcon from '../assets/pins/statistiques.png';
import messageIcon from '../assets/pins/groupe-message.png';
import callIcon from '../assets/pins/groupe-call.png';
import aiIcon from '../assets/pins/ia.png';

const icon = (src) => <img src={src} alt="" width={22} height={22} draggable={false} className="pin-icon" />;

// Raccourcis de l'espace projet. Le nom s'écrit au survol de chaque pastille.
const PINS = [
  { id: 'prof', title: 'Prof', color: '#ff9c6a', icon: icon(profIcon) },
  { id: 'statistiques', title: 'Statistiques', color: '#ffcf69', icon: icon(statsIcon) },
  { id: 'groupe-message', title: 'Groupe message', color: '#77d5a5', icon: icon(messageIcon) },
  { id: 'groupe-call', title: 'Groupe call', color: '#96c5ff', icon: icon(callIcon) },
  { id: 'ia', title: 'IA', color: '#ff93ae', icon: icon(aiIcon) },
];

/**
 * Pin Cluster en bas à droite de l'écran (sans carte). Les pins s'ouvrent en cercle autour du bouton : on garde assez de marge
 * avec le bord de l'écran (rayon + demi-pastille) pour que le cercle ne soit jamais coupé.
 * onSelect(id) : à brancher sur chaque raccourci ('prof', 'statistiques', 'groupe-message', 'groupe-call', 'ia').
 * Rendu dans document.body pour que « fixed » reste collé à l'écran même si un parent est animé (transform).
 */
const ProjectPins = ({ onSelect }) =>
  createPortal(
    <div className="fixed z-40" style={{ right: 116, bottom: 116 }}>
      <PinCluster
        pins={PINS}
        selectable={false}
        onChange={(id) => onSelect?.(id)}
        radius={74}
        pinSize={40}
        surfaceColor="#19191b"
        inkColor="#fafafa"
        ariaLabel="Raccourcis du projet"
      />
    </div>,
    document.body,
  );

export default ProjectPins;
