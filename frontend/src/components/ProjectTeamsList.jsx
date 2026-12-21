import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, Crown, GraduationCap, Mail, MapPin, Users } from 'lucide-react';
import api from '../api/client';

const label = (value) => (value ? String(value).replaceAll('_', ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : '—');
const fullName = (user) => `${user?.firstName || ''} ${user?.lastName || ''}`.trim();

const Info = ({ title, value, icon: Icon }) => (
  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
    <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
      {Icon && <Icon className="h-3 w-3" />}
      {title}
    </p>
    <p className="mt-0.5 truncate text-xs font-semibold text-slate-800" title={value || ''}>{value || '—'}</p>
  </div>
);

// Groupes d'étudiants qui ont choisi ce projet (service étudiant) : nom, projet, campus, année, groupe de classe, leader et membres
export const ProjectTeamsList = ({ project }) => {
  const [teams, setTeams] = useState(null); // null = chargement
  const [people, setPeople] = useState({});
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setTeams(null);
    setFailed(false);
    api.get(`/students/projects/${project.id}/teams`)
      .then(async ({ data }) => {
        if (!alive) return;
        setTeams(data);
        const ids = [...new Set(data.flatMap((team) => [team.leaderId, ...(team.memberIds || [])]))];
        const entries = await Promise.all(ids.map(async (id) => {
          try { return [id, (await api.get(`/users/${id}`)).data]; } catch { return [id, null]; }
        }));
        if (alive) setPeople(Object.fromEntries(entries));
      })
      .catch(() => alive && (setTeams([]), setFailed(true)));
    return () => { alive = false; };
  }, [project.id, project.status]);

  const count = teams?.length ?? 0;
  const nameOf = (id) => fullName(people[id]) || 'Étudiant';

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
        aria-expanded={open}
      >
        <span className="inline-flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-emerald-700" />
          Groupes inscrits
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800">{teams === null ? '…' : count}</span>
        </span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div className="space-y-3 border-t border-slate-100 p-3">
              {failed && <p className="text-xs text-red-600">Impossible de charger les groupes pour le moment.</p>}
              {!failed && teams !== null && count === 0 && (
                <p className="text-xs text-slate-500">Aucun groupe n’a encore choisi ce projet.</p>
              )}
              {(teams || []).map((team) => (
                <article key={team.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900">{team.name}</h4>
                    <div className="flex items-center gap-2">
                      {(() => {
                        const minis = (team.taskProgress || []).flatMap((t) => t.miniTasks || []);
                        const done = minis.filter((m) => m.status === 'FINI').length;
                        const pct = minis.length ? Math.round((done / minis.length) * 100) : null;
                        return pct !== null ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            {done}/{minis.length} mini-tâches ({pct}%)
                          </span>
                        ) : null;
                      })()}
                      <span className="text-[11px] text-slate-500">
                        Créé le {new Date(team.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    <Info title="Projet choisi" value={team.projectTitle || project.title} />
                    <Info
                      title="Leader (nom et prénom)"
                      value={[team.leaderLastName, team.leaderFirstName].filter(Boolean).join(' ') || fullName(people[team.leaderId])}
                      icon={Crown}
                    />
                    <Info title="Campus" value={label(team.campus)} icon={MapPin} />
                    <Info title="Année" value={team.niveau} icon={GraduationCap} />
                    <Info title="Groupe de classe" value={team.groupe} icon={Users} />
                  </div>
                  <ul className="mt-3 space-y-1.5">
                    {(team.memberIds || []).map((id) => {
                      const user = people[id];
                      const leader = id === team.leaderId;
                      return (
                        <li key={id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-white px-3 py-1.5 text-xs">
                          {leader && <Crown className="h-3.5 w-3.5 text-amber-500" aria-label="Leader" />}
                          <span className="font-semibold text-slate-800">{nameOf(id)}</span>
                          {leader && <span className="rounded-full bg-amber-50 px-1.5 text-[10px] font-semibold text-amber-700">leader</span>}
                          {user?.email && (
                            <span className="inline-flex items-center gap-1 text-slate-500"><Mail className="h-3 w-3" />{user.email}</span>
                          )}
                          {user?.studentIdentifier && <span className="text-slate-400">{user.studentIdentifier}</span>}
                        </li>
                      );
                    })}
                  </ul>
                </article>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ProjectTeamsList;
