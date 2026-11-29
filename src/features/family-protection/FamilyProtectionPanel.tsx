import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  DoorClosed,
  HeartPulse,
  ListChecks,
  ShieldCheck,
  Users,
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
import { ProfileIcon, ProtectionDisclosures } from './ProtectionDisclosures'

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

/**
 * Household protection Bento panel translating deterministic safety rules
 * into actionable health advice cards and prioritized daily actions.
 */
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
  const ventilationRec =
    report.indoorIntelligence.find(
      (r) => r.id.includes('ventilation') || r.title.toLowerCase().includes('window'),
    ) ?? report.indoorIntelligence[0]
  const primaryMember = report.memberAssessments[0]

  const [showAllActions, setShowAllActions] = useState(false)
  const visibleActions = showAllActions
    ? report.dailyActionPlan
    : report.dailyActionPlan.slice(0, 2)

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

      <div className="bento-cutout-card">
        <div className="advice-quick-grid">
          {quickAdviceCards.map((card) => {
            const Icon = card.icon
            return (
              <article key={card.id} className={`advice-tile advice-tile--${card.tone}`}>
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

        <ProtectionDisclosures report={report} />

        <p className="uncertainty-footnote">
          <strong>Scope:</strong> {report.modelUncertaintyNote} {report.dataConfidenceNote}
        </p>
      </div>
    </section>
  )
}
