import { useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FileText,
  FolderKanban,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  PlayCircle,
  UserCircle,
  X,
} from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner } from '../components/common/UI';

const ADMIN_NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/courses', label: 'Publications & Sections', icon: BookOpen },
  { to: '/admin/lessons', label: 'Video Stories', icon: PlayCircle },
  // PLACEHOLDER: Re-enable PDF Study Materials nav item once Cloudflare R2 is configured
  // { to: '/admin/materials', label: 'Study Materials', icon: FileText },
  { to: '/admin/categories', label: 'Categories', icon: FolderKanban },
  { to: '/admin/portfolio', label: 'Portfolio & Site', icon: UserCircle },
  // PLACEHOLDER: Re-enable Inbox Messages nav item once SMTP email notifications are configured
  // { to: '/admin/messages', label: 'Inbox Messages', icon: Mail },
  { to: '/admin/account', label: 'Account & Security', icon: KeyRound },
];

export function AdminLayout() {
  const { admin, loading, isAuthenticated, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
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
    <div className="flex flex-col h-full bg-navy-950 text-slate-200">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
        <Link to="/admin" className="flex items-center gap-2.5 text-white">
          <span className="w-8 h-8 rounded-lg bg-accent-600 flex items-center justify-center">
            <GraduationCap className="w-4 h-4" />
          </span>
          <div>
            <p className="font-display font-bold text-sm leading-tight">ADMIN</p>
            <p className="text-[11px] text-slate-400">Admin Console</p>
          </div>
        </Link>
        <button
          type="button"
          className="lg:hidden text-slate-400 hover:text-white"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-accent-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-2">
        <div className="px-2 py-1">
          <p className="text-xs font-semibold text-white truncate">{admin?.username}</p>
          <p className="text-[11px] text-slate-400 truncate">{admin?.email}</p>
        </div>
        <Link
          to="/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <ExternalLink className="w-3.5 h-3.5" /> View Public Site
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-red-300 hover:bg-red-500/15 hover:text-red-200 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-100">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div className="flex-1 bg-slate-950/60" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden rounded-lg p-2 text-slate-700 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="hidden lg:block text-sm font-medium text-slate-500">
            Content Management & Publishing
          </div>
          <Link
            to="/"
            className="text-xs font-semibold text-navy-700 hover:text-accent-600 inline-flex items-center gap-1"
          >
            Public Site <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
