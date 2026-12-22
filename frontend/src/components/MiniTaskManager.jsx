import React, { useState } from 'react';
import { ArrowLeft, Check, Lock, Pencil, Plus, Trash2, X } from 'lucide-react';
import { confirmAction, showToast } from '../lib/alerts';

const MAX_MINI = 4;
const INPUT = 'min-w-0 flex-1 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-sm text-white outline-none placeholder:text-white/35 focus:border-white/40';
const ICON = 'flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white disabled:opacity-40';

/**
 * Modification des mini-tâches d'UNE tâche : ajouter, renommer, supprimer. Chaque action est enregistrée aussitôt en base.
 * Une mini-tâche « Fini » est verrouillée. onRequest(méthode, chemin, corps) renvoie true si le serveur a accepté.
 */
const MiniTaskManager = ({ task, errorText, onRequest, onClose }) => {
  const minis = task.miniTasks || [];
  const [value, setValue] = useState('');
  const [editing, setEditing] = useState(null); // { id, title }
  const [busy, setBusy] = useState(false);
  const locked = !minis.length && task.status === 'FINI';
  const full = minis.length >= MAX_MINI;

  const run = async (method, path, body) => {
    if (busy) return false;
    setBusy(true);
    try {
      await onRequest(method, path, body);
      return true;
    } catch (err) {
      showToast(errorText(err), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (e) => {
    e.preventDefault();
    if (value.trim() && (await run('post', '', { task: task.title, title: value.trim() }))) setValue('');
  };
  const rename = async (e) => {
    e.preventDefault();
    if (editing.title.trim() && (await run('put', `/${editing.id}`, { title: editing.title.trim() }))) setEditing(null);
  };
  const remove = async (mini) => {
    const ok = await confirmAction({
      title: 'Supprimer cette mini-tâche ?',
      text: `« ${mini.title} » sera effacée définitivement.`,
      confirmText: 'Oui, supprimer',
      danger: true,
    });
    if (ok) run('delete', `/${mini.id}`);
  };

  return (
    <div className="flex h-[316px] flex-col gap-3 p-4">
      <div className="flex flex-shrink-0 items-center gap-3">
        <button type="button" onClick={onClose} aria-label="Retour à la liste" className={ICON}>
          <ArrowLeft className="h-4 w-4" />
        </button>
        <p className="m-0 min-w-0 flex-1 truncate text-[15px] font-bold text-white">{task.title}</p>
        <span className="text-[11px] text-white/45">{minis.length} / {MAX_MINI}</span>
      </div>

      <ul className="m-0 flex min-h-0 flex-1 list-none flex-col gap-1.5 overflow-y-auto p-0">
        {minis.map((m) => {
          const done = m.status === 'FINI';
          return (
            <li key={m.id} className="flex flex-shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/5 py-1.5 pl-3 pr-1.5 text-[13.5px] text-white/90">
              {editing?.id === m.id && !done ? (
                <form onSubmit={rename} className="flex min-w-0 flex-1 items-center gap-1">
                  <input
                    autoFocus
                    value={editing.title}
                    maxLength={100}
                    aria-label="Nouveau nom de la mini-tâche"
                    onChange={(e) => setEditing({ id: m.id, title: e.target.value })}
                    onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
                    className={INPUT}
                  />
                  <button type="submit" disabled={busy || !editing.title.trim()} aria-label="Enregistrer" className={ICON}>
                    <Check className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => setEditing(null)} aria-label="Annuler" className={ICON}>
                    <X className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <>
                  <span className="min-w-0 flex-1 break-words">{m.title}</span>
                  {done ? (
                    <span className="flex items-center gap-1 pr-2 text-[11px] font-semibold text-emerald-400" title="Une mini-tâche finie ne peut plus être modifiée">
                      <Lock className="h-3 w-3" /> Fini
                    </span>
                  ) : (
                    <>
                      <button type="button" disabled={busy} onClick={() => setEditing({ id: m.id, title: m.title })} aria-label={`Modifier ${m.title}`} className={ICON}>
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" disabled={busy} onClick={() => remove(m)} aria-label={`Supprimer ${m.title}`} className={`${ICON} hover:text-red-300`}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </>
              )}
            </li>
          );
        })}
        {!minis.length && <li className="py-2 text-center text-xs italic text-white/40">Aucune mini-tâche.</li>}
      </ul>

      {locked ? (
        <p className="m-0 text-center text-xs text-white/50">Cette tâche est terminée : elle ne peut plus être modifiée.</p>
      ) : (
        <form onSubmit={add} className="flex flex-shrink-0 items-center gap-2">
          <input
            value={value}
            maxLength={100}
            disabled={full}
            onChange={(e) => setValue(e.target.value)}
            placeholder={full ? `${MAX_MINI} mini-tâches maximum atteintes` : 'Ajouter une mini-tâche…'}
            aria-label="Nouvelle mini-tâche"
            className={`${INPUT} py-2 disabled:opacity-50`}
          />
          <button type="submit" disabled={busy || full || !value.trim()} aria-label="Ajouter" className={`${ICON} h-9 w-9 border border-white/25 bg-white/10`}>
            <Plus className="h-4 w-4" />
          </button>
        </form>
      )}
    </div>
  );
};

export default MiniTaskManager;
