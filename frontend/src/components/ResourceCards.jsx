import React, { useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { Download, FileText } from 'lucide-react';
import './ResourceCards.css';

const LONG = 220; // au-delà, la description est repliée

const Card = ({ item, index, onOpen }) => {
  const [open, setOpen] = useState(false);
  const date = item.createdAt ? new Date(item.createdAt) : null;
  const text = item.description || '';
  const long = text.length > LONG || text.split('\n').length > 3;

  return (
    <motion.article
      className="rcard"
      initial={{ opacity: 0, y: 48, rotateX: -18 }}
      animate={{ opacity: 1, y: 0, rotateX: 0 }}
      transition={{ type: 'spring', stiffness: 130, damping: 17, delay: Math.min(index * 0.12, 0.6) }}
      whileHover={{ y: -4 }}
    >
      {date && (
        <time className="rcard__date" dateTime={item.createdAt}>
          <span className="rcard__day">{date.getDate()}</span>
          <span>{date.toLocaleDateString('fr-FR', { month: 'long' })} {date.getFullYear()}</span>
          <span className="rcard__hour">{date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
        </time>
      )}
      <div className="rcard__body">
        <h2 className="rcard__title">{item.title}</h2>
        {text && (
          <div className="rcard__desc">
            <p className={long && !open ? 'rcard__clamp' : undefined}>{text}</p>
            {long && (
              <button type="button" className="rcard__more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
                {open ? 'Réduire' : 'Lire la suite'}
              </button>
            )}
          </div>
        )}
        {item.pdfName && (
          <button type="button" className="rcard__file" onClick={() => onOpen(item)}>
            <FileText size={20} aria-hidden="true" />
            <span>{item.pdfName}</span>
            <Download className="rcard__dl" size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </motion.article>
  );
};

/** Cours et TPs d'un module, du plus récent au plus ancien. La couleur suit la carte du module. */
const ResourceCards = ({ items, hue = 152, onOpen }) => (
  <MotionConfig reducedMotion="user">
    <div className="rcards" style={{ '--h': hue }}>
      {[...items]
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        .map((item, i) => (
          <Card key={item.id} item={item} index={i} onOpen={onOpen} />
        ))}
    </div>
  </MotionConfig>
);

export default ResourceCards;
