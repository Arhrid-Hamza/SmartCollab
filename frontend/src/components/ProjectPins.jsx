import React from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import PinCluster from './PinCluster';
import profIcon from '../assets/pins/prof.png';
import statsIcon from '../assets/pins/statistiques.png';
import messageIcon from '../assets/pins/groupe-message.png';
import callIcon from '../assets/pins/groupe-call.png';
import aiIcon from '../assets/pins/ia.png';

const icon = (src) => <img src={src} alt="" width={22} height={22} draggable={false} className="pin-icon" />;

// Raccourcis de l'espace projet. Le nom s'écrit au survol de chaque pastille.
// Couleurs fixes et expressives (une par sens) ; seule « Prof » n'est pas fixe : elle suit la couleur de la carte du module,
// comme la navbar (même teinte que `accentHue`).
export const PIN_COLORS = {
  statistiques: '#ffb938', // ambre : chiffres, progression
  'groupe-message': '#2fd4a0', // émeraude : discussion
  'groupe-call': '#4da3ff', // bleu : appel / visio
  ia: '#9b7bff', // violet : intelligence artificielle
};

export const pinsFor = (hue = 152) => [
  { id: 'prof', title: 'Prof', color: `hsl(${hue} 72% 62%)`, icon: icon(profIcon) },
  { id: 'statistiques', title: 'Statistiques', color: PIN_COLORS.statistiques, icon: icon(statsIcon) },
  { id: 'groupe-message', title: 'Groupe message', color: PIN_COLORS['groupe-message'], icon: icon(messageIcon) },
  { id: 'groupe-call', title: 'Groupe call', color: PIN_COLORS['groupe-call'], icon: icon(callIcon) },
  { id: 'ia', title: 'IA', color: PIN_COLORS.ia, icon: icon(aiIcon) },
];

// Valeur par défaut (sans teinte de carte)
export const PINS = pinsFor();

/**
 * Pin Cluster en bas à droite de l'écran (sans carte). Les pins s'ouvrent en cercle autour du bouton : on garde assez de marge
 * avec le bord de l'écran (rayon + demi-pastille) pour que le cercle ne soit jamais coupé.
 * onSelect(id) : à brancher sur chaque raccourci ('prof', 'statistiques', 'groupe-message', 'groupe-call', 'ia').
 * Rendu dans document.body pour que « fixed » reste collé à l'écran même si un parent est animé (transform).
 */
const ProjectPins = ({ onSelect, hue, badges = {} }) =>
  createPortal(
    <div className="fixed z-40" style={{ right: 116, bottom: 116 }}>
      {/* apparition : fondu + zoom depuis le point d'ancrage (monté seulement quand les cartes ont fini leur animation) */}
      <motion.div
        initial={{ opacity: 0, scale: 0.4, filter: 'blur(8px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        exit={{ opacity: 0, scale: 0.4, filter: 'blur(8px)', transition: { duration: 0.25 } }}
        transition={{ type: 'spring', stiffness: 220, damping: 20, opacity: { duration: 0.35 }, filter: { duration: 0.4 } }}
        style={{ transformOrigin: '0 0' }}
      >
      <PinCluster
        pins={pinsFor(hue).map((p) => ({ ...p, badge: badges[p.id] }))}
        selectable={false}
        onChange={(id) => onSelect?.(id)}
        radius={74}
        pinSize={40}
        surfaceColor="#19191b"
        inkColor="#fafafa"
        ariaLabel="Raccourcis du projet"
      />
      </motion.div>
    </div>,
    document.body,
  );

export default ProjectPins;
