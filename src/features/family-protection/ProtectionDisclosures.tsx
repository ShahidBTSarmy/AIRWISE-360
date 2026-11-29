import {
  Activity,
  AlertTriangle,
  Baby,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HardHat,
  HeartPulse,
  Home,
  User,
  Users,
  Wind,
} from 'lucide-react'
import { useState } from 'react'
import { Badge } from '../../components/Badge'
import type {
  HouseholdIntelligenceReport,
  HouseholdProfileId,
  IndoorRecommendation,
  SafetySeverity,
} from '../../types/safety'

interface ProtectionDisclosuresProps {
  report: HouseholdIntelligenceReport
}

const SEVERITY_LABELS: Record<SafetySeverity, string> = {
  info: 'Low Risk · Standard',
  caution: 'Moderate Caution',
  warning: 'Elevated Precaution',
  alert: 'High Protection Alert',
}

const INDOOR_STATUS_LABELS: Record<IndoorRecommendation['status'], string> = {
  recommended: 'Verified Safe',
  caution: 'Verify / Precaution',
  keep_closed: 'Keep Closed',
  avoid_combustion: 'Avoid Indoor Combustion',
}

export function ProfileIcon({ id }: { id: HouseholdProfileId }) {
  switch (id) {
    case 'children':
      return <Baby size={14} aria-hidden="true" />
    case 'elderly':
      return <User size={14} aria-hidden="true" />
    case 'respiratory':
      return <HeartPulse size={14} aria-hidden="true" />
    case 'outdoor_worker':
      return <HardHat size={14} aria-hidden="true" />
    case 'athlete':
      return <Activity size={14} aria-hidden="true" />
    default:
      return <Users size={14} aria-hidden="true" />
  }
}

/**
 * Collapsible technical disclosures for Risk Timeline, Indoor Air Intelligence,
 * and per-member deterministic rule provenance.
 */
export function ProtectionDisclosures({ report }: ProtectionDisclosuresProps) {
  const [showAlerts, setShowAlerts] = useState(false)
  const [showIndoor, setShowIndoor] = useState(false)
  const [showMembers, setShowMembers] = useState(false)

  return (
    <div className="disclosure-stack">
      <section className="disclosure-item" aria-label="Upcoming risk timeline">
        <button
          type="button"
          className="disclosure-trigger"
          onClick={() => setShowAlerts((prev) => !prev)}
          aria-expanded={showAlerts}
        >
          <span className="disclosure-label">
            <AlertTriangle size={15} aria-hidden="true" />
            Risk Timeline ({report.forecastAlerts.length})
          </span>
          {showAlerts ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        {showAlerts ? (
          <div className="disclosure-body">
            {report.forecastAlerts.length === 0 ? (
              <p className="card-subtitle">
                No elevated risk alerts for current or next-24h conditions.
              </p>
            ) : (
              <div className="alerts-grid">
                {report.forecastAlerts.map((alert) => (
                  <article
                    key={alert.id}
                    className={`rule-item rule-item--${alert.severity}`}
                  >
                    <div className="rule-item-header">
                      <span className="rule-item-title">{alert.title}</span>
                      <span className="rule-item-code tabular-nums">
                        {alert.severity.toUpperCase()} · {alert.timeWindow}
                      </span>
                    </div>
                    <p className="pollutant-desc">{alert.explanation}</p>
                    <p className="rule-action-line">
                      Action: {alert.recommendedAction}
                    </p>
                    <div className="alert-meta-tags">
                      {alert.ruleIds.map((ruleId) => (
                        <span key={ruleId} className="meta-tag meta-tag--rule">
                          {ruleId}
                        </span>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </section>

      <section className="disclosure-item" aria-label="Indoor air intelligence">
        <button
          type="button"
          className="disclosure-trigger"
          onClick={() => setShowIndoor((prev) => !prev)}
          aria-expanded={showIndoor}
        >
          <span className="disclosure-label">
            <Home size={15} aria-hidden="true" />
            Indoor Air Intelligence ({report.indoorIntelligence.length})
          </span>
          {showIndoor ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        {showIndoor ? (
          <div className="disclosure-body">
            <div className="indoor-grid">
              {report.indoorIntelligence.map((rec) => (
                <article key={rec.id} className="indoor-card">
                  <div className="rule-item-header">
                    <strong>{rec.title}</strong>
                    <span className={`indoor-status indoor-status--${rec.status}`}>
                      <CheckCircle2 size={12} aria-hidden="true" />
                      {INDOOR_STATUS_LABELS[rec.status]}
                    </span>
                  </div>
                  <p className="pollutant-desc">{rec.guidance}</p>
                  <div className="timing-note">
                    <Wind size={12} aria-hidden="true" /> {rec.timingNote}
                  </div>
                  <div className="alert-meta-tags">
                    <span className="meta-tag meta-tag--rule">{rec.ruleId}</span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <section className="disclosure-item" aria-label="Individual member recommendations">
        <button
          type="button"
          className="disclosure-trigger"
          onClick={() => setShowMembers((prev) => !prev)}
          aria-expanded={showMembers}
        >
          <span className="disclosure-label">
            <Users size={15} aria-hidden="true" />
            Member Details &amp; Rule Provenance ({report.memberAssessments.length})
          </span>
          {showMembers ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        {showMembers ? (
          <div className="disclosure-body">
            <div className="member-cards-grid">
              {report.memberAssessments.map((member) => (
                <article key={member.profileId} className="member-card">
                  <div className="rule-item-header">
                    <strong className="member-title-inline">
                      <ProfileIcon id={member.profileId} />
                      {member.profileLabel}
                    </strong>
                    <Badge variant={`severity-${member.overallSeverity}`}>
                      {SEVERITY_LABELS[member.overallSeverity]}
                    </Badge>
                  </div>
                  <p className="member-headline">{member.summaryHeadline}</p>

                  <div className="guidance-ledger">
                    <div className="guidance-row">
                      <div className="guidance-tile-title">Outdoor</div>
                      <div className="guidance-tile-body">{member.outdoorGuidance}</div>
                    </div>
                    <div className="guidance-row">
                      <div className="guidance-tile-title">Indoor</div>
                      <div className="guidance-tile-body">{member.indoorGuidance}</div>
                    </div>
                    <div className="guidance-row">
                      <div className="guidance-tile-title">Respirator</div>
                      <div className="guidance-tile-body">{member.maskGuidance}</div>
                    </div>
                  </div>

                  <div className="rules-list">
                    {member.triggeredRules.map((rule) => (
                      <div
                        key={`${member.profileId}-${rule.ruleId}`}
                        className={`rule-item rule-item--${rule.severity}`}
                      >
                        <div className="rule-item-header">
                          <span className="rule-item-title">{rule.title}</span>
                          <span className="rule-item-code">
                            {rule.ruleId} · {rule.triggerMetric}
                          </span>
                        </div>
                        <p className="pollutant-desc">{rule.rationale}</p>
                        <ul className="rule-actions">
                          {rule.actions.map((action) => (
                            <li key={action}>{action}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  )
}
