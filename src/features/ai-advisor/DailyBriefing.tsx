import { RefreshCw, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '../../components/Badge'
import { StatusBanner } from '../../components/StatusBanner'
import type { AssistantResponsePayload } from '../../types/assistant'
import type { DailyActionItem } from '../../types/safety'
import { EvidenceReferences } from './EvidenceReferences'

interface DailyBriefingProps {
  briefing: AssistantResponsePayload | undefined
  isLoading: boolean
  isFetching: boolean
  isError: boolean
  error: unknown
  dailyActionPlan: DailyActionItem[]
  onRetry: () => void
}

export function DailyBriefing({
  briefing,
  isLoading,
  isFetching,
  isError,
  error,
  dailyActionPlan,
  onRetry,
}: DailyBriefingProps) {
  const [showEvidence, setShowEvidence] = useState(false)

  return (
    <section className="bento-cutout-card advisor-panel" aria-label="Personalized daily air quality briefing">
      <div className="card-header" style={{ marginBottom: '8px' }}>
        <div>
          <h3 className="subsection-title" style={{ marginBottom: '2px' }}>
            <Sparkles size={16} aria-hidden="true" />
            Daily Briefing
          </h3>
          <p className="card-subtitle">
            Today&apos;s air quality summary for your family
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', maxWidth: '100%' }}>
          {briefing ? (
            <Badge
              variant={
                briefing.responseSource === 'ai' ? 'teal' : 'severity-caution'
              }
            >
              {briefing.responseSource === 'ai'
                ? `AI · ${briefing.providerName ?? 'Configured'}`
                : 'Verified Fallback'}
            </Badge>
          ) : null}
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onRetry}
            disabled={isFetching}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {isFetching ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div className="skeleton" style={{ height: 22, width: '58%' }} />
          <div className="skeleton" style={{ height: 84, width: '100%' }} />
        </div>
      ) : isError ? (
        <StatusBanner
          tone="error"
          title="Unable to Load Daily Briefing"
          message={
            error instanceof Error
              ? error.message
              : 'Could not reach the AIRWISE Intelligence backend.'
          }
          action={
            <button type="button" className="btn btn--primary" onClick={onRetry}>
              Retry Briefing
            </button>
          }
        />
      ) : briefing ? (
        <div className="briefing-body">
          {briefing.responseSource === 'deterministic_fallback' ? (
            <StatusBanner
              tone="warning"
              title="AI unavailable — showing verified AIRWISE recommendations."
              message={
                briefing.fallbackReason ??
                'Deterministic AIRWISE rules are active while external AI is unavailable.'
              }
            />
          ) : null}

          <div className="briefing-content-card">
            <h4 className="briefing-headline">{briefing.headline}</h4>
            <div className="briefing-text">{briefing.answer}</div>

            {(briefing.evidence.length > 0 || briefing.limitations.length > 0) ? (
              <>
                <button
                  type="button"
                  className="btn btn--secondary"
                  style={{ alignSelf: 'flex-start', marginTop: '4px' }}
                  onClick={() => setShowEvidence((prev) => !prev)}
                  aria-expanded={showEvidence}
                >
                  {showEvidence
                    ? 'Hide Evidence & Sources'
                    : `Show Evidence (${briefing.evidence.length})`}
                </button>
                {showEvidence ? (
                  <EvidenceReferences
                    evidence={briefing.evidence}
                    actionIds={briefing.actionIds}
                    dailyActionPlan={dailyActionPlan}
                    limitations={briefing.limitations}
                  />
                ) : null}
              </>
            ) : (
              <EvidenceReferences
                evidence={briefing.evidence}
                actionIds={briefing.actionIds}
                dailyActionPlan={dailyActionPlan}
                limitations={briefing.limitations}
              />
            )}
          </div>
        </div>
      ) : null}
    </section>
  )
}
