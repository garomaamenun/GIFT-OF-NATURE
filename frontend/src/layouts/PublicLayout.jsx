import { useState } from 'react';
import { GraduationCap, Menu, Shield, X } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { portfolioApi } from '../services/queries';
import { getSocialLinkEntries } from '../utils/format';

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/about', label: 'About' },
  { to: '/courses', label: 'Publications' },
  // PLACEHOLDER: Re-enable Materials (PDF) nav link once Cloudflare R2 is configured
  // { to: '/materials', label: 'Materials' },
  { to: '/contact', label: 'Contact' },
];

export function PublicLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: portfolio } = useQuery({
    queryKey: ['portfolio', 'public'],
    queryFn: portfolioApi.getPublic,
    staleTime: 5 * 60 * 1000,
  });

  const siteTitle = portfolio?.site_title || import.meta.env.VITE_SITE_NAME || 'EduPortfolio';
  const socialEntries = getSocialLinkEntries(portfolio?.social_links);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 group min-w-0">
            <span className="w-9 h-9 rounded-xl bg-navy-900 text-white flex items-center justify-center shadow-sm group-hover:bg-accent-600 transition-colors shrink-0">
              <GraduationCap className="w-5 h-5" />
            </span>
            <span className="font-display font-extrabold text-base sm:text-lg tracking-tight text-navy-950 truncate">
              {siteTitle}
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-navy-50 text-navy-900 font-semibold'
                      : 'text-slate-600 hover:text-navy-900 hover:bg-slate-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-2">
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 border border-slate-200 hover:border-navy-300 hover:text-navy-900 transition-colors"
            >
              <Shield className="w-3.5 h-3.5" /> Admin
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="md:hidden rounded-lg p-2 text-slate-700 hover:bg-slate-100"
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {menuOpen && (
          <nav
            className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1"
            aria-label="Mobile navigation"
          >
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `block px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                    isActive ? 'bg-navy-50 text-navy-900 font-semibold' : 'text-slate-700'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <Link
              to="/admin"
              onClick={() => setMenuOpen(false)}
              className="block px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-600 border-t border-slate-100 mt-2 pt-3"
            >
              Admin Dashboard
            </Link>
          </nav>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-navy-950 text-slate-300">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2">
              <div className="flex items-center gap-2.5 text-white mb-3">
                <span className="w-8 h-8 rounded-lg bg-accent-600 flex items-center justify-center">
                  <GraduationCap className="w-4 h-4" />
                </span>
                <span className="font-display font-bold text-lg">{siteTitle}</span>
              </div>
              <p className="text-sm text-slate-400 max-w-md leading-relaxed">
                {portfolio?.site_tagline ||
                  'Personal educational portfolio featuring structured publications, embedded video stories, and open study materials.'}
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Explore
              </h4>
              <ul className="space-y-2 text-sm">
                {NAV_LINKS.map((item) => (
                  <li key={item.to}>
                    <Link to={item.to} className="hover:text-white transition-colors">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Connect
              </h4>
              <ul className="space-y-2 text-sm">
                {socialEntries.map(({ key, label, url }) => (
                    <li key={key}>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-white transition-colors"
                      >
                        {label}
                      </a>
                    </li>
                  ))}
                <li>
                  <Link to="/contact" className="hover:text-white transition-colors">
                    Contact details
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
            <p>© {new Date().getFullYear()} {portfolio?.full_name || siteTitle}. All rights reserved.</p>
            <p>Videos embedded via YouTube. Connect directly using email, phone, or social channels.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
