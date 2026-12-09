import React from 'react';
import { motion } from 'motion/react';
import { Eye, Pencil, Trash2, Phone, Mail } from 'lucide-react';
import { assetUrl } from '../api/client';
import { CAMPUSES, BACKEND_CAMPUS } from './AdminCampusPanel';

const GREEN = '#15885a';

const campusLabelOf = (code) => {
  const id = Object.keys(BACKEND_CAMPUS).find((k) => BACKEND_CAMPUS[k] === code) || code;
  return CAMPUSES.find((c) => c.id === id)?.label || code || '—';
};

const formatSexe = (sexe) => {
  if (sexe === 'FEMME') return 'Femme';
  if (sexe === 'HOMME') return 'Homme';
  return '—';
};

const AvatarCell = ({ user }) => {
  const initials = `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase();
  const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
  return (
    <span
      className="inline-flex items-center justify-center w-10 h-10 rounded-full overflow-hidden text-xs font-bold text-white ring-2 ring-white shadow-sm shrink-0"
      style={{ backgroundColor: GREEN }}
    >
      {user.avatarUrl ? (
        <img src={assetUrl(user.avatarUrl)} alt={fullName} className="w-full h-full object-cover object-top" draggable={false} />
      ) : (
        initials
      )}
    </span>
  );
};

const Detail = ({ label, children, wide = false }) => (
  <div className={`min-w-0 ${wide ? 'col-span-2' : ''}`}>
    <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</dt>
    <dd className="text-xs font-medium text-slate-800 break-words">{children || '—'}</dd>
  </div>
);

const RowActions = ({ u, fullName, onSelect, onEdit, onDelete }) => (
  <div className="inline-flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
    {onSelect && (
      <button type="button" onClick={() => onSelect(u)} title="Voir la carte" aria-label={`Voir ${fullName}`} className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:text-[#15885a] hover:bg-emerald-50 transition-colors cursor-pointer">
        <Eye className="w-4 h-4" />
      </button>
    )}
    {onEdit && (
      <button type="button" onClick={() => onEdit(u)} title="Modifier" aria-label={`Modifier ${fullName}`} className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:text-[#15885a] hover:bg-emerald-50 transition-colors cursor-pointer">
        <Pencil className="w-4 h-4" />
      </button>
    )}
    {onDelete && (
      <button type="button" onClick={() => onDelete(u)} title="Supprimer" aria-label={`Supprimer ${fullName}`} className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer">
        <Trash2 className="w-4 h-4" />
      </button>
    )}
  </div>
);

// Petit écran : une carte par utilisateur (rien à faire défiler horizontalement)
const MobileCard = ({ u, view, onSelect, onEdit, onDelete }) => {
  const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim();
  const prof = u.role === 'PROFESSOR';
  const groupes = u.groupes || [];
  const ens = u.enseignements || [];
  const showProf = view === 'PROFESSORS' || (view === 'ALL' && prof);
  return (
    <div onClick={() => onSelect?.(u)} className={`p-4 space-y-3 ${onSelect ? 'cursor-pointer' : ''}`}>
      <div className="flex items-center gap-3">
        <AvatarCell user={u} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-slate-900 leading-snug truncate">{fullName || '—'}</p>
          <p className="text-[11px] text-slate-500">
            {view === 'ALL' ? (prof ? 'Professeur' : 'Étudiant') : formatSexe(u.sexe)}
            {view === 'ALL' ? ` · ${formatSexe(u.sexe)}` : ''}
          </p>
        </div>
        <RowActions u={u} fullName={fullName} onSelect={onSelect} onEdit={onEdit} onDelete={onDelete} />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        <Detail label="Email" wide>
          <a href={`mailto:${u.email}`} onClick={(e) => e.stopPropagation()} className="hover:text-[#15885a] hover:underline">{u.email}</a>
        </Detail>
        <Detail label="Téléphone">{u.phone}</Detail>
        <Detail label="Campus">{`EMSI ${campusLabelOf(u.campus)}`}</Detail>
        {!showProf && <Detail label="Matricule">{u.matricule}</Detail>}
        {!showProf && <Detail label="Filière">{u.filiere}</Detail>}
        {!showProf && <Detail label="Niveau">{u.niveau}</Detail>}
        {!showProf && <Detail label="Groupe">{u.groupe}</Detail>}
        {showProf && (
          <Detail label="Enseignements" wide>
            {ens.length > 0 ? (
              <span className="block space-y-1.5">
                {ens.map((e) => (
                  <span key={e.niveau} className="block">
                    <span className="font-semibold text-[#15885a]">{e.niveau} : </span>
                    {(e.matieres || []).join(', ') || '—'}
                    {(e.groupes || []).length > 0 && <span className="text-slate-500"> · {(e.groupes || []).join(', ')}</span>}
                  </span>
                ))}
              </span>
            ) : (
              [u.matiere, groupes.join(', ')].filter(Boolean).join(' · ')
            )}
          </Detail>
        )}
      </dl>
    </div>
  );
};

/**
 * Tableau complet des utilisateurs (étudiants, professeurs, ou tous) avec toutes les informations
 * nécessaires (photo, matricule/matière, nom, email, téléphone, filière/groupes, niveau, groupe, campus)
 * et actions rapides (voir la carte, modifier, supprimer).
 */
export const AdminUserTable = ({ rows = [], view = 'STUDENTS', onSelect, onEdit, onDelete, emptyMessage }) => {
  const isStudent = view === 'STUDENTS';
  const isProf = view === 'PROFESSORS';
  const isAll = view === 'ALL';

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl bg-white/60 backdrop-blur-xl border border-white/70 shadow-[0_8px_32px_rgba(21,136,90,0.14)] p-10 text-center text-sm text-slate-600">
        {emptyMessage || 'Aucun résultat à afficher.'}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className="rounded-2xl bg-white/60 backdrop-blur-xl backdrop-saturate-150 border border-white/75 shadow-[0_8px_32px_rgba(21,136,90,0.14),inset_0_1px_0_rgba(255,255,255,0.85)] overflow-hidden"
    >
      {/* Grand écran : tableau complet */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full min-w-[920px] text-left border-collapse">
          <thead>
            <tr className="border-b border-emerald-900/10 bg-emerald-950/[0.04] text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <th className="py-3.5 pl-4 pr-3">Photo</th>
              {isStudent && <th className="py-3.5 px-3">Matricule</th>}
              <th className="py-3.5 px-3">Nom & Prénom</th>
              {isAll && <th className="py-3.5 px-3">Rôle</th>}
              <th className="py-3.5 px-3">Email</th>
              <th className="py-3.5 px-3">Téléphone</th>
              {isStudent && (
                <>
                  <th className="py-3.5 px-3">Filière</th>
                  <th className="py-3.5 px-3">Niveau</th>
                  <th className="py-3.5 px-3">Groupe</th>
                </>
              )}
              {isProf && (
                <>
                  <th className="py-3.5 px-3">Niveaux</th>
                  <th className="py-3.5 px-3">Matières</th>
                  <th className="py-3.5 px-3">Groupes</th>
                </>
              )}
              {isAll && (
                <>
                  <th className="py-3.5 px-3">Matricule / Matière</th>
                  <th className="py-3.5 px-3">Filière / Groupes</th>
                  <th className="py-3.5 px-3">Niveau & Groupe</th>
                </>
              )}
              <th className="py-3.5 px-3">Campus</th>
              <th className="py-3.5 pl-3 pr-4 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-emerald-900/[0.07] text-sm text-slate-700">
            {rows.map((u) => {
              const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim();
              const prof = u.role === 'PROFESSOR';
              const groupes = u.groupes || [];
              return (
                <tr
                  key={u.id}
                  onClick={() => onSelect?.(u)}
                  className={`transition-colors hover:bg-white/80 ${onSelect ? 'cursor-pointer' : ''}`}
                >
                  <td className="py-3 pl-4 pr-3">
                    <AvatarCell user={u} />
                  </td>

                  {isStudent && (
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="inline-block px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200/70 font-mono text-xs font-semibold text-emerald-900">
                        {u.matricule || '—'}
                      </span>
                    </td>
                  )}

                  <td className="py-3 px-3 whitespace-nowrap">
                    <p className="font-semibold text-slate-900 leading-snug">{fullName || '—'}</p>
                    <p className="text-[11px] text-slate-500">{formatSexe(u.sexe)}</p>
                  </td>

                  {isAll && (
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          prof ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {prof ? 'Professeur' : 'Étudiant'}
                      </span>
                    </td>
                  )}

                  <td className="py-3 px-3">
                    <a
                      href={`mailto:${u.email}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-[#15885a] hover:underline"
                    >
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate max-w-[220px]">{u.email}</span>
                    </a>
                  </td>

                  <td className="py-3 px-3 whitespace-nowrap">
                    {u.phone ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-slate-800">
                        <Phone className="w-3.5 h-3.5 text-[#15885a] shrink-0" />
                        {u.phone}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>

                  {isStudent && (
                    <>
                      <td className="py-3 px-3 max-w-[240px]">
                        <span className="block truncate text-xs font-medium text-slate-800" title={u.filiere || ''}>
                          {u.filiere || '—'}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-xs font-medium text-slate-700">
                        {u.niveau || '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {u.groupe ? (
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white border border-slate-200 text-slate-700">
                            {u.groupe}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </>
                  )}

                  {isProf && (
                    <>
                      <td className="py-3 px-3 max-w-[200px]">
                        {(u.enseignements || []).length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {u.enseignements.map((e) => (
                              <span
                                key={e.niveau}
                                className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100/80 text-emerald-900"
                              >
                                {e.niveau}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 max-w-[240px]">
                        {(u.enseignements || []).length > 0 ? (
                          <div className="space-y-1 text-xs">
                            {u.enseignements.map((e) => (
                              <div key={e.niveau} className="truncate" title={`${e.niveau} : ${(e.matieres || []).join(', ')}`}>
                                <span className="font-semibold text-[#15885a]">{e.niveau} :</span>{' '}
                                <span className="text-slate-800">{(e.matieres || []).join(', ')}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="block truncate text-xs font-medium text-slate-800" title={u.matiere || ''}>
                            {u.matiere || '—'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 max-w-[260px]">
                        {(u.enseignements || []).length > 0 ? (
                          <div className="space-y-1">
                            {u.enseignements.map((e) => (
                              <div key={e.niveau} className="flex flex-wrap items-center gap-1">
                                {(e.groupes || []).map((g) => (
                                  <span
                                    key={`${e.niveau}-${g}`}
                                    title={`${e.niveau} · ${g}`}
                                    className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold"
                                    style={{ backgroundColor: `${GREEN}14`, color: GREEN }}
                                  >
                                    {g}
                                  </span>
                                ))}
                              </div>
                            ))}
                          </div>
                        ) : groupes.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {groupes.map((g) => (
                              <span
                                key={g}
                                className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold"
                                style={{ backgroundColor: `${GREEN}14`, color: GREEN }}
                              >
                                {g}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </>
                  )}

                  {isAll && (
                    <>
                      <td className="py-3 px-3 max-w-[200px]">
                        <span className={`block truncate text-xs font-medium ${prof ? 'text-slate-800' : 'font-mono text-emerald-900'}`}>
                          {(prof ? u.matiere : u.matricule) || '—'}
                        </span>
                      </td>
                      <td className="py-3 px-3 max-w-[220px]">
                        <span className="block truncate text-xs text-slate-700" title={prof ? groupes.join(', ') : u.filiere || ''}>
                          {prof ? (groupes.length ? groupes.join(', ') : '—') : u.filiere || '—'}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-xs text-slate-700">
                        {prof
                          ? (u.enseignements || []).map((e) => e.niveau).join(', ') || '—'
                          : [u.niveau, u.groupe].filter(Boolean).join(' · ') || '—'}
                      </td>
                    </>
                  )}

                  <td className="py-3 px-3 whitespace-nowrap text-xs font-semibold text-slate-700">
                    EMSI {campusLabelOf(u.campus)}
                  </td>

                  <td className="py-3 pl-3 pr-4 whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center justify-end gap-1">
                      {onSelect && (
                        <button
                          type="button"
                          onClick={() => onSelect(u)}
                          title="Voir la carte"
                          aria-label={`Voir ${fullName}`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-[#15885a] hover:bg-emerald-50 transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}
                      {onEdit && (
                        <button
                          type="button"
                          onClick={() => onEdit(u)}
                          title="Modifier"
                          aria-label={`Modifier ${fullName}`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-[#15885a] hover:bg-emerald-50 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          onClick={() => onDelete(u)}
                          title="Supprimer"
                          aria-label={`Supprimer ${fullName}`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Petit écran : cartes empilées */}
      <div className="lg:hidden divide-y divide-emerald-900/[0.07]">
        {rows.map((u) => (
          <MobileCard key={u.id} u={u} view={view} onSelect={onSelect} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </div>
    </motion.div>
  );
};

export default AdminUserTable;
