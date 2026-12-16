import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';

// Petit indicateur « Scroll down » fixé en bas au centre de l'écran.
// Le texte flotte doucement, deux flèches défilent en dessous, et tout disparaît dès que l'utilisateur scrolle.
// Une fois masqué, il ne revient plus (même si l'utilisateur remonte tout en haut).
export default function ScrollHint({ hue = 152, text = 'Scroll down', threshold = 24 }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const onScroll = () => {
      if (window.scrollY > threshold) {
        setVisible(false);
        window.removeEventListener('scroll', onScroll);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [threshold]);

  const color = `hsl(${hue} 55% 24%)`;

  return (
    <AnimatePresence>
      {visible && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center">
        <motion.div
          key="scroll-hint"
          aria-hidden="true"
          className="flex flex-col items-center"
          style={{ color }}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10, transition: { duration: 0.25 } }}
          transition={{ duration: 0.5, delay: 0.8 }}
        >
          <motion.span
            className="text-xs font-semibold uppercase tracking-[0.2em]"
            animate={{ y: [0, 5, 0], opacity: [0.65, 1, 0.65] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          >
            {text}
          </motion.span>
          <span className="-mt-0.5 flex flex-col items-center">
            {[0, 1].map((i) => (
              <motion.span
                key={i}
                className={i ? '-mt-3' : ''}
                animate={{ y: [0, 6, 0], opacity: [0.25, 1, 0.25] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut', delay: i * 0.18 }}
              >
                <ChevronDown className="h-5 w-5" strokeWidth={2.4} />
              </motion.span>
            ))}
          </span>
        </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
