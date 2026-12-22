import React, { useEffect, useRef, useState } from 'react';
import { MoreVertical, Pencil, Trash2 } from 'lucide-react';

const ITEM = 'flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs font-semibold hover:bg-white/10';

/** Les 3 points à côté d'un de mes messages : Modifier / Supprimer (la suppression se confirme d'un second clic). */
const MessageMenu = ({ onEdit, onDelete }) => {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const root = useRef(null);

  useEffect(() => {
    if (!open) {
      setConfirm(false);
      return undefined;
    }
    const away = (e) => !root.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  // Échap ferme ce menu, pas tout le panneau
  const onKeyDown = (e) => {
    if (e.key !== 'Escape' || !open) return;
    e.stopPropagation();
    setOpen(false);
  };

  return (
    <div ref={root} className="relative flex-shrink-0" onKeyDown={onKeyDown}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Options du message"
        aria-expanded={open}
        className="rounded-full p-1 text-white/45 transition hover:bg-white/10 hover:text-white"
      >
        <MoreVertical className="h-4 w-4" />
      </button>
      {open && (
        <div className="absolute right-full top-0 z-10 mr-1 w-44 rounded-xl border border-white/15 bg-[#232326] p-1 shadow-xl">
          <button type="button" className={`${ITEM} text-white`} onClick={() => { setOpen(false); onEdit(); }}>
            <Pencil className="h-3.5 w-3.5" /> Modifier
          </button>
          <button
            type="button"
            className={`${ITEM} text-red-300`}
            onClick={() => {
              if (!confirm) return setConfirm(true);
              setOpen(false);
              return onDelete();
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> {confirm ? 'Confirmer la suppression' : 'Supprimer'}
          </button>
        </div>
      )}
    </div>
  );
};

export default MessageMenu;
