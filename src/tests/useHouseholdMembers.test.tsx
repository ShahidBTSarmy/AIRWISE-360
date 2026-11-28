import { act, renderHook } from '@testing-library/react'
import { StrictMode, type ReactNode } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useHouseholdMembers } from '../hooks/useFamilyProfile'

const MULTI_KEY = 'airwise360.householdMembers'
const LEGACY_KEY = 'airwise360.familyProfile'

describe('useHouseholdMembers persistence & StrictMode hygiene', () => {
  beforeEach(() => {
    globalThis.localStorage.clear()
  })

  it('hydrates from stored householdMembers and ignores invalid IDs', () => {
    globalThis.localStorage.setItem(
      MULTI_KEY,
      JSON.stringify(['elderly', 'invalid_role', 'outdoor_worker', 'elderly']),
    )

    const { result } = renderHook(() => useHouseholdMembers())
    expect(result.current.selectedProfileIds).toEqual([
      'elderly',
      'outdoor_worker',
    ])
  })

  it('migrates legacy single-profile storage when multi-member key is absent', () => {
    globalThis.localStorage.setItem(LEGACY_KEY, 'respiratory')

    const { result } = renderHook(() => useHouseholdMembers())
    expect(result.current.selectedProfileIds).toEqual(['respiratory', 'general'])
  })

  it('falls back safely when localStorage contains malformed JSON', () => {
    globalThis.localStorage.setItem(MULTI_KEY, '{not-valid-json')

    const { result } = renderHook(() => useHouseholdMembers())
    expect(result.current.selectedProfileIds).toEqual(['children', 'general'])
  })

  it('toggles members while always retaining at least one active member and persists under StrictMode', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <StrictMode>{children}</StrictMode>
    )

    const { result } = renderHook(() => useHouseholdMembers(), { wrapper })
    expect(result.current.selectedProfileIds).toEqual(['children', 'general'])

    act(() => {
      result.current.toggleProfile('general')
    })
    expect(result.current.selectedProfileIds).toEqual(['children'])
    expect(JSON.parse(globalThis.localStorage.getItem(MULTI_KEY)!)).toEqual([
      'children',
    ])

    // Attempting to remove the last remaining member leaves it active
    act(() => {
      result.current.toggleProfile('children')
    })
    expect(result.current.selectedProfileIds).toEqual(['children'])

    // Adding a member persists cleanly
    act(() => {
      result.current.toggleProfile('athlete')
    })
    expect(result.current.selectedProfileIds).toEqual(['children', 'athlete'])
    expect(JSON.parse(globalThis.localStorage.getItem(MULTI_KEY)!)).toEqual([
      'children',
      'athlete',
    ])
  })

  it('falls back to general when setProfileIds receives an empty array', () => {
    const { result } = renderHook(() => useHouseholdMembers())

    act(() => {
      result.current.setProfileIds([])
    })

    expect(result.current.selectedProfileIds).toEqual(['general'])
    expect(JSON.parse(globalThis.localStorage.getItem(MULTI_KEY)!)).toEqual([
      'general',
    ])
  })
})
