import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Timer } from 'lucide-react';
import api from '../api/client';

const WEEK = 7 * 24 * 3600 * 1000;
const two = (n) => String(n).padStart(2, '0');

// Compte à rebours rouge : visible quand il reste moins d'une semaine avant la date limite du projet
export const DeadlineChip = () => {
  const { professorId } = useParams();
  const [deadlines, setDeadlines] = useState([]);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    api.get('/projects/published')
      .then((r) => setDeadlines(r.data
        .filter((p) => String(p.professorId).toLowerCase() === String(professorId).toLowerCase() && p.submissionDeadline)
        .map((p) => new Date(p.submissionDeadline).getTime())))
      .catch(() => setDeadlines([]));
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [professorId]);

  const left = Math.min(...deadlines.filter((d) => d > now)) - now;
  if (!(left < WEEK)) return null;
  const s = Math.floor(left / 1000);
  return (
    <span role="timer" aria-label="Temps restant avant la date limite du projet"
      className="inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-sm font-bold tabular-nums text-white shadow">
      <Timer className="h-4 w-4" />
      {Math.floor(s / 86400)}j {two(Math.floor(s / 3600) % 24)}:{two(Math.floor(s / 60) % 60)}:{two(s % 60)}
    </span>
  );
};
