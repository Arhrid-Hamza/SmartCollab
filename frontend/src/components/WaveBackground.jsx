import React, { useId } from 'react';
import './WaveBackground.css';

/**
 * Fond de l'espace projet, d'après la maquette : fond presque blanc très légèrement teinté, deux voiles pâles
 * (à gauche et à droite) et UNE seule vague marquée dans le coin bas-gauche, qui s'efface vers le centre.
 * Toutes les couleurs dérivent de la teinte (hue) du professeur : la même que la barre de navigation (hsl(hue 68% 30%)).
 */
const WaveBackground = ({ hue = 200 }) => {
  const id = useId().replace(/:/g, '');
  const h = hue;
  return (
    <svg className="wave-bg" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-base`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`hsl(${h} 45% 98%)`} />
          <stop offset="1" stopColor={`hsl(${h} 50% 95%)`} />
        </linearGradient>
        <linearGradient id={`${id}-veil`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`hsl(${h} 70% 92%)`} stopOpacity="0.9" />
          <stop offset="1" stopColor={`hsl(${h} 70% 96%)`} stopOpacity="0.3" />
        </linearGradient>
        <linearGradient id={`${id}-wave`} x1="0" y1="0" x2="1" y2="0.35">
          <stop offset="0" stopColor={`hsl(${h} 72% 46%)`} />
          <stop offset="0.55" stopColor={`hsl(${h} 70% 34%)`} />
          <stop offset="1" stopColor={`hsl(${h} 68% 28%)`} />
        </linearGradient>
        <linearGradient id={`${id}-fade`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.78" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={`${id}-mask`} maskUnits="userSpaceOnUse" x="0" y="0" width="1440" height="900">
          <rect width="1440" height="900" fill={`url(#${id}-fade)`} />
        </mask>
      </defs>

      <rect width="1440" height="900" fill={`url(#${id}-base)`} />

      {/* voile clair haut-gauche → haut-droite, très discret */}
      <path d="M0 0H1440V120C1180 96 900 190 640 150C400 112 190 60 0 130Z" fill={`hsl(${h} 70% 94%)`} fillOpacity="0.55" />

      {/* voile pâle à gauche, au-dessus de la vague */}
      <path d="M0 520C120 560 240 660 370 740C520 832 700 880 900 900H0Z" fill={`url(#${id}-veil)`} />

      {/* voile pâle à droite */}
      <path d="M1440 470C1330 520 1270 640 1170 720C1080 790 990 850 880 900H1440Z" fill={`url(#${id}-veil)`} fillOpacity="0.8" />

      {/* la vague du coin bas-gauche, qui s'estompe vers le centre */}
      <g mask={`url(#${id}-mask)`}>
        <g>
          <path
            d="M-30 735C150 735 300 798 470 850C610 892 760 902 940 902H-30Z"
            fill={`url(#${id}-wave)`}
          />
          <path
            d="M-30 735C150 735 300 798 470 850C610 892 760 902 940 902"
            fill="none"
            stroke={`hsl(${h} 90% 75%)`}
            strokeOpacity="0.45"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
        <path d="M-30 826C120 832 250 874 380 902H-30Z" fill={`hsl(${h} 68% 22%)`} fillOpacity="0.85" />
      </g>
    </svg>
  );
};

export default WaveBackground;
