import { Link, useRouterState } from "@tanstack/react-router";
import {
  Home,
  Search,
  Camera,
  MessageCircle,
  UserRound,
  Heart,
  Send,
  LogIn,
  Sun,
  Moon,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { usePromBook } from "./prombook-context";

// Import the real uploaded logo assets
import skyaleLogo from "@/assets/skyale-logo.jpeg";
import seltechLogo from "@/assets/seltech-logo.svg";

const NAV = [
  { to: "/" as const, label: "Home", icon: Home, exact: true },
  { to: "/discover" as const, label: "Discover", icon: Search },
  { to: "/camera" as const, label: "Camera", icon: Camera, fab: true },
  { to: "/messages" as const, label: "Messages", icon: MessageCircle },
  { to: "/profile" as const, label: "Profile", icon: UserRound, profile: true },
];

function useTheme() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const stored = localStorage.getItem("prombook-theme");
    const isDark =
      stored === "dark" ||
      (stored === null && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setDark(isDark);
  }, []);

  const toggle = () => {
    setDark((current) => {
      const next = !current;
      document.documentElement.classList.toggle("dark", next);
      localStorage.setItem("prombook-theme", next ? "dark" : "light");
      return next;
    });
  };

  return { dark, toggle };
}

/** Footer with real uploaded sponsor logos */
function AppFooter() {
  return (
    <footer className="app-footer">
      <p className="footer-label">Powered by</p>
      <div className="footer-logos">
        {/* Skyale — JPEG, dark background so invert in light mode */}
        <div className="footer-logo-wrap footer-logo-dark-bg">
          <img
            src={skyaleLogo}
            alt="Skyale"
            className="footer-logo-img"
          />
        </div>

        <div className="footer-divider" />

        {/* Seltech — SVG, also has dark background */}
        <div className="footer-logo-wrap footer-logo-dark-bg">
          <img
            src={seltechLogo}
            alt="Seltech"
            className="footer-logo-img"
          />
        </div>
      </div>
      <div className="footer-copy">
        Made with ❤️ by{" "}
        <strong>Selle Ethan</strong>,{" "}
        <strong>Rubangakene Jeremiah</strong> &amp;{" "}
        <strong>Lord Davis Pakono</strong>
        <br />© {new Date().getFullYear()} PromBook | seltech All rights reserved.
      </div>
    </footer>
  );
}

export function PromBookShell({ children }: { children: ReactNode }) {
  const { user, profile } = usePromBook();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { dark, toggle } = useTheme();

  const bare = path === "/camera";
  if (bare) return <>{children}</>;

  const isAuthPage = path === "/auth";

  return (
    <div className="app-frame">
      {/* ── Header ── */}
      <header className="app-header">
        <Link to="/" className="app-brand">
          prombook
        </Link>
        <div className="header-actions">
          <Link to="/voting" className="header-icon" aria-label="Voting">
            <Heart size={24} />
          </Link>
          <Link to="/messages" className="header-icon" aria-label="Messages">
            <Send size={23} />
          </Link>
          {!user && (
            <Link to="/auth" className="header-icon" aria-label="Sign in">
              <LogIn size={22} />
            </Link>
          )}
          <button
            className="theme-toggle"
            onClick={toggle}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {dark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </header>

      {/* ── Main scroll area ── */}
      <main className="app-main">
        {children}
        {!isAuthPage && <AppFooter />}
      </main>

      {/* ── Bottom nav ── */}
      <nav className="bottom-nav">
        {NAV.map((n) => {
          const active = n.exact ? path === n.to : path.startsWith(n.to);

          if (n.fab) {
            return (
              <Link key={n.to} to={n.to} aria-label={n.label} className="cam-fab">
                <n.icon strokeWidth={2.4} />
              </Link>
            );
          }

          if (n.profile && user) {
            return (
              <Link
                key={n.to}
                to={n.to}
                aria-label={n.label}
                className={`nav-item${active ? " active" : ""}`}
              >
                <span className={`nav-avatar${active ? " nav-avatar--active" : ""}`}>
                  {profile?.avatar_url ? (
                    <img src={profile.avatar_url} alt="" />
                  ) : (
                    <UserRound size={16} />
                  )}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={n.to}
              to={n.to}
              className={`nav-item${active ? " active" : ""}`}
              aria-label={n.label}
            >
              <n.icon strokeWidth={active ? 2.6 : 1.75} />
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
