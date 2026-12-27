import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Trash2, Loader2 } from 'lucide-react';

export const ConfirmDialog = ({ title, text, onConfirm, onCancel }) => {
  const [busy, setBusy] = useState(false);
  const cancel = () => { if (!busy) onCancel(); };
  const confirm = async () => {
    setBusy(true);
    // le loader reste visible au moins un instant, puis le dialog se ferme à la réponse du serveur
    await Promise.all([onConfirm(), new Promise((r) => setTimeout(r, 700))]);
    onCancel();
  };

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && cancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return createPortal(
    <div className="fixed inset-0 z-[60] grid place-items-center bg-[#0c2a1e]/60 p-4 backdrop-blur-sm" onClick={cancel}>
      <motion.div role="alertdialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.85, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        className="w-full max-w-sm rounded-3xl bg-white p-7 text-center text-[#0c2a1e] shadow-2xl">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-red-50 text-red-600"><Trash2 className="h-6 w-6" /></span>
        <h2 className="mt-4 text-xl font-extrabold">{title}</h2>
        <p className="mt-2 text-sm text-slate-600">{text}</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" autoFocus disabled={busy} onClick={cancel} className="disabled:opacity-40 rounded-full bg-[#eaf4ef] py-3 text-sm font-bold hover:bg-[#dcece3]">Annuler</button>
          <button type="button" disabled={busy} onClick={confirm} className="inline-flex items-center justify-center gap-2 rounded-full bg-red-600 py-3 text-sm font-bold text-white hover:bg-red-700">{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Suppression…</> : 'Supprimer'}</button>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
};
