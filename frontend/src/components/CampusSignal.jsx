import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Client } from '@stomp/stompjs';
import { ArrowLeft, Wifi, Monitor, DoorClosed, Clock, Loader2, Siren } from 'lucide-react';
import api, { API_ORIGIN } from '../api/client';
import { EmsiBar } from './EmsiBar';
import { ALL_NIVEAUX, ALL_FILIERES, DEFAULT_GROUPES_BY_NIVEAU, norm } from '../utils/academicFilter';

const TYPES = {
  WIFI: ['Problème Wi-Fi', Wifi, 'technicien'],
  MATERIEL: ['Problème matériel informatique', Monitor, 'technicien'],
  SALLE: ['Salle non prête', DoorClosed, 'responsable'],
  PROF: ['Professeur en retard', Clock, 'responsable'],
};
const keyOf = (g) => [g.niveau, g.filiere, g.groupe].map(norm).join('|');

// Groupes proposés : tronc commun (AP) les deux premières années, puis ceux de la filière
const groupsOf = (filiere, niveau) => {
  const code = filiere.match(/\((\w+)\)/)?.[1];
  return (DEFAULT_GROUPES_BY_NIVEAU[niveau] || []).filter((g) => g.includes('AP') || g.includes(`${code} `));
};

const Badge = ({ n }) => n > 0 && (
  <span aria-label={`${n} réclamation(s)`} className="absolute -right-2 -top-2 grid h-7 min-w-7 place-items-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white shadow">{n}</span>
);

const ProblemCard = ({ type, ticket, isAdmin, onSend, index }) => {
  const [title, Icon, who] = TYPES[type];
  const [busy, setBusy] = useState(false);
  const state = ticket?.state;
  const recent = ticket && Date.now() - new Date(ticket.updatedAt).getTime() < 600000; // 10 minutes
  const run = async (state_) => {
    setBusy(true);
    await onSend(type, ticket, state_);
    setBusy(false);
  };
  const main = 'flex w-full items-center justify-center gap-2 rounded-full py-4 text-base font-bold disabled:opacity-40';
  return (
    <motion.article initial={{ opacity: 0, y: 40, rotateX: -35 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ delay: index * 0.08 }}
      className="relative flex min-h-[320px] flex-col rounded-3xl bg-white shadow-xl shadow-emerald-900/10">
      {isAdmin && <Badge n={ticket?.count} />}
      <h3 className="flex h-28 items-center justify-center gap-3 rounded-t-3xl bg-[#0c2a1e] px-5 text-center text-xl font-bold text-white"><Icon className="h-7 w-7 shrink-0" /> {title}</h3>
      <div className="flex flex-1 flex-col justify-center gap-4 px-10 py-8">
        {!isAdmin && recent && state === 'SENT' && <p role="status" className="rounded-xl bg-amber-50 p-3 text-center text-sm font-semibold text-amber-700">Le {who} est en route.</p>}
        {!isAdmin && recent && state === 'FIXED' && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-center text-sm font-semibold text-emerald-700">Le problème est résolu.</p>}
        {isAdmin ? (
          <>
            <button type="button" disabled={busy || state !== 'OPEN'} onClick={() => run('SENT')} className={`${main} bg-[#15885a] text-white`}>Envoyer {who}</button>
            <button type="button" disabled={busy || !state || state === 'FIXED'} onClick={() => run('FIXED')} className={`${main} bg-[#eaf4ef] text-[#0c2a1e]`}>Fixed</button>
          </>
        ) : (
          <button type="button" disabled={busy || ticket?.reported} onClick={() => run()} className={`${main} bg-[#15885a] text-white`}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} {ticket?.reported ? 'Réclamation envoyée' : 'Réclamer'}
          </button>
        )}
      </div>
    </motion.article>
  );
};

// Réclamations en temps réel (page Campus Signal et compteur du menu admin)
export const useSignals = (enabled) => {
  const [tickets, setTickets] = useState([]);
  const [campus, setCampus] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setTickets((await api.get('/chat/pulse/signals')).data);
    } catch {
      setError('Impossible de charger les signalements.');
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    load();
    api.get('/users/me').then((r) => setCampus(r.data.campus)).catch(() => setError('Profil indisponible.'));
  }, [enabled, load]);

  useEffect(() => {
    if (!enabled || !campus) return undefined;
    const client = new Client({
      brokerURL: `${API_ORIGIN.replace(/^http/, 'ws')}/ws/chat`,
      connectHeaders: { Authorization: `Bearer ${localStorage.getItem('emsicollab_token')}` },
      reconnectDelay: 4000,
      onConnect: () => {
        client.subscribe(`/topic/pulse/${campus}`, load);
        load();
      },
    });
    client.activate();
    return () => { client.deactivate(); };
  }, [enabled, campus, load]);

  return { tickets, load, error, setError };
};

export const CampusSignal = ({ isAdmin, onClose }) => {
  const { tickets, load, error, setError } = useSignals(true);
  const [group, setGroup] = useState(null);
  const [, setNow] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000); // efface les messages après 10 min
    return () => clearInterval(t);
  }, []);

  const send = async (type, ticket, state) => {
    try {
      if (isAdmin) await api.put(`/chat/pulse/signals/${ticket.id}`, { state }, { timeout: 15000 });
      else await api.post('/chat/pulse/signals', { type }, { timeout: 15000 });
      setError('');
    } catch {
      setError('Action non envoyée. Vérifiez la connexion et réessayez.');
    }
    await load();
  };

  const cards = (list) => (
    <div className="mx-auto grid max-w-4xl gap-8 sm:grid-cols-2">
      {Object.keys(TYPES).map((type, i) => <ProblemCard key={type} index={i} type={type} isAdmin={isAdmin} onSend={send} ticket={list.find((t) => t.type === type)} />)}
    </div>
  );

  const groupCard = (g) => {
    const count = tickets.filter((t) => keyOf(t) === keyOf(g)).reduce((sum, t) => sum + t.count, 0);
    return (
      <motion.button key={keyOf(g)} type="button" onClick={() => setGroup(g)} whileHover={{ y: -6 }} whileTap={{ scale: 0.95 }}
        className="relative rounded-2xl bg-gradient-to-b from-[#7ee8ad] to-[#e3fbf1] px-8 py-6 text-lg font-extrabold shadow-lg shadow-emerald-900/10">
        <Badge n={count} />{g.groupe}
      </motion.button>
    );
  };

  // groupes connus + ceux qui ont déjà signalé un problème
  const all = new Map();
  ALL_FILIERES.forEach((filiere) => ALL_NIVEAUX.forEach((niveau) => groupsOf(filiere, niveau).forEach((groupe) => all.set(keyOf({ niveau, filiere, groupe }), { niveau, filiere, groupe }))));
  tickets.forEach((t) => { if (!all.has(keyOf(t))) all.set(keyOf(t), t); });
  const groups = [...all.values()];
  const unique = (list, key) => [...new Set(list.map((g) => g[key]))];

  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#eaf4ef] text-[#0c2a1e]">
      <EmsiBar showSocials={false} onLogoClick={onClose}>
        <button type="button" onClick={() => (group ? setGroup(null) : onClose())} className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white">
          <ArrowLeft className="h-4 w-4" /> Retour
        </button>
      </EmsiBar>
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <div className="text-center">
          <h1 className="flex items-center justify-center gap-3 text-4xl font-extrabold"><Siren className="h-10 w-10 text-[#15885a]" aria-hidden="true" /> Campus Signal</h1>
          {!isAdmin && <p className="mx-auto mt-3 max-w-xl text-slate-600">Il faut que plusieurs étudiants de votre groupe réclament pour garantir que la réclamation soit bien prise en compte.</p>}
        </div>
        {error && <p role="alert" className="text-center text-sm text-red-700">{error}</p>}
        {!isAdmin && cards(tickets)}
        {isAdmin && group && (
          <>
            <h2 className="text-center text-xl font-bold">{group.groupe} · {group.niveau} · {group.filiere}</h2>
            {cards(tickets.filter((t) => keyOf(t) === keyOf(group)))}
          </>
        )}
        {isAdmin && !group && unique(groups, 'filiere').map((filiere) => (
          <section key={filiere} className="space-y-4 border-t-2 border-[#15885a]/20 pt-6">
            <h2 className="text-center text-2xl font-extrabold">{filiere}</h2>
            {unique(groups.filter((g) => g.filiere === filiere), 'niveau').map((niveau) => (
              <div key={niveau} className="space-y-3">
                <h3 className="text-sm font-bold text-[#15885a]">{niveau}</h3>
                <div className="flex flex-wrap gap-4">{groups.filter((g) => g.filiere === filiere && g.niveau === niveau).map(groupCard)}</div>
              </div>
            ))}
          </section>
        ))}
      </main>
    </div>,
    document.body,
  );
};
