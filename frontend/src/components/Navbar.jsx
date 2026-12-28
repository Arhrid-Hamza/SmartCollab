import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { AnimatePresence, motion } from 'motion/react';
import { LogOut, Bell, ArrowLeft, Search, ShieldCheck, BookOpen, GraduationCap, Activity, BarChart3, MessagesSquare, Siren } from 'lucide-react';
import { EmsiBar, EMSI_GREEN } from './EmsiBar';
import { AnimatedWelcome } from './AnimatedWelcome';
import PillNav from './PillNav';
import { ModuleMenu } from './ModuleMenu';
import { CampusPulse } from './CampusPulse';
import { CampusSignal, useSignals } from './CampusSignal';
import appLogo from '../assets/emsicollab-logo.png';
import './ModuleTheme.css';

// Barre de recherche "glass" : la loupe apparaît seule, puis la barre s'étire et la loupe glisse vers la gauche
const SearchIcon = ({ loading }) => {
  // Loupe : tourne en boucle pendant la recherche, puis fait un petit "pop" quand le résultat arrive
  const [pop, setPop] = useState(false);
  const wasLoading = useRef(false);
  useEffect(() => {
    if (loading) {
      wasLoading.current = true;
      return undefined;
    }
    if (!wasLoading.current) return undefined;
    wasLoading.current = false;
    setPop(true);
    const t = setTimeout(() => setPop(false), 550);
    return () => clearTimeout(t);
  }, [loading]);

  return (
    <span className={`inline-flex shrink-0 ${loading ? 'search-icon-loading' : pop ? 'search-icon-pop' : ''}`}>
      <Search className="w-[18px] h-[18px] text-white" />
    </span>
  );
};

const SearchBar = ({ value, onChange, placeholder, loading = false }) => (
  <motion.label
    initial={{ width: 44, opacity: 0, scale: 0.5 }}
    animate={{ width: 460, opacity: 1, scale: 1 }}
    exit={{ width: 44, opacity: 0, scale: 0.8, transition: { duration: 0.25 } }}
    transition={{
      opacity: { duration: 0.25 },
      scale: { type: 'spring', stiffness: 380, damping: 20 },
      width: { delay: 0.55, duration: 0.7, ease: [0.22, 1, 0.36, 1] },
    }}
    style={{ maxWidth: '38vw' }}
    className={`h-10 flex items-center gap-2.5 pl-[13px] pr-4 overflow-hidden rounded-full bg-white/15 backdrop-blur-md backdrop-saturate-150 border border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_16px_rgba(0,0,0,0.08)] focus-within:bg-white/25 focus-within:border-white/50 transition-colors cursor-text ${loading ? 'search-bar-loading' : ''}`}
  >
    <SearchIcon loading={loading} />
    <motion.input
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 1, duration: 0.35 }}
      type="text"
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className="flex-1 min-w-0 bg-transparent outline-none text-sm text-white placeholder:text-white/70"
    />
  </motion.label>
);

export const Navbar = ({ onBack, onHome, moduleNav, hideSearch = false, search = '', onSearch, searchPlaceholder = 'Rechercher…', searchLoading = false, accentHue = null, notificationCount = 0, onNotifications }) => {
  const { user, logout } = useAuth();
  const [pulse, setPulse] = useState(false);
  const { tickets } = useSignals(user?.role === 'CAMPUS_ADMIN');
  const signalCount = tickets.reduce((sum, t) => sum + t.count, 0);
  const pulsePage = pulse === 'signal'
    ? <CampusSignal isAdmin={user?.role === 'CAMPUS_ADMIN'} onClose={() => setPulse(false)} />
    : pulse && <CampusPulse canPublish={user?.role === 'CAMPUS_ADMIN'} initialView={pulse === 'insights' ? 'insights' : 'menu'} onClose={() => setPulse(false)} />;
  // Page d'un module : la barre et le pill nav prennent la couleur (teinte) de la carte sur laquelle l'étudiant a cliqué
  const accent = accentHue !== null && accentHue !== undefined ? `hsl(${accentHue} 68% 30%)` : null;

  const getRoleBadge = (role) => {
    switch (role) {
      case 'ADMIN':
        return { label: 'Administrateur', icon: ShieldCheck };
      case 'CAMPUS_ADMIN':
        return { label: 'Admin de campus', icon: ShieldCheck };
      case 'PROFESSOR':
        return { label: 'Professeur', icon: BookOpen };
      default:
        return { label: 'Étudiant', icon: GraduationCap };
    }
  };

  const badge = user ? getRoleBadge(user.role) : null;
  const RoleIcon = badge ? badge.icon : null;
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'CAMPUS_ADMIN';

  const logoutButton = (
    <button
      onClick={logout}
      title="Se déconnecter"
      aria-label="Se déconnecter"
      className="inline-flex items-center justify-center p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors"
    >
      <LogOut className="w-5 h-5" />
    </button>
  );

  const notificationButton = (
    <button
      type="button"
      onClick={onNotifications}
      title="Notifications"
      aria-label={notificationCount > 0 ? `Notifications (${notificationCount})` : 'Notifications'}
      className="relative inline-flex items-center justify-center p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors"
    >
      <Bell className="w-5 h-5" />
      {notificationCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-slate-950 shadow">
          {notificationCount > 99 ? '99+' : notificationCount}
        </span>
      )}
    </button>
  );

  // Admin : barre épurée. Sur une sous-page (onBack), notifications + déconnexion sont remplacées par "Retour"
  if (isAdmin) {
    const swap = {
      initial: { opacity: 0, x: 16, scale: 0.9 },
      animate: { opacity: 1, x: 0, scale: 1 },
      exit: { opacity: 0, x: -16, scale: 0.9 },
      transition: { duration: 0.25, ease: 'easeOut' },
    };
    return (
      <EmsiBar
        showSocials={false}
        onLogoClick={onHome || onBack}
        center={
          <AnimatePresence>
            {onBack && !hideSearch && <SearchBar key="search" value={search} onChange={onSearch} placeholder={searchPlaceholder} loading={searchLoading} />}
          </AnimatePresence>
        }
      >
        {user && (
          <AnimatePresence mode="wait" initial={false}>
            {onBack ? (
              <motion.button
                key="back"
                type="button"
                onClick={onBack}
                {...swap}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-sm font-semibold transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Retour
              </motion.button>
            ) : (
              <motion.div key="icons" {...swap} className="flex items-center gap-1">
                {user.role === 'CAMPUS_ADMIN' ? (
                  <ModuleMenu
                    items={[
                      { key: 'pulse', label: 'Campus Pulse', icon: Activity },
                      { key: 'insights', label: 'Pulse Insights', icon: BarChart3 },
                      { key: 'signal', label: 'Campus Signal', icon: Siren, badge: signalCount },
                      { key: 'logout', label: 'Se déconnecter', icon: LogOut },
                    ]}
                    onSelect={(key) => (key === 'logout' ? logout() : setPulse(key))}
                  />
                ) : <>{notificationButton}{logoutButton}</>}
              </motion.div>
            )}
          </AnimatePresence>
        )}
        {pulsePage}
      </EmsiBar>
    );
  }

  // Étudiant : logo à gauche, recherche au centre (comme l'admin), "Bienvenue, Nom" animé tout à droite + déconnexion.
  // Sur une sous-page (onBack), "Retour" remplace le bloc de droite.
  if (user?.role === 'STUDENT') {
    return (
      <EmsiBar
        showSocials={false}
        onLogoClick={onHome || onBack}
        color={accent}
        center={
          moduleNav ? (
            // Page d'un module : pill nav au centre (logo SmartCollab + Cours / Projet / TPs)
            <div className="flex" data-module-nav="">
            <PillNav
              logo={appLogo}
              logoAlt="SmartCollab"
              logoHref="#"
              items={moduleNav.items.map(({ key, label }) => ({ label, href: `#${key}` }))}
              activeHref={`#${moduleNav.active}`}
              onItemClick={(item, _index, event) => {
                event.preventDefault();
                moduleNav.onSelect?.(item.href.slice(1));
              }}
              theme="light"
              barColor="rgba(244, 250, 247, 0.92)"
              highlightColor={accent || '#15885a'}
              className={accent ? 'pn-accent' : ''}
              style={accent ? { '--mh': accentHue } : undefined}
              itemStyle="pill"
              hoverEffect="fill"
              indicator="dot"
              layout="split"
              surface="glass"
              size="md"
              bounce={0.3}
              stretch={0.5}
              collapse="never"
              intro
            />
            </div>
          ) : (
            <AnimatePresence>
              {!hideSearch && <SearchBar key="search" value={search} onChange={onSearch} placeholder={searchPlaceholder} loading={searchLoading} />}
            </AnimatePresence>
          )
        }
      >
        {onBack ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Retour</span>
            </button>
            {moduleNav && <ModuleMenu items={moduleNav.items} active={moduleNav.active} onSelect={moduleNav.onSelect} />}
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="hidden md:inline-flex">
              <AnimatedWelcome name={`${user.firstName ?? ''} ${user.lastName ?? ''}`} />
            </span>
            <ModuleMenu
              items={[
                { key: 'com', label: 'Communication', icon: MessagesSquare },
                { key: 'signal', label: 'Campus Signal', icon: Siren },
                { key: 'logout', label: 'Se déconnecter', icon: LogOut },
              ]}
              onSelect={(key) => (key === 'logout' ? logout() : setPulse(key))}
            />
          </div>
        )}
        {pulsePage}
      </EmsiBar>
    );
  }

  return (
    <EmsiBar showSocials={false} onLogoClick={onHome || onBack}>
      {user && (
        <div className="flex items-center space-x-2 sm:space-x-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Accueil</span>
            </button>
          )}
          <div className="flex items-center space-x-3 bg-white/10 border border-white/20 rounded-full pl-4 pr-2 py-1.5 text-white">
            <div className="text-left hidden md:block">
              <p className="text-xs font-semibold leading-tight">
                {user.firstName} {user.lastName}
              </p>
              <p className="text-[10px] text-white/70 leading-tight">{user.email}</p>
            </div>
            <span
              style={{ color: EMSI_GREEN }}
              className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-white"
            >
              <RoleIcon className="w-3 h-3" />
              {badge.label}
            </span>
          </div>
          {onNotifications && notificationButton}
          {logoutButton}
        </div>
      )}
    </EmsiBar>
  );
};
