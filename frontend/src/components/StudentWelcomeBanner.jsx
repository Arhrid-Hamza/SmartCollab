import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import MicroSlats from './MicroSlats';
import appLogo from '../assets/emsicollab-logo.png';

// Fin de la phrase "Bienvenue sur SmartCollab, où …" : change à chaque cycle
const PHRASES = [
  'les idées se connectent.',
  'les futurs commencent.',
  'les étudiants s’unissent.',
  'le savoir grandit.',
  'les projets prennent vie.',
  'les équipes se construisent.',
  'l’apprentissage rencontre l’innovation.',
  'la collaboration crée des opportunités.',
  'chaque idée compte.',
  'les ambitions deviennent des réussites.',
];

const CYCLE_MS = 3600;
const BASE_FONT = 30; // taille de départ (px) ; réduite automatiquement si la phrase la plus longue ne tient pas sur une ligne
const MIN_FONT = 13;
const LONGEST = PHRASES.reduce((a, b) => (b.length > a.length ? b : a), '');

// Bannière du haut de la page étudiant (même fond animé que le tableau de bord admin) :
// le fond s'anime d'abord, puis logo + phrase + date apparaissent ensemble.
export const StudentWelcomeBanner = () => {
  const [i, setI] = useState(0);
  const [fontSize, setFontSize] = useState(BASE_FONT);
  const boxRef = useRef(null);
  const measureRef = useRef(null);

  useEffect(() => {
    const id = setInterval(() => setI((n) => (n + 1) % PHRASES.length), CYCLE_MS);
    return () => clearInterval(id);
  }, []);

  // Une seule ligne, toujours : on adapte la taille du texte à la largeur disponible
  // (calculée sur la phrase la plus longue, pour que la taille ne saute pas d'une phrase à l'autre)
  useLayoutEffect(() => {
    const fit = () => {
      const box = boxRef.current;
      const probe = measureRef.current;
      if (!box || !probe) return;
      const avail = box.clientWidth - 32;
      const natural = probe.getBoundingClientRect().width; // mesuré à BASE_FONT
      if (!natural || avail <= 0) return;
      setFontSize(Math.max(MIN_FONT, Math.min(BASE_FONT, (BASE_FONT * avail) / natural)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (boxRef.current) ro.observe(boxRef.current);
    if (document.fonts?.ready) document.fonts.ready.then(fit);
    return () => ro.disconnect();
  }, []);

  const todayRaw = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const today = todayRaw.charAt(0).toUpperCase() + todayRaw.slice(1);

  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="relative overflow-hidden rounded-2xl bg-[#0c2a1e] text-white shadow-lg shadow-emerald-900/20 mb-6 min-h-[190px]"
    >
      {/* 1) Fond animé (MicroSlats), identique à celui de l'admin : il joue son animation d'entrée en premier */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <MicroSlats
          preset="swell"
          color="#168a55"
          glintColor="#ffffff"
          backgroundColor="#0c2a1e"
          slatWidth={10}
          slatHeight={25}
          gap={3}
          roundness={0.75}
          interactive
          cursorStrength={1}
          cursorSize={40}
          swirl={0}
          trail={1.4}
          lean={0}
          intro
          introDuration={1.5}
          scale={1.5}
          speed={0.6}
          direction={250}
          chop={0.55}
          stretch={0}
          glint={0.7}
          contrast={1.25}
          perspective={0.55}
          fog={0.55}
        />
      </div>
      {/* Voile léger pour garder le texte lisible */}
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-r from-black/45 via-black/25 to-black/45" />

      {/* 2) Ensuite : logo, texte et date apparaissent ensemble, avec une seule animation */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 1.3, ease: [0.22, 1, 0.36, 1] }}
        className="relative min-h-[190px]"
      >
        {/* Logo (blanc) en haut à gauche */}
        <img
          src={appLogo}
          alt="SmartCollab"
          draggable="false"
          className="absolute top-4 left-5 h-14 w-auto select-none pointer-events-none"
          style={{ filter: 'brightness(0) invert(1)' }}
        />

        {/* Date du jour en haut à droite */}
        <div className="absolute top-4 right-5 hidden sm:block bg-white/10 backdrop-blur-md rounded-xl px-4 py-2.5 border border-white/20 text-xs">
          <span className="text-white/70 block">Aujourd’hui</span>
          <span className="text-sm font-semibold block whitespace-nowrap">{today}</span>
        </div>

        {/* Texte au centre : une seule ligne */}
        <div ref={boxRef} className="absolute inset-0 flex items-center justify-center px-4">
          <h1
            className="whitespace-nowrap font-semibold tracking-tight text-white/90 leading-tight transition-[font-size] duration-300"
            style={{ fontSize }}
          >
            Bienvenue sur <span className="font-extrabold text-white">SmartCollab</span>,{' '}
            <span className="font-extrabold text-white">où </span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={PHRASES[i]}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="inline-block font-extrabold bg-gradient-to-r from-[#8ff0c4] via-[#d6ffe9] to-[#8ff0c4] bg-clip-text text-transparent"
              >
                {PHRASES[i]}
              </motion.span>
            </AnimatePresence>
          </h1>
        </div>
      </motion.div>

      {/* Mesure invisible de la phrase la plus longue (à la taille de départ) */}
      <span
        ref={measureRef}
        aria-hidden="true"
        className="absolute invisible whitespace-nowrap font-extrabold tracking-tight pointer-events-none"
        style={{ fontSize: BASE_FONT, left: 0, top: 0 }}
      >
        Bienvenue sur SmartCollab, où {LONGEST}
      </span>
    </motion.section>
  );
};

export default StudentWelcomeBanner;
