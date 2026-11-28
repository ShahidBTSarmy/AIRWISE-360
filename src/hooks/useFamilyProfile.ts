import { useCallback, useEffect, useRef, useState } from 'react'
import type { HouseholdProfileId } from '../types/safety'

const SINGLE_STORAGE_KEY = 'airwise360.familyProfile'
const MULTI_STORAGE_KEY = 'airwise360.householdMembers'

const VALID_PROFILES: HouseholdProfileId[] = [
  'general',
  'children',
  'elderly',
  'respiratory',
  'outdoor_worker',
  'athlete',
]

function isValidProfile(value: string): value is HouseholdProfileId {
  return VALID_PROFILES.includes(value as HouseholdProfileId)
}

function readStoredProfile(): HouseholdProfileId {
  try {
    const raw = globalThis.localStorage?.getItem(SINGLE_STORAGE_KEY)
    if (raw && isValidProfile(raw)) {
      return raw
    }
  } catch {
    // Ignore storage errors
  }
  return 'children'
}

function readStoredHouseholdMembers(): HouseholdProfileId[] {
  try {
    const raw = globalThis.localStorage?.getItem(MULTI_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (item): item is HouseholdProfileId =>
            typeof item === 'string' && isValidProfile(item),
        )
        if (valid.length > 0) {
          return Array.from(new Set(valid))
        }
      }
    }
    const legacy = readStoredProfile()
    return legacy === 'general' ? ['general'] : [legacy, 'general']
  } catch {
    // Ignore storage errors
  }
  return ['children', 'general']
}

function writeStoredHouseholdMembers(next: HouseholdProfileId[]): void {
  try {
    globalThis.localStorage?.setItem(MULTI_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage errors
  }
}

export function useFamilyProfile() {
  const [profileId, setProfileIdState] = useState<HouseholdProfileId>(() =>
    readStoredProfile(),
  )

  const setProfileId = useCallback((next: HouseholdProfileId) => {
    setProfileIdState(next)
    try {
      globalThis.localStorage?.setItem(SINGLE_STORAGE_KEY, next)
    } catch {
      // Ignore storage errors
    }
  }, [])

  return { profileId, setProfileId }
}

export function useHouseholdMembers() {
  const [selectedProfileIds, setSelectedProfileIdsState] = useState<
    HouseholdProfileId[]
  >(() => readStoredHouseholdMembers())
  const hasMountedRef = useRef(false)

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true
      return
    }
    writeStoredHouseholdMembers(selectedProfileIds)
  }, [selectedProfileIds])

  const setProfileIds = useCallback((nextIds: HouseholdProfileId[]) => {
    const valid = Array.from(new Set(nextIds)).filter(isValidProfile)
    const safeNext: HouseholdProfileId[] =
      valid.length > 0 ? valid : ['general']
    setSelectedProfileIdsState(safeNext)
  }, [])

  const toggleProfile = useCallback((id: HouseholdProfileId) => {
    setSelectedProfileIdsState((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) {
          return prev
        }
        return prev.filter((item) => item !== id)
      }
      return [...prev, id]
    })
  }, [])

  return { selectedProfileIds, toggleProfile, setProfileIds }
}
