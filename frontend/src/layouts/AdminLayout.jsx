import { useEffect, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PlayCircle,
  ShieldCheck,
  UserCircle,
  X,
} from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner } from '../components/common/UI';

const ADMIN_NAV_GROUPS = [
  {
    heading: 'Overview',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    ],
  },
  {
    heading: 'Content Studio',
    items: [
      { to: '/admin/courses', label: 'Publications & Sections', icon: BookOpen },
      { to: '/admin/lessons', label: 'Video Stories', icon: PlayCircle },
      // PLACEHOLDER: Re-enable PDF Study Materials nav item once Cloudflare R2 is configured
      // { to: '/admin/materials', label: 'Study Materials', icon: FileText },
      { to: '/admin/categories', label: 'Categories', icon: FolderKanban },
    ],
  },
  {
    heading: 'Site & Security',
    items: [
      { to: '/admin/portfolio', label: 'Portfolio & Site', icon: UserCircle },
      // PLACEHOLDER: Re-enable Inbox Messages nav item once SMTP email notifications are configured
      // { to: '/admin/messages', label: 'Inbox Messages', icon: Mail },
      { to: '/admin/account', label: 'Account & Security', icon: KeyRound },
    ],
  },
];

const ROUTE_TITLES = {
  '/admin': 'Dashboard Overview',
  '/admin/courses': 'Publications & Sections',
  '/admin/lessons': 'Video Stories',
  '/admin/categories': 'Categories',
  '/admin/portfolio': 'Portfolio & Site Settings',
  '/admin/account': 'Account & Security',
};

function getPageTitle(pathname) {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  if (ROUTE_TITLES[cleanPath]) return ROUTE_TITLES[cleanPath];
  if (cleanPath.startsWith('/admin/courses/')) return 'Publication Details';
  return 'Admin Console';
}

export function AdminLayout() {
  const { admin, loading, isAuthenticated, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const pageTitle = getPageTitle(location.pathname);

  useEffect(() => {
    document.title = `${pageTitle} · Admin Console — Gift of Nature`;
  }, [pageTitle]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-200">
        <LoadingSpinner label="Verifying admin session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  if (admin?.must_change_credentials && location.pathname !== '/admin/account') {
    return <Navigate to="/admin/account" replace />;
  }

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-zinc-950 text-zinc-300 border-r border-zinc-800">
      <div className="h-16 px-5 flex items-center justify-between border-b border-zinc-800/90 shrink-0">
        <Link to="/admin" className="flex items-center gap-3 text-white min-w-0">
          <span className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-sm shadow-indigo-950/50 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="font-display font-bold text-sm tracking-tight leading-tight truncate">
              Gift of Nature
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-indigo-400">
              Admin Console
            </p>
          </div>
        </Link>
        <button
          type="button"
          className="lg:hidden rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Admin navigation">
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
              {group.heading}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-indigo-600/90 text-white shadow-xs'
                          : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-zinc-800/90 space-y-2 bg-zinc-950/80">
        <div className="rounded-lg bg-zinc-900/90 border border-zinc-800 px-3 py-2.5 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center text-xs font-bold uppercase shrink-0">
            {(admin?.username || 'A').slice(0, 1)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{admin?.username}</p>
            <p className="text-[11px] text-zinc-400 truncate">{admin?.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-300 bg-zinc-900 hover:bg-zinc-800 hover:text-white border border-zinc-800 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Public Site
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 border border-transparent hover:border-rose-500/20 transition-colors cursor-pointer"
            title="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-zinc-100/90 text-zinc-900">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-zinc-950/70 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-zinc-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg p-2 text-zinc-700 hover:bg-zinc-100"
              aria-label="Open admin menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-500">
                <span>Workspace</span>
                <span>/</span>
                <span className="text-indigo-600 font-semibold truncate">{pageTitle}</span>
              </div>
              <p className="text-sm font-bold text-zinc-900 truncate leading-tight">
                {pageTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200/80 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Administrator Session
            </span>
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition-colors"
            >
              Preview Site <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
