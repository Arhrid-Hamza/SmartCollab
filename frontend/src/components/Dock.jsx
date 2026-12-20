import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import './Dock.css';

/**
 * Dock (React Bits) : grossissement fluide au survol, rebond au clic, pastille de notification et petit point sous l'icône ouverte.
 * Version simplifiée pour SmartCollab : en bas de l'écran, sans menu contextuel (clic droit) ni masquage automatique.
 * Chaque item peut avoir :
 *   icon, label, onClick, active (point en dessous), disabled, badge (nombre ou true = simple pastille),
 *   color  : fond de la tuile ET couleur du point / de la notification,
 *   badgeColor : couleur de la notification si différente.
 *   { separator: true } : trait de séparation.
 */
const HOP = 0.4;
const HOP_TIME = 0.38;
const EDGE = 12;

const THEME = {
  '--dock-panel': 'rgba(38, 35, 46, 0.66)',
  '--dock-panel-edge': 'rgba(255, 255, 255, 0.08)',
  '--dock-panel-highlight': 'rgba(255, 255, 255, 0.07)',
  '--dock-panel-shadow': '0 22px 44px -20px rgba(0, 0, 0, 0.8), 0 6px 16px -8px rgba(0, 0, 0, 0.5)',
  '--dock-tile': 'linear-gradient(180deg, #3a3644 0%, #27242f 100%)',
  '--dock-tile-edge': 'rgba(255, 255, 255, 0.07)',
  '--dock-tile-highlight': 'rgba(255, 255, 255, 0.18)',
  '--dock-tile-shadow': '0 4px 10px -4px rgba(0, 0, 0, 0.7)',
  '--dock-ink': '#f4f4f5',
  '--dock-label': '#2a2731',
  '--dock-label-ink': '#f4f4f5',
  '--dock-dot': 'rgba(255, 255, 255, 0.72)',
  '--dock-separator': 'rgba(255, 255, 255, 0.12)',
  '--dock-press': 'brightness(0.78)',
};

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const hasBadge = (badge) => badge !== undefined && badge !== null && badge !== false;
const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

export default function Dock({
  items = [],
  baseItemSize = 50,
  magnification = 70,
  distance = 200,
  panelHeight = 68,
  gap = 10,
  roundness = 0.5,
  spring = { mass: 0.1, stiffness: 150, damping: 12 },
  bounce = true,
  accentColor = '#0a84ff',
  badgeColor = '#ff453a',
  showLabels = true,
  showIndicators = true,
  showBadges = true,
  ariaLabel = 'Raccourcis',
  className = '',
  style,
}) {
  const rootRef = useRef(null);
  const itemRefs = useRef([]);
  const wakeRef = useRef(null);
  const hopRef = useRef(null);
  const [fit, setFit] = useState(1);

  const rawBase = Math.max(16, baseItemSize);
  const rawPeak = Math.max(rawBase, magnification);
  const rawThickness = Math.max(rawBase, panelHeight);
  const rawGap = Math.max(0, gap);
  const length =
    items.reduce((sum, item) => sum + (item?.separator ? 1 : rawBase), 0) +
    rawGap * Math.max(0, items.length - 1) +
    rawThickness -
    rawBase +
    (rawPeak - rawBase);
  const base = rawBase * fit;
  const peak = rawPeak * fit;
  const thickness = rawThickness * fit;

  const settingsRef = useRef(null);
  settingsRef.current = {
    items,
    base,
    peak,
    gap: rawGap * fit,
    distance: Math.max(1, distance) * fit,
    mass: Math.max(0.01, spring?.mass ?? 0.1),
    stiffness: Math.max(1, spring?.stiffness ?? 150),
    damping: Math.max(0, spring?.damping ?? 12),
    bounce,
  };

  useEffect(() => {
    wakeRef.current?.();
  });

  // Rétrécit le dock si l'écran est trop étroit
  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const host = root.offsetParent ?? document.documentElement;
    const measure = () => {
      const room = host.clientWidth - EDGE * 2;
      const next = length > 0 ? Math.min(1, Math.max(0.4, room / length)) : 1;
      setFit(Math.round(next * 1000) / 1000);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [length]);

  // Ressort de grossissement + rebond
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const states = new Map();
    const pointer = { x: 0, inside: false };
    let focused = -1;
    let raf = 0;
    let last = 0;
    let alive = true;
    let lastBase = settingsRef.current.base;

    const entry = (index) => {
      let state = states.get(index);
      if (!state) {
        state = { size: settingsRef.current.base, velocity: 0, lift: 0, rise: 0, launch: 0, gravity: 0, hopping: false, drawn: '' };
        states.set(index, state);
      }
      return state;
    };

    const tick = (now) => {
      raf = 0;
      if (!alive) return;
      const s = settingsRef.current;
      const dt = Math.min(1 / 30, Math.max(0.001, (now - last) / 1000));
      last = now;
      if (s.base !== lastBase) {
        const ratio = s.base / lastBase;
        states.forEach((state) => {
          state.size *= ratio;
          state.velocity *= ratio;
        });
        lastBase = s.base;
      }
      const rect = root.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const spans = s.items.map((item) => (item?.separator ? 1 : s.base));
      let cursor = -(spans.reduce((sum, span) => sum + span, 0) + s.gap * Math.max(0, spans.length - 1)) / 2;
      const rest = spans.map((span) => {
        const middle = cursor + span / 2;
        cursor += span + s.gap;
        return middle;
      });
      let focus = null;
      if (pointer.inside) focus = pointer.x - center;
      else if (rest[focused] !== undefined) focus = rest[focused];
      const steps = Math.max(1, Math.ceil(dt * 240));
      const h = dt / steps;
      const k = s.stiffness / s.mass;
      const c = s.damping / s.mass;
      let moving = false;

      s.items.forEach((item, index) => {
        const node = itemRefs.current[index];
        if (!node || item?.separator) return;
        const state = entry(index);
        const reach = focus === null ? 1 : Math.abs(focus - rest[index]) / s.distance;
        const target = s.base + (s.peak - s.base) * (reach < 1 ? Math.cos((reach * Math.PI) / 2) ** 2 : 0);
        if (reduce) {
          state.size = target;
          state.velocity = 0;
        } else {
          for (let i = 0; i < steps; i++) {
            state.velocity = (state.velocity + h * k * (target - state.size)) / (1 + h * c + h * h * k);
            state.size += state.velocity * h;
            if (!state.hopping) continue;
            state.rise -= state.gravity * h;
            state.lift += state.rise * h;
            if (state.lift > 0) continue;
            state.lift = 0;
            state.rise *= -0.36;
            if (state.rise < state.launch * 0.2) {
              state.rise = 0;
              state.hopping = false;
              node.removeAttribute('data-hop');
            }
          }
        }
        if (Math.abs(state.velocity) < 0.01 && Math.abs(target - state.size) < 0.01) {
          state.size = target;
          state.velocity = 0;
        } else {
          moving = true;
        }
        if (state.hopping) moving = true;
        const size = Math.max(1, state.size);
        const drawn = `${size.toFixed(2)} ${state.lift.toFixed(2)}`;
        if (drawn === state.drawn) return;
        state.drawn = drawn;
        const tile = node.firstElementChild;
        node.style.width = `${size}px`;
        node.style.height = `${size}px`;
        if (tile) tile.style.transform = `translate(0, ${-state.lift}px) scale(${size / s.base})`;
      });

      if (moving) raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (raf || !alive) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };

    wakeRef.current = wake;
    hopRef.current = (index) => {
      const node = itemRefs.current[index];
      if (reduce || !settingsRef.current.bounce || !node) return;
      const state = entry(index);
      if (state.hopping) return;
      const height = state.size * HOP;
      state.gravity = (8 * height) / (HOP_TIME * HOP_TIME);
      state.launch = (state.gravity * HOP_TIME) / 2;
      state.rise = state.launch;
      state.hopping = true;
      node.setAttribute('data-hop', '');
      wake();
    };
    root.__focusIndex = (index) => {
      focused = index;
      wake();
    };

    const onMove = (event) => {
      pointer.x = event.clientX;
      pointer.inside = true;
      wake();
    };
    const onLeave = () => {
      pointer.inside = false;
      wake();
    };
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerdown', onMove);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('pointercancel', onLeave);
    wake();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerdown', onMove);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('pointercancel', onLeave);
      wakeRef.current = null;
      hopRef.current = null;
    };
  }, []);

  const onKeyDown = (event, index) => {
    const order = items.flatMap((item, i) => (item?.separator || item?.disabled ? [] : [i]));
    const at = order.indexOf(index);
    let next;
    if (event.key === 'ArrowLeft') next = order[(at - 1 + order.length) % order.length];
    else if (event.key === 'ArrowRight') next = order[(at + 1) % order.length];
    else if (event.key === 'Home') next = order[0];
    else if (event.key === 'End') next = order[order.length - 1];
    if (next === undefined) return;
    event.preventDefault();
    itemRefs.current[next]?.focus();
  };

  const tokens = { ...THEME, '--dock-accent': accentColor, '--dock-badge': badgeColor };

  return (
    <div
      ref={rootRef}
      className={`dock${className ? ` ${className}` : ''}`}
      role="toolbar"
      aria-label={ariaLabel}
      style={{
        ...tokens,
        '--dock-base': `${base}px`,
        '--dock-thickness': `${thickness}px`,
        '--dock-gap': `${rawGap * fit}px`,
        '--dock-pad': `${(thickness - base) / 2}px`,
        '--dock-round': clamp(roundness, 0, 1),
        ...style,
      }}
    >
      {items.map((item, index) =>
        item?.separator ? (
          <span key={index} className="dock-separator" aria-hidden="true" />
        ) : (
          <button
            key={item.id ?? index}
            ref={(node) => {
              itemRefs.current[index] = node;
            }}
            type="button"
            className="dock-item"
            aria-label={item.label}
            aria-pressed={item.active ? true : undefined}
            disabled={item.disabled}
            style={{
              ...(item.color ? { '--dock-tile': item.color } : null),
              '--dock-dot': item.color ?? undefined,
              '--dock-badge': item.badgeColor ?? item.color ?? badgeColor,
            }}
            onClick={() => {
              hopRef.current?.(index);
              item.onClick?.();
            }}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) rootRef.current?.__focusIndex?.(index);
            }}
            onBlur={() => rootRef.current?.__focusIndex?.(-1)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            <span className="dock-tile">
              <span className="dock-face">{item.icon}</span>
              {showBadges && hasBadge(item.badge) ? <span className="dock-badge">{item.badge === true ? null : item.badge}</span> : null}
            </span>
            {showIndicators && item.active ? <span className="dock-dot" aria-hidden="true" /> : null}
            {showLabels && item.label ? (
              <span className="dock-label" aria-hidden="true">
                {item.label}
              </span>
            ) : null}
          </button>
        ),
      )}
    </div>
  );
}
