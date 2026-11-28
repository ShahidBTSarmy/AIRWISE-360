import { Card } from '../../components/Card'
import { HOUSEHOLD_PROFILES } from '../../engine/safetyRules'

const AQI_SCALE_ROWS = [
  {
    band: '0–50',
    label: 'Good',
    swatch: '#047857',
    meaning: 'Minimal exposure risk for all populations.',
  },
  {
    band: '51–100',
    label: 'Moderate',
    swatch: '#b45309',
    meaning: 'Acceptable overall; early caution for sensitive profiles.',
  },
  {
    band: '101–150',
    label: 'Unhealthy for Sensitive Groups',
    swatch: '#c2410c',
    meaning: 'Children, older adults, and respiratory patients should reduce prolonged outdoor exertion.',
  },
  {
    band: '151–200',
    label: 'Unhealthy',
    swatch: '#b91c1c',
    meaning: 'Everyone may experience effects; move vigorous activity indoors.',
  },
  {
    band: '201–300',
    label: 'Very Unhealthy',
    swatch: '#6d28d9',
    meaning: 'Health alert: avoid outdoor exertion and run indoor HEPA filtration.',
  },
  {
    band: '301+',
    label: 'Hazardous',
    swatch: '#9d174d',
    meaning: 'Emergency conditions: remain indoors with sealed ventilation.',
  },
]

const ARCHITECTURE_STEPS = [
  {
    step: '01 · INGEST',
    title: 'Atmospheric & Station Feeds',
    detail: 'Fetches Open-Meteo Geocoding & CAMS forecast (~11–40 km grid) plus optional OpenAQ v3 physical stations.',
  },
  {
    step: '02 · VALIDATE',
    title: 'Runtime Schema & Freshness',
    detail: 'Zod validates every field; null telemetry remains null (never zeroed) and >90-minute snapshots trigger stale safeguards.',
  },
  {
    step: '03 · DECIDE',
    title: 'Deterministic Safety Engine',
    detail: 'Evaluates all household profiles independently, resolves conflicts to the most protective rule, and gates window opening.',
  },
  {
    step: '04 · EXPLAIN',
    title: 'Server-Verified AI & Fallback',
    detail: 'Recomputes safety rules server-side before Gemini grounding and serves verified deterministic fallback on any failure.',
  },
]

const PROFILE_EMOJI: Record<string, string> = {
  general: '👤',
  children: '👶',
  elderly: '🧓',
  respiratory: '🫁',
  outdoor_worker: '👷',
  athlete: '🏃',
}

export function MethodologyPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <Card tinted>
        <div className="section-kicker">Architecture & Transparency</div>
        <h1 style={{ fontSize: '1.65rem', marginBottom: '0.45rem' }}>
          Data Provenance & Safety Methodology
        </h1>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '72ch', lineHeight: 1.6 }}>
          AIRWISE 360 strictly separates atmospheric model ingestion, Zod schema
          validation, US EPA AQI classification, deterministic household
          protection rules, and server-verified AI explanations. No sensor
          readings or alerts are ever fabricated.
        </p>
      </Card>

      <Card>
        <div className="section-kicker">Decision Pipeline</div>
        <h2 className="card-title" style={{ marginBottom: '0.8rem' }}>
          How Telemetry Becomes Household Guidance
        </h2>
        <div className="pipeline-grid">
          {ARCHITECTURE_STEPS.map((item) => (
            <div key={item.step} className="pipeline-step">
              <span className="pipeline-num">{item.step}</span>
              <strong style={{ fontSize: '0.94rem', color: 'var(--midnight-800)' }}>
                {item.title}
              </strong>
              <p className="pollutant-desc" style={{ color: 'var(--text-secondary)' }}>
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </Card>

      <div className="methodology-grid">
        <Card>
          <h2 className="card-title" style={{ marginBottom: '0.6rem' }}>
            Model vs. Station Transparency
          </h2>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '0.55rem' }}>
            Live queries use the <strong>Open-Meteo Geocoding API</strong> and{' '}
            <strong>Open-Meteo Air Quality API</strong>, which serve gridded
            atmospheric composition forecasts (CAMS).
          </p>
          <p style={{ fontSize: '0.87rem', color: 'var(--text-tertiary)', marginBottom: '0.55rem' }}>
            Because gridded atmospheric models cover ~11–40 km cells, AIRWISE 360
            labels every snapshot as an atmospheric model forecast rather than a
            street-level ground monitoring station reading. When a server-side
            OpenAQ v3 key is configured, nearby physical stations appear separately.
          </p>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-tertiary)' }}>
            Open-Meteo&apos;s composite <code>us_aqi</code> uses EPA rolling
            averages (NowCast/24h/8h), whereas individual pollutant tiles display
            instantaneous hourly sub-indices for species visibility.
          </p>
        </Card>

        <Card>
          <h2 className="card-title" style={{ marginBottom: '0.6rem' }}>
            Missing, Stale & Safety-Gated Data Policy
          </h2>
          <ul style={{ margin: 0, paddingLeft: '1.15rem', fontSize: '0.88rem', color: 'var(--text-secondary)', display: 'grid', gap: '0.45rem' }}>
            <li>
              Every external API payload is validated at runtime with Zod before
              entering application state.
            </li>
            <li>
              Null pollutant readings stay <code>null</code> and render as
              unavailable — never coerced to <code>0</code>.
            </li>
            <li>
              Observations older than 90 minutes trigger an explicit stale-data
              warning banner and suspend affirmative window-opening advice.
            </li>
            <li>
              PM₂.₅-only forecast spikes remain detectable even when composite
              hourly US AQI values are missing.
            </li>
          </ul>
        </Card>
      </div>

      <Card>
        <h2 className="card-title" style={{ marginBottom: '0.7rem' }}>
          US EPA AQI Classification Bands
        </h2>
        <div className="hourly-table-wrap" style={{ marginTop: 0 }}>
          <table className="aqi-table">
            <thead>
              <tr>
                <th>US AQI Range</th>
                <th>Category</th>
                <th>Health Implication</th>
              </tr>
            </thead>
            <tbody>
              {AQI_SCALE_ROWS.map((row) => (
                <tr key={row.band}>
                  <td className="tabular-nums">
                    <strong>{row.band}</strong>
                  </td>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                      <span
                        aria-hidden="true"
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: '999px',
                          backgroundColor: row.swatch,
                          display: 'inline-block',
                          boxShadow: `0 0 6px ${row.swatch}40`,
                        }}
                      />
                      {row.label}
                    </span>
                  </td>
                  <td>{row.meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <h2 className="card-title" style={{ marginBottom: '0.6rem' }}>
          AI Explanation & Deterministic Fallback
        </h2>
        <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '0.45rem' }}>
          The AIRWISE Intelligence backend treats client safety payloads as
          untrusted, recomputes deterministic household rules on the server, and
          validates every Gemini response against allowlisted evidence/rule IDs
          and ventilation gates.
        </p>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)' }}>
          If external AI is unconfigured, rate-limited, times out, or fails
          grounding validation, AIRWISE automatically serves a clearly labeled
          deterministic fallback derived strictly from verified rules.
        </p>
      </Card>

      <Card>
        <h2 className="card-title" style={{ marginBottom: '0.7rem' }}>
          Household Protection Profiles
        </h2>
        <div className="pollutant-grid">
          {HOUSEHOLD_PROFILES.map((profile) => (
            <div key={profile.id} className="pollutant-card">
              <strong style={{ color: 'var(--midnight-800)', fontSize: '0.92rem' }}>
                <span aria-hidden="true">{PROFILE_EMOJI[profile.id] ?? '👤'} </span>
                {profile.label}
              </strong>
              <p className="pollutant-desc">{profile.description}</p>
              <p style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ocean-600)', marginTop: 'auto' }}>
                {profile.sensitivityFactor}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
