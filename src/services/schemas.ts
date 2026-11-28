import { z } from 'zod'

export const geocodingItemSchema = z.object({
  id: z.number(),
  name: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  elevation: z.number().optional(),
  country_code: z.string().optional().default(''),
  country: z.string().optional().default('Unknown'),
  admin1: z.string().optional(),
  admin2: z.string().optional(),
  timezone: z.string().optional(),
  population: z.number().optional(),
})

export const geocodingResponseSchema = z.object({
  results: z.array(geocodingItemSchema).optional().default([]),
  generationtime_ms: z.number().optional(),
})

const nullableNumberSchema = z.number().finite().nullable().optional()
const nullableNumberArraySchema = z.array(z.number().finite().nullable()).optional()

export const airQualityCurrentSchema = z.object({
  time: z.string().min(1),
  interval: z.number().optional(),
  us_aqi: nullableNumberSchema,
  pm2_5: nullableNumberSchema,
  pm10: nullableNumberSchema,
  nitrogen_dioxide: nullableNumberSchema,
  ozone: nullableNumberSchema,
  sulphur_dioxide: nullableNumberSchema,
  carbon_monoxide: nullableNumberSchema,
})

export const airQualityHourlySchema = z.object({
  time: z.array(z.string().min(1)).min(1),
  us_aqi: nullableNumberArraySchema,
  pm2_5: nullableNumberArraySchema,
  pm10: nullableNumberArraySchema,
  nitrogen_dioxide: nullableNumberArraySchema,
  ozone: nullableNumberArraySchema,
  sulphur_dioxide: nullableNumberArraySchema,
  carbon_monoxide: nullableNumberArraySchema,
})

export const airQualityUnitsSchema = z
  .record(z.string(), z.string())
  .optional()
  .default({})

export const airQualityResponseSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  elevation: z.number().nullable().optional(),
  utc_offset_seconds: z.number().optional().default(0),
  timezone: z.string().optional().default('UTC'),
  timezone_abbreviation: z.string().optional().default('UTC'),
  current_units: airQualityUnitsSchema,
  current: airQualityCurrentSchema.optional(),
  hourly_units: airQualityUnitsSchema,
  hourly: airQualityHourlySchema,
})

export type ValidatedGeocodingResponse = z.infer<typeof geocodingResponseSchema>
export type ValidatedAirQualityResponse = z.infer<typeof airQualityResponseSchema>
