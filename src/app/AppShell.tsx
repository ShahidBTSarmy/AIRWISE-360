import { BookOpen, LayoutDashboard, Moon, Sun, Wind } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { useTheme } from '../hooks/useTheme'

export function AppShell() {
  const { theme, toggleTheme } = useTheme()

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <div className="ambient-sunlight" aria-hidden="true" />

      <header className="app-header-wrap">
        <div className="app-header-pill">
          <NavLink to="/" className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">
              <Wind size={18} />
            </span>
            <span className="brand-text-group">
              <span className="brand-title">AIRWISE 360</span>
              <span className="brand-subtitle">Clean-Air Bento HUD</span>
            </span>
          </NavLink>

          <nav className="app-nav" aria-label="Primary navigation">
            <NavLink to="/" end className="nav-link">
              <LayoutDashboard size={15} aria-hidden="true" />
              <span>Monitor</span>
            </NavLink>
            <NavLink to="/methodology" className="nav-link">
              <BookOpen size={15} aria-hidden="true" />
              <span>Methodology</span>
            </NavLink>
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? (
                <Moon size={16} aria-hidden="true" />
              ) : (
                <Sun size={16} aria-hidden="true" />
              )}
            </button>
          </nav>
        </div>
      </header>

      <main id="main-content" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="app-footer">
        <div className="app-footer-inner">
          <span>
            <strong>AIRWISE 360</strong> · Developed by <strong>Shahid Pasha</strong> · Data powered by Open-Meteo Air Quality (CAMS), Open-Meteo Weather &amp; Geocoding, and optional OpenAQ v3 ground stations.
          </span>
          <span>
            Modeled atmospheric forecasts (~11–40 km grid) kept distinct from physical station telemetry.
          </span>
        </div>
      </footer>
    </div>
  )
}
