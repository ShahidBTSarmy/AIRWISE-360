import { useState } from 'react'
import { Badge } from '../../components/Badge'
import { StatusBanner } from '../../components/StatusBanner'
import type { AdvisorChatEntry } from '../../hooks/useAirwiseAssistant'
import type { DailyActionItem } from '../../types/safety'
import { EvidenceReferences } from './EvidenceReferences'

interface ChatMessageProps {
  entry: AdvisorChatEntry
  dailyActionPlan: DailyActionItem[]
  onRetry: () => void
}

export function ChatMessage({
  entry,
  dailyActionPlan,
  onRetry,
}: ChatMessageProps) {
  const [showEvidence, setShowEvidence] = useState(false)

  return (
    <article className="advisor-chat-entry" aria-label={`Question: ${entry.question}`}>
      <div className="advisor-question-bubble">
        <span className="meta-item-label">You asked</span>
        <p style={{ fontWeight: 700, color: 'var(--midnight-800)', marginTop: '0.15rem' }}>
          {entry.question}
        </p>
      </div>

      {entry.isPending ? (
        <div className="advisor-answer-card">
          <div className="skeleton" style={{ height: 18, width: '48%' }} />
          <div className="skeleton" style={{ height: 56, width: '100%', marginTop: 8 }} />
        </div>
      ) : entry.errorMessage ? (
        <StatusBanner
          tone="error"
          title="Advisor Request Failed"
          message={entry.errorMessage}
          action={
            <button type="button" className="btn btn--primary" onClick={onRetry}>
              Retry
            </button>
          }
        />
      ) : entry.response ? (
        <div className="advisor-answer-card">
          <div className="rule-item-header">
            <strong style={{ fontSize: '0.96rem', color: 'var(--midnight-800)' }}>
              {entry.response.headline}
            </strong>
            <Badge
              variant={
                entry.response.responseSource === 'ai'
                  ? 'teal'
                  : 'severity-caution'
              }
            >
              {entry.response.responseSource === 'ai'
                ? 'AI'
                : 'Fallback'}
            </Badge>
          </div>

          {entry.response.responseSource === 'deterministic_fallback' ? (
            <p className="fallback-inline-note">
              AI unavailable — showing verified AIRWISE recommendations.
            </p>
          ) : null}

          <p className="advisor-answer-text">{entry.response.answer}</p>

          {(entry.response.evidence.length > 0 || entry.response.limitations.length > 0) ? (
            <>
              <button
                type="button"
                className="btn btn--secondary"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => setShowEvidence((prev) => !prev)}
                aria-expanded={showEvidence}
              >
                {showEvidence
                  ? 'Hide Evidence'
                  : `Evidence (${entry.response.evidence.length})`}
              </button>
              {showEvidence ? (
                <EvidenceReferences
                  evidence={entry.response.evidence}
                  actionIds={entry.response.actionIds}
                  dailyActionPlan={dailyActionPlan}
                  limitations={entry.response.limitations}
                />
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}
