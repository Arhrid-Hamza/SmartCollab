import React from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Circle, Clock, ListChecks, UserRound } from 'lucide-react';

const STATUS_META = {
  PAS_ENCORE: { label: 'À faire', badge: 'bg-slate-100 text-slate-600', Icon: Circle, iconCls: 'text-slate-400' },
  EN_COURS: { label: 'En cours', badge: 'bg-amber-100 text-amber-800', Icon: Clock, iconCls: 'text-amber-500' },
  FINI: { label: 'Terminée', badge: 'bg-emerald-100 text-emerald-800', Icon: CheckCircle2, iconCls: 'text-emerald-600' },
};

export default function TeamTaskProgress({ tasks, planned = [] }) {
  const rows = tasks || [];
  const minis = rows.flatMap((task) => task.miniTasks || []);
  const done = minis.filter((mini) => mini.status === 'FINI').length;
  const doing = minis.filter((mini) => mini.status === 'EN_COURS').length;
  const todo = minis.length - done - doing;
  const percent = minis.length ? Math.round((done / minis.length) * 100) : 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
          <ListChecks className="h-4 w-4 text-emerald-700" /> Tâches & avancement de l’équipe
        </h3>
        {minis.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-800">{done} terminée{done > 1 ? 's' : ''}</span>
            {doing > 0 && <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">{doing} en cours</span>}
            {todo > 0 && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">{todo} à faire</span>}
            <span className="ml-1 text-emerald-700">{percent}%</span>
          </div>
        )}
      </div>

      {minis.length > 0 && (
        <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${(done / minis.length) * 100}%` }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="h-full bg-emerald-500"
          />
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${(doing / minis.length) * 100}%` }}
            transition={{ duration: 0.6, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="h-full bg-amber-400"
          />
        </div>
      )}

      {rows.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((task) => {
            const list = task.miniTasks || [];
            const tDone = list.filter((m) => m.status === 'FINI').length;
            const tPct = list.length ? Math.round((tDone / list.length) * 100) : 0;
            const owner = [task.firstName, task.lastName].filter(Boolean).join(' ') || 'Étudiant';
            return (
              <li key={`${task.userId}:${task.title}`} className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{task.title}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <UserRound className="h-3.5 w-3.5" /> {owner}
                    </p>
                  </div>
                  {list.length > 0 && (
                    <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                      {tDone}/{list.length} · {tPct}%
                    </span>
                  )}
                </div>

                {list.length > 0 ? (
                  <>
                    <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-200/70">
                      <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${tPct}%` }} />
                    </div>
                    <ul className="mt-3 space-y-1.5">
                      {list.map((mini) => {
                        const meta = STATUS_META[mini.status] || STATUS_META.PAS_ENCORE;
                        const Icon = meta.Icon;
                        return (
                          <li key={mini.id} className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs text-slate-700 ring-1 ring-slate-100">
                            <Icon className={`h-3.5 w-3.5 shrink-0 ${meta.iconCls}`} />
                            <span className="min-w-0 flex-1 truncate font-medium">{mini.title}</span>
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}>{meta.label}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                ) : (
                  <p className="mt-3 rounded-lg border border-dashed border-slate-200 bg-white/60 px-3 py-2 text-xs text-slate-400">
                    Aucune mini-tâche saisie par cet étudiant.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      ) : planned.length ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {planned.map((title) => (
            <div key={title} className="rounded-xl border border-dashed border-amber-200 bg-amber-50/40 px-3.5 py-3 text-sm font-medium text-slate-700">
              {title}
              <p className="mt-1 text-[11px] font-semibold text-amber-700">En attente de répartition par le leader</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-500">Aucune tâche définie pour ce projet.</p>
      )}
    </section>
  );
}
