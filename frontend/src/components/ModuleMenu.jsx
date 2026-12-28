import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, X } from 'lucide-react';
import appLogo from '../assets/emsicollab-logo.png';

// Bouton "menu" (3 traits) à gauche de "Retour" : au clic, une fenêtre sort de la droite
// avec les trois boutons (Cours / Projet / TPs) et le logo SmartCollab tout en bas.
export const ModuleMenu = ({ items, active, onSelect }) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const total = items.reduce((sum, item) => sum + (item.badge || 0), 0);

  // fermeture : clic en dehors ou touche Échap
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
        title="Menu"
        className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={open ? 'x' : 'menu'}
            initial={{ rotate: open ? -90 : 90, opacity: 0, scale: 0.6 }}
            animate={{ rotate: 0, opacity: 1, scale: 1 }}
            exit={{ rotate: open ? 90 : -90, opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.18 }}
            className="inline-flex"
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </motion.span>
        </AnimatePresence>
        {!open && total > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold">{total}</span>}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, x: 90, scale: 0.94, clipPath: 'inset(0 0 0 100% round 26px)' }}
            animate={{ opacity: 1, x: 0, scale: 1, clipPath: 'inset(0 0 0 0% round 26px)' }}
            exit={{ opacity: 0, x: 70, scale: 0.96, clipPath: 'inset(0 0 0 100% round 26px)' }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: 'top right' }}
            className="fixed right-4 sm:right-6 top-[4.75rem] z-40 w-[min(300px,calc(100vw-2rem))] rounded-[26px] border border-white/70 bg-white/85 backdrop-blur-xl backdrop-saturate-150 shadow-[0_24px_60px_-18px_rgba(12,42,30,0.45),inset_0_1px_0_rgba(255,255,255,0.95)] p-3 text-[#0c2a1e]"
          >
            <ul className="flex flex-col gap-2">
              {items.map((item, idx) => {
                const Icon = item.icon;
                const on = item.key === active;
                return (
                  <motion.li
                    key={item.key}
                    initial={{ opacity: 0, x: 36 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.12 + idx * 0.07, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelect?.(item.key);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 h-12 px-4 rounded-2xl text-[15px] font-semibold transition-all ${
                        on
                          ? 'bg-[#15885a] text-white shadow-md shadow-emerald-900/25'
                          : 'bg-white/70 text-[#0c2a1e] hover:bg-[#15885a]/10 hover:translate-x-0.5'
                      }`}
                    >
                      {Icon && <Icon className="w-[18px] h-[18px]" aria-hidden="true" />}
                      {item.label}
                      {item.badge > 0 && <span className="ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{item.badge}</span>}
                    </button>
                  </motion.li>
                );
              })}
            </ul>

            {/* Logo SmartCollab tout en bas */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 + items.length * 0.07 + 0.05, duration: 0.45 }}
              className="mt-4 pt-4 border-t border-[#15885a]/15 flex justify-center"
            >
              <img src={appLogo} alt="SmartCollab" draggable="false" className="h-14 w-auto select-none" />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ModuleMenu;
