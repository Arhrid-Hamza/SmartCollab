import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Check, Crown, Loader2, Trash2, UserPlus, Users, X } from 'lucide-react';
import api from '../api/client';
import FoldSend from './FoldSend';
import { useAuth } from '../context/AuthContext';
import { safeErrorMessage } from '../lib/safeErrorMessage';

const EASE = [0.22, 1, 0.36, 1];

const fullName = (p) => (p ? `${p.firstName || ''} ${p.lastName || ''}`.trim() : '');
const initials = (p) => `${(p?.firstName || '?')[0] || ''}${(p?.lastName || '')[0] || ''}`.toUpperCase();
const apiMessage = (err, fallback) => {
  // les messages 409 du service étudiant sont déjà rédigés pour l'utilisateur (nom déjà pris, étudiant déjà dans un groupe…)
  const detail = err?.response?.data?.message;
  if (err?.response?.status === 409 && typeof detail === 'string' && detail.length < 220) return detail;
  return err?.userMessage || safeErrorMessage(err, fallback);
};

// Carte « informations du projet » : liste des groupes du projet + formation de MON groupe.
//  1) La carte n'apparaît que quand on scrolle jusqu'à elle (animation au scroll)
//  2) « Sélectionner un groupe » : la carte disparaît (animation) et est REMPLACÉE, au même endroit, par la carte de sélection des camarades
//  3) « Terminer » : la carte de sélection disparaît et la carte d'informations revient avec le leader + le nom du groupe
//  4) « Terminer » (dans la carte d'informations) enregistre le groupe.
//  Tout est propre au projet : un autre projet / un autre professeur a sa propre liste.
export const ProjectGroupsCard = ({ project, hue = 152, onCreated }) => {
  const { user } = useAuth();
  const meId = user?.id;
  const min = Math.max(1, project.minTeamSize || 1);
  const max = Math.max(min, project.maxTeamSize || min);

  const [state, setState] = useState('loading'); // loading | ready | error
  const [teams, setTeams] = useState([]);
  const [classmates, setClassmates] = useState([]);
  const [names, setNames] = useState(new Map());
  const [picking, setPicking] = useState(false); // carte de sélection ouverte
  const [selected, setSelected] = useState([]); // ids des camarades cochés
  const [confirmed, setConfirmed] = useState(false); // sélection terminée → formulaire leader + nom
  const [leaderId, setLeaderId] = useState('');
  const [groupName, setGroupName] = useState('');
  const [pickError, setPickError] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  // Apparition au scroll : la carte se révèle quand son bord haut entre dans l'écran (détection du scroll, sans IntersectionObserver)
  const rootRef = useRef(null);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (revealed) return undefined;
    const node = rootRef.current;
    if (!node) return undefined;
    const check = () => {
      if (node.getBoundingClientRect().top < window.innerHeight - 90) setRevealed(true);
    };
    check();
    window.addEventListener('scroll', check, true);
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('scroll', check, true);
      window.removeEventListener('resize', check);
    };
  }, [revealed]);

  const load = useCallback(async () => {
    try {
      const [teamsRes, mates, students] = await Promise.all([
        api.get(`/students/projects/${project.id}/teams`),
        api.get('/users/me/classmates'),
        api.get('/users/students').catch(() => ({ data: [] })),
      ]);
      const map = new Map();
      (students.data || []).forEach((s) => map.set(s.id, s));
      (mates.data || []).forEach((s) => map.set(s.id, s));
      if (user) map.set(user.id, user);
      setNames(map);
      setTeams(teamsRes.data || []);
      setClassmates(mates.data || []);
      setState('ready');
    } catch {
      setState('error');
    }
  }, [project.id, user]);

  useEffect(() => {
    setState('loading');
    load();
  }, [load]);

  // le leader par défaut, c'est moi
  useEffect(() => {
    if (meId) setLeaderId((cur) => cur || meId);
  }, [meId]);

  const nameOf = (id) => fullName(names.get(id)) || 'Étudiant';

  const takenIds = useMemo(() => new Set(teams.flatMap((t) => t.memberIds)), [teams]);
  const myTeam = useMemo(() => teams.find((t) => t.memberIds.includes(meId)), [teams, meId]);
  // Camarades (même campus + même groupe) qui n'ont encore aucun groupe DANS CE PROJET
  const available = useMemo(() => classmates.filter((c) => !takenIds.has(c.id)), [classmates, takenIds]);
  const memberChoices = useMemo(() => [meId, ...selected], [meId, selected]);
  const teamSize = selected.length + 1;
  const accent = `hsl(${hue} 68% 30%)`;
  const soft = `hsl(${hue} 45% 94%)`;
  const border = `hsl(${hue} 35% 84%)`;
  const ink = `hsl(${hue} 70% 16%)`;

  const toggle = (id) => {
    setPickError('');
    setSelected((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      if (cur.length + 1 >= max) return cur; // le groupe est complet (moi inclus)
      return [...cur, id];
    });
  };

  const removeMember = (id) => {
    setFormError('');
    setSelected((cur) => cur.filter((x) => x !== id));
    setLeaderId((cur) => (cur === id ? meId : cur));
  };

  const openPicker = () => {
    setSuccess('');
    setFormError('');
    setPickError('');
    setPicking(true);
  };

  const finishPicking = () => {
    if (teamSize < min) {
      setPickError(`Il faut au moins ${min} étudiants dans le groupe (vous inclus). Sélectionnez ${min - teamSize} camarade${min - teamSize > 1 ? 's' : ''} de plus.`);
      return;
    }
    setPickError('');
    setPicking(false);
    setConfirmed(true);
    setLeaderId((cur) => (cur === meId || selected.includes(cur) ? cur : meId));
  };

  // Appelé par FoldSend : doit lever une erreur si l'envoi échoue (l'animation affiche alors « Réessayer »).
  const sentName = useRef('');
  const fail = (msg) => {
    setFormError(msg);
    throw new Error(msg);
  };
  const submit = async () => {
    const name = groupName.trim().replace(/\s+/g, ' ');
    if (name.length < 2) fail('Saisissez le nom du groupe (2 caractères minimum).');
    if (teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
      fail(`Le nom « ${name} » est déjà utilisé dans ce projet. Choisissez-en un autre.`);
    }
    if (teamSize < min || teamSize > max) {
      fail(`Le groupe doit contenir entre ${min} et ${max} étudiants (vous inclus). Utilisez « Sélectionner un groupe » pour choisir vos camarades.`);
    }
    if (!memberChoices.includes(leaderId)) fail('Choisissez le leader du groupe.');
    setFormError('');
    setBusy(true);
    try {
      await api.post(`/students/projects/${project.id}/teams`, { name, leaderId, memberIds: selected });
      sentName.current = name;
    } catch (err) {
      setFormError(apiMessage(err, 'Impossible de créer le groupe.'));
      load();
      throw err;
    } finally {
      setBusy(false);
    }
  };

  // Appelé par FoldSend une fois l'avion parti : on laisse le « ✓ Créé » visible un instant avant de changer de vue.
  const onGroupSent = () => {
    setTimeout(async () => {
      // Le parent prend le relais : dossier + carte disparaissent, place à la page du groupe
      if (onCreated) {
        onCreated();
        return;
      }
      setSuccess(`Le groupe « ${sentName.current} » a été créé.`);
      setConfirmed(false);
      setSelected([]);
      setGroupName('');
      setLeaderId('');
      await load();
    }, 900);
  };

  const removeTeam = async (team) => {
    setBusy(true);
    try {
      await api.delete(`/students/projects/${project.id}/teams/${team.id}`);
      setSuccess(`Le groupe « ${team.name} » a été supprimé.`);
      await load();
    } catch (err) {
      setFormError(apiMessage(err, 'Suppression impossible.'));
    } finally {
      setBusy(false);
    }
  };

  const cardCls = 'w-full rounded-2xl border bg-white shadow-sm';

  return (
    <motion.div
      ref={rootRef}
      initial={{ opacity: 0, y: 70, scale: 0.96 }}
      animate={revealed ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 70, scale: 0.96 }}
      transition={{ duration: 0.8, ease: EASE }}
      className="mx-auto mt-64 w-full max-w-4xl px-2 pb-16 sm:mt-80"
    >
      <AnimatePresence mode="wait" initial={false}>
      {picking ? (
        <motion.div
          key="pick"
          initial={{ opacity: 0, y: 40, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -30, scale: 0.95 }}
          transition={{ duration: 0.45, ease: EASE }}
        >
          <div className={`${cardCls} p-5 sm:p-6`} style={{ borderColor: border, background: `linear-gradient(180deg, ${soft}, #fff 60%)` }}>
              <h3 className="text-center text-lg font-extrabold" style={{ color: ink }}>
                Étudiants sans groupe dans ce projet
              </h3>
              <p className="mt-1 text-center text-sm text-slate-600">
                Cochez les camarades qui travailleront avec vous (même groupe de classe et même campus).
                Groupe de {min === max ? min : `${min} à ${max}`} étudiants, vous inclus.
              </p>
              <p
                className="mt-2 rounded-lg px-3 py-2 text-center text-sm font-semibold"
                style={teamSize < min ? { background: '#fef3c7', color: '#92400e' } : { background: soft, color: accent }}
              >
                {teamSize < min
                  ? `Vous devez choisir encore au moins ${min - teamSize} camarade${min - teamSize > 1 ? 's' : ''} (minimum ${min} étudiants, vous inclus).`
                  : teamSize >= max
                    ? `Groupe complet : ${max} étudiants au maximum.`
                    : `Condition respectée. Vous pouvez encore ajouter jusqu'à ${max - teamSize} camarade${max - teamSize > 1 ? 's' : ''}.`}
              </p>
              {available.length + 1 < min && (
                <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-center text-xs text-red-700">
                  Il n’y a pas assez de camarades disponibles ({available.length}) pour atteindre le minimum de {min} étudiants.
                </p>
              )}

              {available.length === 0 ? (
                <p className="mt-5 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
                  Aucun camarade disponible : tous ont déjà un groupe dans ce projet.
                </p>
              ) : (
                <ul className="mt-4 grid max-h-72 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {available.map((c, i) => {
                    const on = selected.includes(c.id);
                    const full = !on && selected.length + 1 >= max;
                    return (
                      <motion.li
                        key={c.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.15 + Math.min(i, 10) * 0.04, duration: 0.35, ease: EASE }}
                      >
                        <label
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition ${full ? 'cursor-not-allowed opacity-50' : 'hover:shadow-sm'}`}
                          style={{ borderColor: on ? accent : border, background: on ? soft : '#fff' }}
                        >
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={full}
                            onChange={() => toggle(c.id)}
                            className="h-4 w-4 shrink-0"
                            style={{ accentColor: accent }}
                          />
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                            style={{ background: accent }}
                          >
                            {initials(c)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-slate-800">{fullName(c)}</span>
                            {c.studentIdentifier && <span className="block truncate text-xs text-slate-500">{c.studentIdentifier}</span>}
                          </span>
                        </label>
                      </motion.li>
                    );
                  })}
                </ul>
              )}

              {pickError && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{pickError}</p>}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <span className="flex flex-wrap items-center gap-3 text-sm font-medium text-slate-600">
                  <button
                    type="button"
                    onClick={() => { setPickError(''); setPicking(false); }}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                  >
                    <ArrowLeft className="h-4 w-4" /> Retour
                  </button>
                  {teamSize} / {max} dans le groupe (vous inclus)
                </span>
                <button
                  type="button"
                  onClick={finishPicking}
                  disabled={teamSize < min}
                  className="inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold text-white shadow-md transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                  style={{ background: accent }}
                >
                  <Check className="h-4 w-4" /> Terminer
                </button>
              </div>
            </div>
        </motion.div>
      ) : (
        <motion.div
          key="info"
          initial={{ opacity: 0, y: 40, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -30, scale: 0.95 }}
          transition={{ duration: 0.45, ease: EASE }}
          className={`${cardCls} p-5 sm:p-6`}
          style={{ borderColor: border }}
        >
        <h2 className="text-center text-xl font-extrabold tracking-tight sm:text-2xl" style={{ color: ink }}>
          Saisissez les informations de votre groupe pour ce projet
        </h2>
        <div className="mx-auto mt-2 h-1 w-14 rounded-full" style={{ background: `linear-gradient(90deg, ${accent}, hsl(${hue + 40} 80% 55%))` }} />

        <div className="mt-6 grid gap-6 md:grid-cols-[1fr_auto] md:items-start">
          {/* Gauche : liste des groupes (+ leader / nom sous la liste) */}
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide" style={{ color: accent }}>
              <Users className="h-4 w-4" /> Liste des groupes
            </p>

            {state === 'loading' && (
              <p className="mt-3 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>
            )}
            {state === 'error' && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Impossible de charger les groupes du projet.</p>
            )}
            {state === 'ready' && (
              teams.length === 0 ? (
                selected.length > 0 ? (
                  <motion.p
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-3 flex items-start gap-2 rounded-xl border px-4 py-4 text-sm font-medium"
                    style={{ borderColor: accent, background: soft, color: ink }}
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accent }} />
                    <span>
                      {selected.length === 1 ? 'Votre camarade est sélectionné' : 'Vos camarades sont sélectionnés'} : {selected.map(nameOf).join(', ')}.
                      Complétez le leader et le nom du groupe ci-dessous, puis cliquez sur « Terminer ».
                    </span>
                  </motion.p>
                ) : (
                  <p className="mt-3 rounded-xl border border-dashed px-4 py-5 text-center text-sm text-slate-500" style={{ borderColor: border }}>
                    Aucun groupe pour le moment. Soyez le premier à en créer un.
                  </p>
                )
              ) : (
                <ul className="mt-3 flex flex-col gap-2">
                  <AnimatePresence initial={false}>
                    {teams.map((t, i) => {
                      const mine = t.memberIds.includes(meId);
                      return (
                        <motion.li
                          key={t.id}
                          layout
                          initial={{ opacity: 0, x: -16 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 16 }}
                          transition={{ duration: 0.4, delay: Math.min(i, 8) * 0.05, ease: EASE }}
                          className="rounded-xl border px-4 py-3"
                          style={{ borderColor: mine ? accent : border, background: mine ? soft : '#fff' }}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="truncate font-bold text-slate-900">{t.name}</span>
                              {mine && <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: accent }}>Mon groupe</span>}
                            </span>
                            <span className="flex shrink-0 items-center gap-2 text-xs text-slate-500">
                              {t.memberIds.length} membre{t.memberIds.length > 1 ? 's' : ''}
                              {(t.leaderId === meId) && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => removeTeam(t)}
                                  title="Supprimer ce groupe"
                                  aria-label={`Supprimer le groupe ${t.name}`}
                                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </span>
                          </div>
                          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                            <span className="inline-flex items-center gap-1 font-medium" style={{ color: accent }}>
                              <Crown className="h-3.5 w-3.5" /> {nameOf(t.leaderId)}
                            </span>
                            <span className="truncate">{t.memberIds.filter((id) => id !== t.leaderId).map(nameOf).join(', ')}</span>
                          </p>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              )
            )}

            {success && (
              <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} role="status" className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">
                {success}
              </motion.p>
            )}

            {/* Sous la liste : leader + nom du groupe + Terminer (après la sélection des camarades) */}
            <AnimatePresence initial={false}>
              {!myTeam && state === 'ready' && (
                <motion.div
                  key="form"
                  initial={{ opacity: 0, height: 0, y: 12 }}
                  animate={{ opacity: 1, height: 'auto', y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.5, ease: EASE }}
                  style={{ overflow: 'hidden' }}
                >
                  <div className="mt-5 rounded-xl border p-4" style={{ borderColor: border, background: soft }}>
                    <p className="text-sm font-bold" style={{ color: ink }}>Membres du groupe ({teamSize} / {max})</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {memberChoices.map((id) => (
                        <span key={id} className="inline-flex items-center gap-1.5 rounded-full border bg-white px-2.5 py-1 text-xs font-semibold text-slate-700" style={{ borderColor: border }}>
                          <span className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: accent }}>{initials(names.get(id))}</span>
                          {id === meId ? 'Moi' : nameOf(id)}
                          {id !== meId && (
                            <button
                              type="button"
                              onClick={() => removeMember(id)}
                              title="Retirer ce membre"
                              aria-label={`Retirer ${nameOf(id)} du groupe`}
                              className="-mr-1 ml-0.5 rounded-full p-0.5 text-red-500 transition hover:bg-red-50 hover:text-red-700"
                            >
                              <X className="h-3.5 w-3.5" strokeWidth={3} />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                    {teamSize < min && (
                      <p className="mt-2 text-xs text-slate-500">Il faut au moins {min} étudiants : cliquez sur « Sélectionner un groupe » pour ajouter {min - teamSize} camarade{min - teamSize > 1 ? 's' : ''}.</p>
                    )}

                    <label className="mt-4 block text-sm font-bold" style={{ color: ink }} htmlFor="team-leader">
                      Le leader de ce groupe
                    </label>
                    <select
                      id="team-leader"
                      value={leaderId}
                      onChange={(e) => setLeaderId(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2"
                      style={{ borderColor: border, '--tw-ring-color': `hsl(${hue} 70% 60% / .5)` }}
                    >
                      <option value="">Choisir le leader…</option>
                      {memberChoices.map((id) => (
                        <option key={id} value={id}>{nameOf(id)}{id === meId ? ' (moi)' : ''}</option>
                      ))}
                    </select>

                    <label className="mt-4 block text-sm font-bold" style={{ color: ink }} htmlFor="team-name">
                      Nom du groupe
                    </label>
                    <input
                      id="team-name"
                      value={groupName}
                      maxLength={60}
                      onChange={(e) => { setGroupName(e.target.value); setFormError(''); }}
                      placeholder="Entrez le nom du groupe"
                      className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2"
                      style={{ borderColor: border, '--tw-ring-color': `hsl(${hue} 70% 60% / .5)` }}
                    />

                    {formError && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}

                    <div className="mt-4">
                      <FoldSend
                        onSend={submit}
                        onSuccess={onGroupSent}
                        label="Send groupe"
                        pendingLabel="Envoi"
                        successLabel="Créé"
                        retryLabel="Réessayer"
                        background={accent}
                        color="#ffffff"
                        successColor="#b9f3d6"
                        errorColor="#ffd0ca"
                        width={180}
                        height={48}
                        radius={12}
                        disabled={teamSize < min || teamSize > max}
                      />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {myTeam && formError && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
          </div>

          {/* Droite : bouton « Sélectionner un groupe » */}
          <div className="md:pt-7">
            <button
              type="button"
              disabled={state !== 'ready' || Boolean(myTeam)}
              onClick={openPicker}
              className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 py-3 text-sm font-bold text-white shadow-md transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 md:w-auto"
              style={{ background: accent }}
            >
              <UserPlus className="h-4 w-4" /> {selected.length ? 'Modifier la sélection' : 'Sélectionner un groupe'}
            </button>
            {myTeam && (
              <p className="mt-2 max-w-[15rem] text-xs text-slate-500">
                Vous faites déjà partie du groupe « {myTeam.name} » dans ce projet.
              </p>
            )}
          </div>
        </div>
        </motion.div>
      )}
      </AnimatePresence>
    </motion.div>
  );
};

export default ProjectGroupsCard;
