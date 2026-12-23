import React from 'react';
import { motion } from 'motion/react';
import { Clock } from 'lucide-react';
import { assetUrl } from '../api/client';
import './ProfessorModuleCard.css';

const initials = (p) => `${(p.firstName || '?')[0] || ''}${(p.lastName || '')[0] || ''}`.toUpperCase();

export const formatVisit = (iso) => {
  if (!iso) return 'Aucune activité';
  return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
};

// Fond de la page : simple dégradé fixe, vert frais qui s'éclaircit vers le blanc (aucune animation)
export const CardBackdrop = () => <div className="mcard-bg" aria-hidden="true" />;

// Carte d'un module en "verre" : couleur dégradée depuis le haut, fixe pour chaque carte (voir utils/cardColors.js)
// photo du professeur + nom (en haut), nom du module (au centre), date de ma dernière activité (en bas à droite)
export const ProfessorModuleCard = ({ professor, module, lastVisitedAt, onOpen, index = 0, hue = 152 }) => {
  // la lumière suit le pointeur
  const follow = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  };

  const words = String(module || '').split(/\s+/).filter(Boolean);
  const delay = Math.min(index, 8) * 0.07;

  return (
    <motion.button
      type="button"
      onClick={onOpen}
      onPointerMove={follow}
      initial={{ opacity: 0, y: 36, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -8 }}
      whileTap={{ scale: 0.98 }}
      className="mcard"
      style={{ '--h': hue }}
    >
      <span className="mcard__glare" aria-hidden="true" />

      <div className="mcard__head">
        <span className="mcard__avatar">
          {professor.avatarUrl ? (
            <img src={assetUrl(professor.avatarUrl)} alt="" draggable="false" />
          ) : (
            <span>{initials(professor)}</span>
          )}
        </span>
        <span className="mcard__prof">
          {professor.firstName} {professor.lastName}
        </span>
      </div>

      <div className="mcard__body">
        <h3 className="mcard__title">
          {words.map((w, i) => (
            <motion.span
              key={`${w}-${i}`}
              className="mcard__word"
              initial={{ opacity: 0, y: 16, filter: 'blur(8px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.65, delay: delay + 0.25 + i * 0.09, ease: [0.22, 1, 0.36, 1] }}
            >
              {w}
            </motion.span>
          ))}
        </h3>
        <span className="mcard__rule" aria-hidden="true" />
      </div>

      <div className="mcard__foot">
        <span className="mcard__visit">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          {formatVisit(lastVisitedAt)}
        </span>
      </div>
    </motion.button>
  );
};
