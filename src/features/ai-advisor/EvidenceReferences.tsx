import type { AssistantEvidenceItem } from '../../types/assistant'
import type { DailyActionItem } from '../../types/safety'

interface EvidenceReferencesProps {
  evidence: AssistantEvidenceItem[]
  actionIds: string[]
  dailyActionPlan: DailyActionItem[]
  limitations: string[]
}

export function EvidenceReferences({
  evidence,
  actionIds,
  dailyActionPlan,
  limitations,
}: EvidenceReferencesProps) {
  const linkedActions = dailyActionPlan.filter((action) =>
    actionIds.includes(action.id),
  )

  return (
    <div className="advisor-evidence-block">
      {evidence.length > 0 ? (
        <div>
          <div className="meta-item-label" style={{ marginBottom: '0.35rem' }}>
            Grounded Evidence ({evidence.length})
          </div>
          <ul className="evidence-list">
            {evidence.map((item) => (
              <li key={item.evidenceId} className="evidence-item">
                <div className="evidence-item-tags">
                  <span className="meta-tag tabular-nums">{item.evidenceId}</span>
                  {item.ruleId ? (
                    <span className="meta-tag meta-tag--rule">{item.ruleId}</span>
                  ) : null}
                </div>
                <span>{item.explanation}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {linkedActions.length > 0 ? (
        <div>
          <div className="meta-item-label" style={{ marginBottom: '0.35rem' }}>
            Linked Deterministic Actions
          </div>
          <div className="alert-meta-tags">
            {linkedActions.map((action) => (
              <span key={action.id} className="meta-tag meta-tag--rule">
                {action.id}: {action.title} ({action.priority})
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {limitations.length > 0 ? (
        <div>
          <div className="meta-item-label" style={{ marginBottom: '0.25rem' }}>
            Uncertainty &amp; Scope Limitations
          </div>
          <ul className="limitations-list">
            {limitations.map((lim) => (
              <li key={lim}>{lim}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
