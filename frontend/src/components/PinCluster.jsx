'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon, Location01Icon, Tick02Icon } from '@hugeicons/core-free-icons';
import './PinCluster.css';

/**
 * Pin Cluster (React Bits) sans la carte. Le composant est un point d'ancrage (0 x 0) : à placer dans un conteneur
 * positionné (ex. fixed bottom/right). Ajouts par rapport à l'original :
 *  - arc / arcStart : les pins s'ouvrent en éventail (arc en degrés, depuis arcStart ; 0° = droite, 90° = bas, 180° = gauche, 270° = haut).
 *                     arc = 360 (défaut) : cercle complet comme l'original.
 *  - le nom du pin s'écrit au survol / focus dans une petite carte au-dessus du cercle
 *  - selectable=false : les pins sont des actions (pas de coche de sélection)
 *  - un clic en dehors referme le groupe
 */
const symbol = p => p.icon ?? <HugeiconsIcon icon={Location01Icon} size={18} />;
const paint = p => p.color ?? '#96c5ff';
// notification dans la couleur du pin (rien si 0)
const notice = p =>
  p.badge > 0 ? (
    <span className="pin-badge" style={{ background: paint(p) }}>
      {p.badge > 99 ? '99+' : p.badge}
    </span>
  ) : null;

export default function PinCluster({
  pins = [],
  value,
  defaultValue,
  onChange,
  open,
  defaultOpen = false,
  onOpenChange,
  radius = 74,
  pinSize = 38,
  rotation = 0,
  arc = 360,
  arcStart = 180,
  stagger = 0.024,
  bounce = 0.2,
  surfaceColor = '#19191b',
  inkColor = '#fafafa',
  showLines = true,
  showDetails = true,
  selectable = true,
  disabled = false,
  ariaLabel = 'Raccourcis',
  className = ''
}) {
  const uid = useId();
  const root = useRef(null);
  const trigger = useRef(null);
  const [expanded, setExpanded] = useState(defaultOpen);
  const [local, setLocal] = useState(defaultValue);
  const [peek, setPeek] = useState(null);
  const reduced = useReducedMotion();
  const active = open ?? expanded;
  const selected = selectable ? (value ?? local) : undefined;
  const chosen = pins.find(p => p.id === selected);
  const stack = chosen ? [chosen, ...pins.filter(pin => pin.id !== selected)] : pins;
  const spring = reduced ? { duration: 0 } : { type: 'spring', duration: 0.42, bounce };

  const shift = next => {
    if (disabled || next === active) return;
    setPeek(null);
    if (open === undefined) setExpanded(next);
    onOpenChange?.(next);
    if (!next) trigger.current?.focus({ preventScroll: true });
  };

  // clic en dehors du groupe : on referme
  useEffect(() => {
    if (!active) return undefined;
    const away = e => {
      if (root.current && !root.current.contains(e.target)) shift(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  });

  const keyDown = e => {
    if (disabled || !active) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      shift(false);
      return;
    }
    const buttons = Array.from(e.currentTarget.querySelectorAll('button[data-place]'));
    const current = buttons.indexOf(e.target);
    const next = {
      ArrowRight: current + 1,
      ArrowDown: current + 1,
      ArrowLeft: current <= 0 ? buttons.length - 1 : current - 1,
      ArrowUp: current <= 0 ? buttons.length - 1 : current - 1,
      Home: 0,
      End: buttons.length - 1
    };
    if (!Object.prototype.hasOwnProperty.call(next, e.key)) return;
    e.preventDefault();
    buttons[next[e.key] % buttons.length]?.focus();
  };

  const count = pins.length;
  const preview = pins.find(p => p.id === peek);
  const angleOf = i =>
    arc >= 360
      ? ((rotation - 90) / 180) * Math.PI + (i * Math.PI * 2) / count
      : ((arcStart + (count > 1 ? (i * arc) / (count - 1) : arc / 2)) / 180) * Math.PI;

  return (
    <div
      ref={root}
      className={`pin-cluster ${className}`}
      role="group"
      aria-label={ariaLabel}
      onKeyDown={keyDown}
      style={{ color: inkColor, opacity: disabled ? 0.55 : 1 }}
    >
      {count > 0 && (
        <div className="pin-orbit">
          <motion.button
            type="button"
            className="pin-trigger"
            disabled={disabled}
            aria-label={active ? 'Fermer les raccourcis' : `Afficher ${count} raccourcis`}
            aria-expanded={active}
            aria-controls={uid}
            ref={trigger}
            onClick={() => shift(!active)}
            initial={false}
            animate={{ width: active ? 32 : 68 + Math.min(3, count) * 17, height: active ? 32 : 46 }}
            whileTap={disabled || reduced ? undefined : { scale: 0.93 }}
            transition={spring}
            style={{ background: surfaceColor }}
          >
            <AnimatePresence initial={false}>
              {active ? (
                <motion.span
                  className="pin-content"
                  key="close"
                  initial={{ opacity: 0, rotate: reduced ? 0 : -45 }}
                  animate={{ opacity: 1, rotate: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduced ? 0 : 0.14 }}
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={17} strokeWidth={2} />
                </motion.span>
              ) : (
                <motion.span
                  className="pin-content"
                  key="count"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduced ? 0 : 0.14 }}
                >
                  <span className="pin-stack">
                    {stack.slice(0, 3).map(p => (
                      <span
                        className="pin-disc"
                        key={p.id}
                        style={{ background: paint(p), boxShadow: `0 0 0 2px ${surfaceColor}` }}
                      >
                        {symbol(p)}
                        {notice(p)}
                      </span>
                    ))}
                  </span>
                  <span className="pin-count">{count}</span>
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
          <div id={uid}>
            {pins.map((pin, i) => {
              const angle = angleOf(i);
              const x = Math.cos(angle) * radius;
              const y = Math.sin(angle) * radius;
              const hot = peek === pin.id;
              const isChosen = selected === pin.id;
              const transition = { ...spring, delay: active && !reduced ? stagger * i : 0 };
              return (
                <div key={pin.id}>
                  {showLines && (
                    <motion.span
                      className="pin-arm"
                      aria-hidden="true"
                      style={{ width: radius, rotate: `${angle}rad`, background: surfaceColor }}
                      initial={false}
                      animate={{ scaleX: active ? 1 : 0, opacity: active ? (hot ? 1 : 0.58) : 0 }}
                      transition={transition}
                    />
                  )}
                  <motion.button
                    type="button"
                    data-place={pin.id}
                    className="pin-point"
                    aria-label={pin.title}
                    aria-pressed={selectable ? isChosen : undefined}
                    aria-hidden={!active}
                    disabled={disabled || !active}
                    initial={false}
                    animate={{
                      x: active ? x : 0,
                      y: active ? y : 0,
                      opacity: active ? 1 : 0,
                      scale: !active ? 0.5 : hot ? 1.13 : 1
                    }}
                    transition={{ ...transition, scale: spring }}
                    whileTap={reduced || disabled ? undefined : { scale: 0.94 }}
                    style={{
                      background: paint(pin),
                      width: pinSize,
                      height: pinSize,
                      pointerEvents: active ? 'auto' : 'none',
                      zIndex: hot ? 3 : 2
                    }}
                    onPointerEnter={e => {
                      if (!disabled && e.pointerType !== 'touch') setPeek(pin.id);
                    }}
                    onPointerLeave={() => setPeek(null)}
                    onFocus={() => setPeek(pin.id)}
                    onBlur={() => setPeek(null)}
                    onClick={() => {
                      if (selectable && value === undefined) setLocal(pin.id);
                      onChange?.(pin.id);
                      setPeek(pin.id);
                    }}
                  >
                    {symbol(pin)}
                    {notice(pin)}
                    {isChosen && (
                      <span className="pin-check" style={{ background: surfaceColor, color: inkColor }}>
                        <HugeiconsIcon icon={Tick02Icon} size={12} strokeWidth={2.5} />
                      </span>
                    )}
                  </motion.button>
                </div>
              );
            })}
          </div>
          <AnimatePresence>
            {showDetails && active && preview && (
              <motion.div
                key="detail"
                className="pin-details"
                role="status"
                style={{ background: surfaceColor, color: inkColor, top: -(radius + pinSize / 2 + 12) }}
                initial={{ opacity: 0, y: reduced ? 0 : 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: reduced ? 0 : 8 }}
                transition={{ duration: reduced ? 0 : 0.16 }}
              >
                <span className="pin-chip" style={{ background: paint(preview) }}>
                  {symbol(preview)}
                </span>
                <motion.span
                  key={preview.id}
                  className="pin-name"
                  initial={{ opacity: reduced ? 1 : 0.45, x: reduced ? 0 : 4 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: reduced ? 0 : 0.14 }}
                >
                  {preview.title}
                </motion.span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
