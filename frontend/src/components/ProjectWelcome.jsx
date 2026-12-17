import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Mail } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import ParticleRays from './ParticleRays';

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

const salutation = (user) => {
  const civility = user?.sexe === 'FEMME' ? 'Madame' : user?.sexe === 'HOMME' ? 'Monsieur' : '';
  const name = `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim();
  return [civility, name].filter(Boolean).join(' ');
};

/**
 * Espace du projet choisi (l'étudiant est déjà dans un groupe) :
 *  - leader  : nom du projet dans un cadre en verre + carte en verre « Bienvenue … » écrite en machine à écrire, puis bouton « Next »
 *  - membre  : pas de carte animée ; seulement un grand message gravé dans le fond de la page (page fermée tant que le leader n'a pas rempli les infos)
 */
export const ProjectWelcome = ({ hue = 152, project, onNext }) => {
  const { user } = useAuth();
  const [role, setRole] = useState('loading'); // loading | leader | member
  const [step, setStep] = useState('welcome'); // welcome | info (étape suivante du leader : page encore vide)
  const rays = hslToHex(hue, 68, 42); // même teinte que la navbar (un peu plus claire pour rester visible sur fond sombre)

  useEffect(() => {
    let alive = true;
    setRole('loading');
    api
      .get(`/students/projects/${project.id}/teams`)
      .then((res) => {
        if (!alive) return;
        const mine = (res.data || []).find((t) => (t.memberIds || []).includes(user?.id));
        setRole(mine && mine.leaderId === user?.id ? 'leader' : 'member');
      })
      .catch(() => alive && setRole('member'));
    return () => {
      alive = false;
    };
  }, [project.id, user?.id]);

  const message = useMemo(
    () =>
      `Bienvenue ${salutation(user)} 👋\n` +
      `merci d'avoir choisi le projet « ${project.title} » 🎯\n` +
      `Vous êtes le leader de votre groupe 🧑 : vous en êtes le responsable et c'est vous qui communiquez avec votre professeur. ` +
      `Votre groupe sera suivi par votre professeur tout au long du projet, et c'est à vous de montrer toutes vos compétences 💪\n` +
      `Nous vous souhaitons un très beau parcours avec ce projet 😊!`,
    [user, project.title]
  );
  const chars = useMemo(() => Array.from(message), [message]);
  const typed = useTypewriter(chars, role === 'leader');
  const finished = role === 'leader' && typed >= chars.length;

  // Chargement : rien (évite d'afficher la carte animée une fraction de seconde à un membre)
  if (role === 'loading') return <div className="w-full" style={{ minHeight: '60vh' }} aria-busy="true" />;

  // Membre (pas leader) : pas de carte animée, seulement un grand message « gravé » dans le fond de la page
  if (role === 'member') {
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
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto w-full max-w-5xl overflow-hidden rounded-3xl border shadow-2xl"
      style={{
        height: 'clamp(400px, 66vh, 550px)',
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

      {step === 'welcome' && (
        <div className="relative z-10 flex h-full flex-col items-center justify-center gap-4 overflow-y-auto px-5 pb-5 pt-20 sm:px-8">
          {/* Carte de bienvenue : petite enveloppe en haut à gauche, petit texte écrit comme à la machine */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.95 }}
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
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  setStep('info');
                  onNext?.();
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

      {step === 'info' && (
        <div className="relative z-10 flex h-full flex-col items-center justify-end p-5 sm:p-8">
          {/* Le formulaire d'informations du groupe sera ajouté ici */}
          <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setStep('welcome')}
            className="inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold text-white"
            style={GLASS}
          >
            <ArrowLeft className="h-4 w-4" />
            Retour
          </motion.button>
        </div>
      )}
    </motion.div>
  );
};

export default ProjectWelcome;
