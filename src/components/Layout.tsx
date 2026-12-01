import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Compass,
  LayoutDashboard,
  LibraryBig,
  Monitor,
  Moon,
  Settings,
  Sun,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: LayoutDashboard, end: true },
  { to: '/discover', label: 'Discover', short: 'Discover', icon: Compass, end: false },
  { to: '/library', label: 'My Anime', short: 'My Anime', icon: LibraryBig, end: false },
  { to: '/statistics', label: 'Statistics', short: 'Stats', icon: BarChart3, end: false },
  { to: '/settings', label: 'Settings', short: 'Settings', icon: Settings, end: false },
] as const;

function ThemeToggle() {
  const { state, setTheme } = useApp();
  const order = ['system', 'light', 'dark'] as const;
  const current = state.preferences.theme;
  const next = order[(order.indexOf(current) + 1) % order.length];
  const Icon = current === 'light' ? Sun : current === 'dark' ? Moon : Monitor;
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={() => setTheme(next)}
      title={`Theme: ${current}. Activate to switch to ${next}.`}
      aria-label={`Theme: ${current}. Switch to ${next}.`}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}

export function Layout() {
  const { toasts, storageWarning } = useApp();
  const [warningDismissed, setWarningDismissed] = useState(false);
  const location = useLocation();

  // Move focus to main content on route change (accessibility).
  useEffect(() => {
    const main = document.getElementById('main-content');
    if (main) main.focus({ preventScroll: false });
  }, [location.pathname]);

  return (
    <div className="app-shell">
      {/* Desktop sidebar */}
      <aside className="sidebar" aria-label="Primary navigation">
        <NavLink to="/" className="wordmark" end>
          <span className="wordmark-mark" aria-hidden="true">
            <img src="/favicon.png" alt="" width={40} height={40} className="wordmark-logo" />
          </span>
          <span className="wordmark-text">
            Anime<em>Tracker</em>
          </span>
        </NavLink>
        <nav className="sidebar-nav">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <Icon size={20} aria-hidden="true" strokeWidth={1.8} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <ThemeToggle />
          <p className="sidebar-note">
            Local-first. Your library lives in this browser — export a backup from Settings.
          </p>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="mobile-topbar">
        <NavLink to="/" className="wordmark compact" end aria-label="Anime Tracker home">
          <span className="wordmark-mark" aria-hidden="true">
            <img src="/favicon.png" alt="" width={32} height={32} className="wordmark-logo" />
          </span>
          <span className="wordmark-text">
            Anime<em>Tracker</em>
          </span>
        </NavLink>
        <ThemeToggle />
      </header>

      {/* Main content */}
      <main className="main" id="main-content" tabIndex={-1}>
        {storageWarning && !warningDismissed && (
          <div className="banner banner-warning" role="status">
            <TriangleAlert size={18} aria-hidden="true" />
            <span>{storageWarning}</span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Dismiss storage warning"
              onClick={() => setWarningDismissed(true)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        <Outlet />
      </main>

      {/* Mobile bottom navigation */}
      <nav className="bottom-nav" aria-label="Primary navigation">
        {NAV_ITEMS.map(({ to, short, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            aria-label={label}
            className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}
          >
            <Icon size={21} aria-hidden="true" strokeWidth={1.8} />
            <span>{short}</span>
          </NavLink>
        ))}
      </nav>

      {/* Toasts */}
      <div className="toast-region" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <div key={t.id} className="toast" role="status">
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
