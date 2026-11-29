import { ArrowDown, ArrowRight, Bot, Cpu, ShieldCheck, Sparkles, X } from 'lucide-react'
import { useState } from 'react'

interface LandingHeroBannerProps {
  locationName: string
  currentAqi: number | null
  onScrollToMonitor: () => void
}

export function LandingHeroBanner({
  locationName,
  currentAqi,
  onScrollToMonitor,
}: LandingHeroBannerProps) {
  const [collapsed, setCollapsed] = useState(false)

  if (collapsed) {
    return (
      <div className="landing-collapsed-bar">
        <span className="micro-sticker" style={{ background: 'var(--bento-frame)', color: 'var(--bento-frame-text)' }}>
          <Sparkles size={12} aria-hidden="true" />
          AIRWISE 360 · CLEAN-AIR OS
        </span>
        <button
          type="button"
          className="btn-ghost-sm"
          onClick={() => setCollapsed(false)}
        >
          Show Intro Banner
        </button>
      </div>
    )
  }

  return (
    <section className="bento-frame landing-hero-bento" aria-label="AIRWISE 360 Overview">
      <div className="landing-hero-top">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <span className="micro-sticker">
            <Sparkles size={12} aria-hidden="true" />
            INTELLIGENT CLEAN-AIR OPERATING SYSTEM
          </span>
          <span className="micro-sticker">
            Developed by Shahid Pasha
          </span>
        </div>
        <button
          type="button"
          className="circle-action-btn"
          onClick={() => setCollapsed(true)}
          aria-label="Minimize intro banner"
          title="Minimize intro banner"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="landing-hero-grid">
        <div className="landing-hero-left">
          <div className="landing-display-kicker">BREATHE SMARTER · ACT FASTER</div>
          <h2 className="landing-display-title">
            AIRWISE<span>360</span>
          </h2>
          <p className="landing-display-lead">
            Real-time atmospheric telemetry, deterministic family safety rules, and
            grounded AI explanations—engineered so you know how safe the air is within
            3 seconds.
          </p>

          <div className="landing-feature-pills">
            <span className="landing-pill">
              <Cpu size={13} aria-hidden="true" />
              CAMS + Weather Telemetry
            </span>
            <span className="landing-pill">
              <ShieldCheck size={13} aria-hidden="true" />
              6-Profile Safety Engine
            </span>
            <span className="landing-pill">
              <Bot size={13} aria-hidden="true" />
              Grounded Gemini + Fallback
            </span>
          </div>
        </div>

        <div className="bento-cutout-card landing-cutout-box">
          <div className="cutout-kicker">3-SECOND MISSION</div>
          <h3 className="landing-cutout-title">
            Why guess when air quality shifts every hour?
          </h3>
          <p className="landing-cutout-desc">
            Currently monitoring <strong>{locationName}</strong>
            {currentAqi !== null ? (
              <>
                {' '}at <strong className="tabular-nums">US AQI {currentAqi}</strong>
              </>
            ) : null}
            . Jump straight into live pollutant gauges, mask &amp; window verdicts, 5-day
            outlook, interactive map, and Ask AIRWISE.
          </p>

          <div className="landing-cta-row">
            <button
              type="button"
              className="btn btn--primary"
              onClick={onScrollToMonitor}
            >
              <span>Explore Live Monitor</span>
              <ArrowDown size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="circle-action-btn circle-action-btn--dark"
              onClick={onScrollToMonitor}
              aria-label="Jump to live monitor"
            >
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
