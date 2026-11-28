import { MessageSquare, Send, Sparkles, Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { AdvisorChatEntry } from '../../hooks/useAirwiseAssistant'
import type { DailyActionItem } from '../../types/safety'
import { ChatMessage } from './ChatMessage'

const SUGGESTED_QUESTIONS = [
  'Can my child play outside tomorrow morning?',
  'When should I open the windows?',
  'Why is air quality getting worse?',
  'Is morning or evening better for exercise?',
  'What should my family do today?',
  'Which family member needs the most protection?',
]

interface ChatInterfaceProps {
  locationName: string
  entries: AdvisorChatEntry[]
  dailyActionPlan: DailyActionItem[]
  onAskQuestion: (question: string) => Promise<void> | void
  onRetryLastQuestion: () => void
  onClearConversation: () => void
}

export function ChatInterface({
  locationName,
  entries,
  dailyActionPlan,
  onAskQuestion,
  onRetryLastQuestion,
  onClearConversation,
}: ChatInterfaceProps) {
  const inputId = useId()
  const [questionText, setQuestionText] = useState('')
  const isAnyPending = entries.some((e) => e.isPending)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = questionText.trim()
    if (trimmed.length < 3 || isAnyPending) {
      return
    }
    setQuestionText('')
    void onAskQuestion(trimmed)
  }

  return (
    <section className="bento-cutout-card advisor-panel" aria-label="Conversational family air quality advisor">
      <div className="card-header" style={{ marginBottom: '8px' }}>
        <div>
          <h3 className="subsection-title" style={{ marginBottom: '2px' }}>
            <MessageSquare size={16} aria-hidden="true" />
            Ask AIRWISE · {locationName}
          </h3>
          <p className="card-subtitle">
            Grounded in live telemetry. Session-only — no stored history.
          </p>
        </div>

        {entries.length > 0 ? (
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClearConversation}
          >
            <Trash2 size={14} aria-hidden="true" />
            Clear
          </button>
        ) : null}
      </div>

      <form className="advisor-form" onSubmit={handleSubmit}>
        <label htmlFor={inputId} className="sr-only">
          Ask a question about {locationName} air quality and family safety
        </label>
        <input
          id={inputId}
          type="text"
          className="search-input"
          maxLength={500}
          placeholder={`Ask about ${locationName} air quality...`}
          value={questionText}
          onChange={(e) => setQuestionText(e.target.value)}
        />
        <button
          type="submit"
          className="btn btn--primary"
          disabled={questionText.trim().length < 3 || isAnyPending}
        >
          <Send size={14} aria-hidden="true" />
          {isAnyPending ? 'Asking…' : 'Ask'}
        </button>
      </form>

      {entries.length === 0 ? (
        <div className="advisor-empty-state">
          <div className="preset-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginBottom: '8px' }}>
            <Sparkles size={12} aria-hidden="true" /> Try asking
          </div>
          <div className="preset-strip">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                className="btn--chip"
                onClick={() => void onAskQuestion(q)}
                disabled={isAnyPending}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="advisor-chat-list">
          {entries.map((entry) => (
            <ChatMessage
              key={entry.id}
              entry={entry}
              dailyActionPlan={dailyActionPlan}
              onRetry={onRetryLastQuestion}
            />
          ))}
        </div>
      )}
    </section>
  )
}
