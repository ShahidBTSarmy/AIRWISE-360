import { Bot, Sparkles } from 'lucide-react'
import { Badge } from '../../components/Badge'
import { useAirwiseAssistant } from '../../hooks/useAirwiseAssistant'
import type { AirQualitySnapshot } from '../../types/airQuality'
import type { HouseholdIntelligenceReport } from '../../types/safety'
import { ChatInterface } from './ChatInterface'
import { DailyBriefing } from './DailyBriefing'

interface AirwiseAdvisorProps {
  snapshot: AirQualitySnapshot
  householdReport: HouseholdIntelligenceReport
}

export function AirwiseAdvisor({
  snapshot,
  householdReport,
}: AirwiseAdvisorProps) {
  const {
    briefingQuery,
    entries,
    askQuestion,
    retryLastQuestion,
    clearConversation,
  } = useAirwiseAssistant(snapshot, householdReport)

  return (
    <section className="bento-frame bento-advisor" aria-label="AIRWISE Intelligence Advisor">
      <div className="bento-section-head">
        <div>
          <span className="micro-sticker">
            <Sparkles size={12} aria-hidden="true" />
            GROUNDED AI INTELLIGENCE
          </span>
          <h2 className="bento-title-light" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Bot size={20} aria-hidden="true" />
            Ask AIRWISE
          </h2>
          <p className="bento-subtitle-light">
            Anchored strictly to verified measurements and deterministic family safety rules.
          </p>
        </div>
        <Badge variant="neutral">Non-Medical Guidance</Badge>
      </div>

      <div className="advisor-grid">
        <DailyBriefing
          briefing={briefingQuery.data}
          isLoading={briefingQuery.isLoading}
          isFetching={briefingQuery.isFetching}
          isError={briefingQuery.isError}
          error={briefingQuery.error}
          dailyActionPlan={householdReport.dailyActionPlan}
          onRetry={() => void briefingQuery.refetch()}
        />

        <ChatInterface
          locationName={snapshot.location.name}
          entries={entries}
          dailyActionPlan={householdReport.dailyActionPlan}
          onAskQuestion={askQuestion}
          onRetryLastQuestion={retryLastQuestion}
          onClearConversation={clearConversation}
        />
      </div>
    </section>
  )
}
