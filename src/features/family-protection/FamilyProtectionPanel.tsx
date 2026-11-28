import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Baby,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  DoorClosed,
  HardHat,
  HeartPulse,
  Home,
  ListChecks,
  ShieldCheck,
  User,
  Users,
  Wind,
} from 'lucide-react'
import { useState } from 'react'
import { Badge } from '../../components/Badge'
import { StatusBanner } from '../../components/StatusBanner'
import {
  evaluateHouseholdIntelligence,
  HOUSEHOLD_PROFILES,
} from '../../engine/safetyRules'
import type { AirQualitySnapshot } from '../../types/airQuality'
import type {
  ActionPriority,
  DailyActionCategory,
  HouseholdIntelligenceReport,
  HouseholdProfileId,
  IndoorRecommendation,
  SafetySeverity,
} from '../../types/safety'

interface FamilyProtectionPanelProps {
  snapshot: AirQualitySnapshot
  selectedProfileIds?: HouseholdProfileId[]
  onToggleProfile?: (profileId: HouseholdProfileId) => void
  profileId?: HouseholdProfileId
  onSelectProfile?: (profileId: HouseholdProfileId) => void
  report?: HouseholdIntelligenceReport
}

const SEVERITY_LABELS: Record<SafetySeverity, string> = {
  info: 'Low Risk · Standard',
  caution: 'Moderate Caution',
  warning: 'Elevated Precaution',
  alert: 'High Protection Alert',
}

const PRIORITY_LABELS: Record<ActionPriority, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  routine: 'Routine',
}

const CATEGORY_LABELS: Record<DailyActionCategory, string> = {
  outdoor_exposure: 'Outdoor',
  indoor_air: 'Indoor',
  lower_emission: 'Routine',
}

const INDOOR_STATUS_LABELS: Record<IndoorRecommendation['status'], string> = {
  recommended: 'Verified Safe',
  caution: 'Verify / Precaution',
  keep_closed: 'Keep Closed',
  avoid_combustion: 'Avoid Indoor Combustion',
}

function ProfileIcon({ id }: { id: HouseholdProfileId }) {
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

export function FamilyProtectionPanel({
  snapshot,
  selectedProfileIds,
  onToggleProfile,
  profileId,
  onSelectProfile,
  report: precomputedReport,
}: FamilyProtectionPanelProps) {
  const activeProfileIds: HouseholdProfileId[] =
    selectedProfileIds && selectedProfileIds.length > 0
      ? selectedProfileIds
      : profileId
        ? [profileId]
        : ['children']

  const isMultiMode = Boolean(onToggleProfile)

  const handleProfileClick = (id: HouseholdProfileId) => {
    if (onToggleProfile) {
      onToggleProfile(id)
    } else if (onSelectProfile) {
      onSelectProfile(id)
    }
  }

  const report =
    precomputedReport ??
    evaluateHouseholdIntelligence({
      selectedProfileIds: activeProfileIds,
      interpretation: snapshot.current.interpretation,
      pollutants: snapshot.current.pollutants,
      hourly: snapshot.hourly,
      isStale: snapshot.provenance.isStale,
    })

  const leadAction = report.dailyActionPlan[0]
  const ventilationRec = report.indoorIntelligence.find(
    (r) => r.id.includes('ventilation') || r.title.toLowerCase().includes('window'),
  ) ?? report.indoorIntelligence[0]
  const primaryMember = report.memberAssessments[0]

  const [showAllActions, setShowAllActions] = useState(false)
  const [showAlerts, setShowAlerts] = useState(false)
  const [showIndoor, setShowIndoor] = useState(false)
  const [showMembers, setShowMembers] = useState(false)

  const visibleActions = showAllActions
    ? report.dailyActionPlan
    : report.dailyActionPlan.slice(0, 2)

  // Quick 4-card actionable health summary (Mask, Windows, Exercise, Sensitive/Asthma)
  const quickAdviceCards = [
    {
      id: 'mask',
      icon: ShieldCheck,
      title: 'Mask Guidance',
      verdict:
        report.overallSeverity === 'alert' || report.overallSeverity === 'warning'
          ? 'N95 / FFP2 Outdoors'
          : report.overallSeverity === 'caution'
            ? 'Optional for Sensitive'
            : 'Not Required',
      detail: primaryMember?.maskGuidance ?? 'Check local conditions before prolonged transit.',
      tone: report.overallSeverity,
    },
    {
      id: 'windows',
      icon: DoorClosed,
      title: 'Windows & Airing',
      verdict: ventilationRec
        ? INDOOR_STATUS_LABELS[ventilationRec.status]
        : 'Verify Conditions',
      detail: ventilationRec?.guidance ?? 'Follow indoor air guidance.',
      tone:
        ventilationRec?.status === 'recommended'
          ? ('info' as SafetySeverity)
          : ventilationRec?.status === 'caution'
            ? ('caution' as SafetySeverity)
            : ('alert' as SafetySeverity),
    },
    {
      id: 'exercise',
      icon: Activity,
      title: 'Outdoor Exercise',
      verdict:
        report.overallSeverity === 'alert'
          ? 'Move Indoors'
          : report.overallSeverity === 'warning'
            ? 'Reduce Intensity'
            : report.overallSeverity === 'caution'
              ? 'Monitor Sensitive'
              : 'Safe Outdoors',
      detail: primaryMember?.outdoorGuidance ?? 'Adjust exertion based on live AQI.',
      tone: report.overallSeverity,
    },
    {
      id: 'sensitive',
      icon: HeartPulse,
      title: 'Kids, Elderly & Asthma',
      verdict: report.mostProtectiveProfileLabel,
      detail: report.summaryHeadline,
      tone: report.overallSeverity,
    },
  ]

  return (
    <section className="bento-frame bento-protection" aria-label="Household safety intelligence">
      <div className="bento-section-head">
        <div>
          <span className="micro-sticker">
            <ShieldCheck size={12} aria-hidden="true" />
            FAMILY PROTECTION ENGINE
          </span>
          <h2 className="bento-title-light">Household Health &amp; Action Plan</h2>
          <p className="bento-subtitle-light">
            {isMultiMode
              ? 'Select household profiles. Evaluated independently and aggregated to the most protective standard.'
              : 'Forecast-aware exposure guidance tailored to household sensitivity.'}
          </p>
        </div>

        <div className="bento-badge-cluster">
          <Badge variant="teal">
            <Users size={12} aria-hidden="true" />
            {report.selectedProfileIds.length}{' '}
            {report.selectedProfileIds.length === 1 ? 'Member' : 'Members'}
          </Badge>
          <Badge variant={`severity-${report.overallSeverity}`}>
            {SEVERITY_LABELS[report.overallSeverity]}
          </Badge>
        </div>
      </div>

      {/* Profile Selector Chips (Pure Lucide icons for crisp WCAG contrast) */}
      <div
        className="profile-tabs"
        role={isMultiMode ? 'group' : 'tablist'}
        aria-label="Household sensitivity profiles"
      >
        {HOUSEHOLD_PROFILES.map((profile) => {
          const isSelected = report.selectedProfileIds.includes(profile.id)
          return (
            <button
              key={profile.id}
              type="button"
              role={isMultiMode ? undefined : 'tab'}
              aria-selected={isMultiMode ? undefined : isSelected}
              aria-pressed={isMultiMode ? isSelected : undefined}
              className={`profile-pill ${isSelected ? 'profile-pill--active' : ''}`}
              onClick={() => handleProfileClick(profile.id)}
              title={`${profile.description} (${profile.sensitivityFactor})`}
            >
              <ProfileIcon id={profile.id} />
              <span>{profile.label}</span>
              {isSelected ? <Check size={13} aria-hidden="true" /> : null}
            </button>
          )
        })}
      </div>

      {/* Cutout Bento Inner Surface */}
      <div className="bento-cutout-card">
        {/* Top 4 Actionable Health Advice Cards */}
        <div className="advice-quick-grid">
          {quickAdviceCards.map((card) => {
            const Icon = card.icon
            return (
              <article
                key={card.id}
                className={`advice-tile advice-tile--${card.tone}`}
              >
                <div className="advice-tile-top">
                  <span className="advice-icon-wrap" aria-hidden="true">
                    <Icon size={16} />
                  </span>
                  <span className="advice-tile-kicker">{card.title}</span>
                </div>
                <div className="advice-tile-verdict">{card.verdict}</div>
                <p className="advice-tile-desc">{card.detail}</p>
              </article>
            )
          })}
        </div>

        {/* Next Step Callout */}
        {leadAction ? (
          <div className={`household-status-banner household-status-banner--${report.overallSeverity}`}>
            <div className="household-banner-row">
              <div>
                <div className="meta-item-label">
                  Priority Verdict · Driven by {report.mostProtectiveProfileLabel}
                </div>
                <div className="household-banner-headline">
                  {leadAction.title} —{' '}
                  <span className="tabular-nums">{leadAction.recommendedTime}</span>
                </div>
              </div>
              <span className="circle-action-btn circle-action-btn--dark" aria-hidden="true">
                <ArrowRight size={14} />
              </span>
            </div>
          </div>
        ) : null}

        {report.conflictResolutionNote ? (
          <div style={{ marginBottom: '16px' }}>
            <StatusBanner
              tone="info"
              title="Multi-Member Risk Aggregation"
              message={report.conflictResolutionNote}
            />
          </div>
        ) : null}

        {/* Today's Priority Actions */}
        <section className="family-subsection" aria-label="Daily family action plan">
          <div className="subsection-header-row">
            <h3 className="subsection-title">
              <ListChecks size={16} aria-hidden="true" />
              Today&apos;s Priority Actions ({report.dailyActionPlan.length})
            </h3>
            {report.dailyActionPlan.length > 2 ? (
              <button
                type="button"
                className="btn-ghost-sm"
                onClick={() => setShowAllActions((prev) => !prev)}
              >
                {showAllActions ? (
                  <>
                    <ChevronUp size={14} aria-hidden="true" /> Fewer
                  </>
                ) : (
                  <>
                    <ChevronDown size={14} aria-hidden="true" /> All {report.dailyActionPlan.length}
                  </>
                )}
              </button>
            ) : null}
          </div>

          <div className="action-plan-grid">
            {visibleActions.map((item, idx) => (
              <article key={item.id} className="action-card">
                <div className="action-card-top">
                  <span className={`priority-pill priority-pill--${item.priority}`}>
                    #{idx + 1} · {PRIORITY_LABELS[item.priority]}
                  </span>
                  <span className="category-pill">
                    {CATEGORY_LABELS[item.category]}
                  </span>
                </div>
                <h4 className="action-card-title">{item.title}</h4>
                <p className="action-card-desc">{item.description}</p>
                <div className="action-card-meta">
                  <div>
                    <strong>When:</strong>{' '}
                    <span className="tabular-nums">{item.recommendedTime}</span>
                  </div>
                  <div>
                    <strong>For:</strong> {item.relevantFamilyMembers.join(', ')}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Collapsible Technical Details: Risk Timeline, Indoor Intelligence, Member Details */}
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
                        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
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

        <p className="uncertainty-footnote">
          <strong>Scope:</strong> {report.modelUncertaintyNote} {report.dataConfidenceNote}
        </p>
      </div>
    </section>
  )
}
