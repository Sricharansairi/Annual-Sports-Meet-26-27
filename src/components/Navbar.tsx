import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogIn, LogOut, ShieldCheck, Menu, X, ClipboardList } from 'lucide-react';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/players', label: 'Players' },
  { to: '/achievements', label: 'Achievements' },
  { to: '/review', label: 'Sports Review 25-26' },
  { to: '/about', label: 'About Us' },
  { to: '/contact', label: 'Contact Us' },
];

interface NavbarProps {
  isLoggedIn?: boolean;
  onLogout?: () => void;
}

export default function Navbar({ isLoggedIn = false, onLogout }: NavbarProps) {
  const { pathname } = useLocation();
  const isAdminRoute = pathname.startsWith('/admin');
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeLabel =
    NAV_LINKS.find((item) =>
      item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)
    )?.label || (isAdminRoute ? 'Admin' : 'Menu');

  return (
    <header className="relative z-30 border-b border-rose-100/80 bg-white shadow-sm md:sticky md:top-0">
      {/* Official College Banner — Compact on Mobile, Large Full-Width on Desktop */}
      <div className="mx-auto flex w-full max-w-[1520px] flex-col items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-8 sm:py-3.5 md:flex-row">
        <Link to="/" className="flex shrink-0 items-center" onClick={() => setMobileOpen(false)}>
          <img
            src="/header-logo.png"
            alt="Sri Indu Institute of Engineering & Technology"
            className="h-14 w-auto object-contain sm:h-20 md:h-[7rem] lg:h-[8.125rem]"
          />
        </Link>

        <div className="flex shrink-0 items-center">
          <img
            src="/header-badges.png"
            alt="NBA, NAAC A+, JNTUH, AICTE, UGC, ISO Accreditations"
            className="h-10 w-auto object-contain sm:h-16 md:h-[6.25rem] lg:h-[7.5rem]"
          />
        </div>
      </div>

      {/* Wide Circular-Edged Pill Navigation Bar */}
      <div className="border-t border-rose-100/80 bg-[#fcf4f2] px-3 py-2 sm:px-6 sm:py-3">
        <nav
          aria-label="Primary Navigation"
          className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-2 rounded-full border border-slate-200/90 bg-white px-2.5 py-1.5 shadow-md sm:px-5 sm:py-2"
        >
          {/* Mobile Compact Left Label + Toggle */}
          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-800"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <span className="text-sm font-semibold text-slate-900">{activeLabel}</span>
          </div>

          {/* Desktop Navigation Links */}
          <div className="hidden items-center gap-1 md:flex lg:gap-1.5">
            {NAV_LINKS.map((item) => {
              const active =
                item.to === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`rounded-full px-3.5 py-2 text-sm font-medium transition-all lg:px-4 ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          {/* Auth Action Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {isLoggedIn && (
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-sm transition-colors sm:gap-2 sm:px-5 sm:py-2 sm:text-sm ${
                  pathname.startsWith('/login')
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="hidden sm:inline">Register Team</span>
                <span className="sm:hidden">Register</span>
              </Link>
            )}
            {isLoggedIn ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLogout?.();
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 shadow-sm transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 sm:gap-2 sm:px-5 sm:py-2 sm:text-sm"
              >
                <LogOut className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Logout
              </button>
            ) : !isAdminRoute ? (
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 sm:gap-2 sm:px-5 sm:py-2 sm:text-sm"
              >
                <LogIn className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                Login
              </Link>
            ) : null}
            <Link
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors sm:gap-2 sm:px-5 sm:py-2 sm:text-sm ${
                isAdminRoute
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-slate-900 hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          </div>
        </nav>

        {/* Clean Mobile Dropdown Drawer */}
        {mobileOpen && (
          <div className="mx-auto mt-2 max-w-[1440px] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl md:hidden">
            <div className="grid grid-cols-2 gap-1.5">
              {NAV_LINKS.map((item) => {
                const active =
                  item.to === '/'
                    ? pathname === '/'
                    : pathname.startsWith(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={`rounded-xl px-3.5 py-2.5 text-center text-sm font-medium transition-colors ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              {isLoggedIn && (
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="col-span-2 rounded-xl bg-slate-900 px-3.5 py-2.5 text-center text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Register Team
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
