import { useQuery } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'
import { fetchAssistantResponse } from '../services/assistantApi'
import { buildAssistantRequestPayload } from '../services/assistantContextBuilder'
import type { AirQualitySnapshot } from '../types/airQuality'
import type {
  AssistantInteractionTurn,
  AssistantResponsePayload,
} from '../types/assistant'
import type { HouseholdIntelligenceReport } from '../types/safety'

export interface AdvisorChatEntry {
  id: string
  question: string
  response: AssistantResponsePayload | null
  errorMessage: string | null
  isPending: boolean
}

interface SessionChatState {
  locationKey: string
  entries: AdvisorChatEntry[]
  lastFailedQuestion: string | null
}

export function useAirwiseAssistant(
  snapshot: AirQualitySnapshot,
  householdReport: HouseholdIntelligenceReport,
) {
  const profileKey = householdReport.selectedProfileIds.join(',')
  const locationKey = `${snapshot.location.id}:${snapshot.current.time ?? 'none'}`

  const [sessionState, setSessionState] = useState<SessionChatState>({
    locationKey,
    entries: [],
    lastFailedQuestion: null,
  })

  const entries = useMemo(
    () => (sessionState.locationKey === locationKey ? sessionState.entries : []),
    [locationKey, sessionState],
  )
  const lastFailedQuestion =
    sessionState.locationKey === locationKey
      ? sessionState.lastFailedQuestion
      : null

  const briefingQuery = useQuery({
    queryKey: [
      'airwise-daily-briefing',
      locationKey,
      profileKey,
      snapshot.current.interpretation.aqi,
      householdReport.overallSeverity,
      snapshot.provenance.isStale,
    ],
    queryFn: ({ signal }) => {
      const payload = buildAssistantRequestPayload({
        mode: 'daily_briefing',
        snapshot,
        householdReport,
      })
      return fetchAssistantResponse(payload, { signal })
    },
    staleTime: 1000 * 60 * 5,
    retry: false,
    refetchOnWindowFocus: false,
  })

  const askQuestion = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.trim()
      if (question.length < 3) {
        return
      }

      const entryId = `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const recentTurns: AssistantInteractionTurn[] = entries
        .filter(
          (e): e is AdvisorChatEntry & { response: AssistantResponsePayload } =>
            e.response !== null,
        )
        .slice(-2)
        .map((e) => ({
          question: e.question,
          headline: e.response.headline,
        }))

      setSessionState((prev) => {
        const baseEntries = prev.locationKey === locationKey ? prev.entries : []
        return {
          locationKey,
          lastFailedQuestion: null,
          entries: [
            ...baseEntries,
            {
              id: entryId,
              question,
              response: null,
              errorMessage: null,
              isPending: true,
            },
          ],
        }
      })

      try {
        const payload = buildAssistantRequestPayload({
          mode: 'ask',
          question,
          snapshot,
          householdReport,
          interactionContext: recentTurns,
        })
        const response = await fetchAssistantResponse(payload)
        setSessionState((prev) => {
          if (prev.locationKey !== locationKey) {
            return prev
          }
          return {
            ...prev,
            entries: prev.entries.map((item) =>
              item.id === entryId
                ? { ...item, response, isPending: false }
                : item,
            ),
          }
        })
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to obtain an advisor response.'
        setSessionState((prev) => {
          if (prev.locationKey !== locationKey) {
            return prev
          }
          return {
            ...prev,
            lastFailedQuestion: question,
            entries: prev.entries.map((item) =>
              item.id === entryId
                ? { ...item, errorMessage: message, isPending: false }
                : item,
            ),
          }
        })
      }
    },
    [entries, householdReport, locationKey, snapshot],
  )

  const retryLastQuestion = useCallback(() => {
    if (lastFailedQuestion) {
      void askQuestion(lastFailedQuestion)
    }
  }, [askQuestion, lastFailedQuestion])

  const clearConversation = useCallback(() => {
    setSessionState({
      locationKey,
      entries: [],
      lastFailedQuestion: null,
    })
  }, [locationKey])

  return {
    briefingQuery,
    entries,
    askQuestion,
    retryLastQuestion,
    lastFailedQuestion,
    clearConversation,
  }
}
