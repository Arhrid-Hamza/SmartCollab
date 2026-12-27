import React from 'react';
import { Heart } from 'lucide-react';

const panel = 'rounded-2xl bg-white p-5 shadow-sm';
const top3 = (list) => [...(list || [])].sort((a, b) => b.likes - a.likes).slice(0, 3);
const month = (d) => `${new Date(d).getFullYear()}-${new Date(d).getMonth()}`;

// Tableau de bord de l'admin du campus
export const PulseInsights = ({ feed, renderFace, onOpenIdea, onOpenPost }) => {
  if (!feed) return <p role="status" className="py-16 text-center text-slate-500">Chargement…</p>;
  const all = feed.allIdeas || [];
  const admins = new Set([feed.me, ...feed.posts.map((p) => p.authorId)]);

  // participants par mois : idées et commentaires (les J'aime n'ont pas de date)
  const events = all.flatMap((p) => [p, ...p.comments]).filter((e) => !admins.has(e.authorId));
  const now = new Date();
  const months = [5, 4, 3, 2, 1, 0].map((back) => {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const count = new Set(events.filter((e) => month(e.createdAt) === month(d)).map((e) => e.authorId)).size;
    return { label: d.toLocaleDateString('fr-FR', { month: 'short' }), count };
  });
  const max = Math.max(1, ...months.map((m) => m.count));
  const diff = months[5].count - months[4].count;

  const totals = {};
  (feed.ideas || []).forEach((p) => {
    const t = totals[p.authorId] || (totals[p.authorId] = { id: p.authorId, name: p.author, likes: 0 });
    t.likes += p.likes;
  });
  const hearts = (n) => <span className="inline-flex items-center gap-1 text-sm font-bold text-rose-600">{n} <Heart className="h-3.5 w-3.5" fill="currentColor" /></span>;

  const cards = (title, list, open, withAuthor) => (
    <section>
      <h2 className="mb-3 text-lg font-extrabold">{title}</h2>
      {list.length === 0 && <p className="text-sm text-slate-500">Rien pour le moment.</p>}
      <div className="grid gap-4 md:grid-cols-3">
        {list.map((p) => (
          <button key={p.id} type="button" onClick={() => open(p.id)} className={`${panel} flex flex-col items-start gap-2 text-left transition hover:-translate-y-1 hover:shadow-lg`}>
            {withAuthor && <span className="flex items-center gap-2 text-sm font-semibold">{renderFace(feed.people?.[p.authorId], p.author)}{p.author}</span>}
            {p.title && <span className="line-clamp-2 font-extrabold">{p.title}</span>}
            <span className="line-clamp-3 break-words text-sm text-slate-600">{p.content || p.fileName}</span>
            <span className="mt-auto">{hearts(p.likes)}</span>
          </button>
        ))}
      </div>
    </section>
  );

  return (
    <div className="space-y-6">
      <h1 className="text-4xl font-extrabold tracking-tight">Pulse Insights</h1>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">Participants Idea Box par mois</h2>
            <span className={`text-sm font-bold ${diff < 0 ? 'text-red-600' : 'text-[#15885a]'}`}>{diff > 0 ? `↑ +${diff}` : diff < 0 ? `↓ ${diff}` : '= stable'} vs mois dernier</span>
          </div>
          <div className="mt-4 flex h-44 items-end gap-3">
            {months.map((m, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-sm font-bold">{m.count}</span>
                <div className={`w-full max-w-12 rounded-t-lg ${i === 5 ? 'bg-[#15885a]' : 'bg-[#a9d8c3]'}`} style={{ height: `${(m.count / max) * 70}%`, minHeight: 4 }} />
                <span className="text-xs text-slate-500">{m.label}</span>
              </div>
            ))}
          </div>
        </section>
        <div className="space-y-4">
          <section className={panel}>
            <p className="text-4xl font-extrabold text-[#15885a]">{all.filter((p) => p.status === 'IMPLEMENTED').length}</p>
            <p className="text-sm text-slate-500">Idées réalisées sur {all.length} proposées</p>
          </section>
          <section className={panel}>
            <h2 className="mb-2 font-bold">Top 3 contributeurs</h2>
            <ol className="space-y-2">
              {top3(Object.values(totals)).map((t, i) => (
                <li key={t.id} className="flex items-center gap-3 text-sm">
                  <span className="w-3 text-slate-500">{i + 1}</span>
                  {renderFace(feed.people?.[t.id], t.name)}
                  <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
                  {hearts(t.likes)}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
      {cards('Top 3 publications', top3(feed.posts), onOpenPost)}
      {cards('Top 3 idées', top3(feed.ideas), onOpenIdea, true)}
    </div>
  );
};
