import { createServer, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServerHandler } from '../../server/app.ts'
import { loadServerConfig } from '../../server/config.ts'
import { SlidingWindowRateLimiter } from '../../server/middleware/rateLimit.ts'
import { fetchNearbyGroundStations } from '../../server/services/openAqService.ts'

const activeServers: Server[] = []

afterEach(async () => {
  vi.restoreAllMocks()
  await Promise.all(
    activeServers.splice(0).map(
      (s) =>
        new Promise<void>((resolve) => {
          s.close(() => resolve())
        }),
    ),
  )
})

describe('OpenAQ v3 Ground-Station Proxy & Normalization', () => {
  it('returns 400 on invalid coordinates and honest unconfigured status when OPENAQ_API_KEY is missing', async () => {
    const config = loadServerConfig({})
    const handler = createServerHandler({
      config,
      provider: null,
      rateLimiter: new SlidingWindowRateLimiter(20, 60_000),
    })
    const server = createServer((req, res) => {
      void handler(req, res)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    activeServers.push(server)
    const { port } = server.address() as { port: number }
    const baseUrl = `http://127.0.0.1:${port}`

    const badRes = await fetch(`${baseUrl}/api/stations/nearby?lat=999&lon=77.5`)
    expect(badRes.status).toBe(400)

    const unconfRes = await fetch(
      `${baseUrl}/api/stations/nearby?lat=12.97&lon=77.59`,
    )
    expect(unconfRes.status).toBe(200)
    const unconfJson = (await unconfRes.json()) as {
      status: string
      stations: unknown[]
      message: string
    }
    expect(unconfJson.status).toBe('unconfigured')
    expect(unconfJson.stations).toEqual([])
    expect(unconfJson.message).toContain('OPENAQ_API_KEY')
  })

  it('normalizes OpenAQ v3 locations and latest measurements sorted by distance', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [
              {
                id: 101,
                name: 'BTM Layout Station',
                locality: 'Bengaluru',
                country: { code: 'IN', name: 'India' },
                provider: { name: 'CPCB' },
                coordinates: { latitude: 12.9166, longitude: 77.6101 },
                sensors: [
                  {
                    id: 5001,
                    parameter: { name: 'pm25', units: 'µg/m³', displayName: 'PM2.5' },
                  },
                ],
              },
              {
                id: 102,
                name: 'City Railway Station',
                locality: 'Bengaluru',
                country: { code: 'IN', name: 'India' },
                provider: { name: 'KSPCB' },
                coordinates: { latitude: 12.9784, longitude: 77.5715 },
                sensors: [
                  {
                    id: 5002,
                    parameter: { name: 'no2', units: 'µg/m³', displayName: 'NO2' },
                  },
                ],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [
              {
                sensorsId: 5001,
                value: 28.4,
                datetime: {
                  utc: '2026-11-27T17:30:00Z',
                  local: '2026-11-27T23:00:00+05:30',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [
              {
                sensorsId: 5002,
                value: 34.2,
                datetime: { utc: '2026-11-27T17:20:00Z' },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )

    const result = await fetchNearbyGroundStations({
      latitude: 12.9719,
      longitude: 77.5937,
      radiusMeters: 25000,
      apiKey: 'test-key-only',
    })

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(result.status).toBe('available')
    expect(result.stations).toHaveLength(2)
    // City Railway Station (~2.5 km) sorts before BTM Layout (~6.4 km)
    expect(result.stations[0].name).toBe('City Railway Station')
    expect(result.stations[0].measurements[0]).toMatchObject({
      parameter: 'no2',
      value: 34.2,
      unit: 'µg/m³',
    })
  })

  it('handles empty OpenAQ results and upstream HTTP failures gracefully without fabricating data', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ results: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const empty = await fetchNearbyGroundStations({
      latitude: 12.97,
      longitude: 77.59,
      radiusMeters: 10000,
      apiKey: 'test-key',
    })
    expect(empty.status).toBe('no_nearby_stations')
    expect(empty.stations).toEqual([])

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Server error', { status: 503 }),
    )

    const failed = await fetchNearbyGroundStations({
      latitude: 12.97,
      longitude: 77.59,
      radiusMeters: 10000,
      apiKey: 'test-key',
    })
    expect(failed.status).toBe('upstream_error')
    expect(failed.stations).toEqual([])
  })
})
