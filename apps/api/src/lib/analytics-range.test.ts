import { describe, expect, it } from 'vitest'
import {
  insightRangeQueryParams,
  parseAnalyticsCustomRange,
  rangeCacheKey,
  rangeQueryParams,
  resolveAnalyticsWindow,
} from './analytics-range.js'
import {
  addAnalyticsEtDays,
  analyticsDayKey,
  analyticsMondayKey,
  parseAnalyticsEtDayKey,
  startOfAnalyticsEtDay,
} from './analytics-timezone.js'

describe('resolveAnalyticsWindow', () => {
  // Wednesday 2026-07-15 15:00 ET = 19:00 UTC (EDT)
  const wed = new Date('2026-07-15T19:00:00.000Z')
  // Monday 2026-07-20 10:00 ET ≈ 14:00 UTC (EDT)
  const mon = new Date('2026-07-20T14:00:00.000Z')

  it('resolves today as current ET calendar day with 24h chart span', () => {
    const window = resolveAnalyticsWindow('today', wed)
    expect(window.granularity).toBe('hour')
    expect(window.start.getTime()).toBe(startOfAnalyticsEtDay(wed).getTime())
    expect(window.end.getTime()).toBe(wed.getTime())
    expect(window.seriesEnd.getTime()).toBe(
      addAnalyticsEtDays(startOfAnalyticsEtDay(wed), 1).getTime(),
    )
    expect(
      (window.seriesEnd.getTime() - window.start.getTime()) / (60 * 60 * 1000),
    ).toBe(24)
  })

  it("resolves yesterday as yesterday's full ET calendar day", () => {
    const window = resolveAnalyticsWindow('yesterday', wed)
    const todayStart = startOfAnalyticsEtDay(wed)
    expect(analyticsDayKey(window.start)).toBe('2026-07-14')
    expect(window.end.getTime()).toBe(todayStart.getTime())
    expect(window.seriesEnd.getTime()).toBe(todayStart.getTime())
    expect(window.end.getTime() - window.start.getTime()).toBe(
      24 * 60 * 60 * 1000,
    )
  })

  it('resolves this_week as Mon→now for queries and Mon–Sun (7 days) for charts', () => {
    const window = resolveAnalyticsWindow('this_week', mon)
    const monday = startOfAnalyticsEtDay(
      parseAnalyticsEtDayKey(analyticsMondayKey(mon)),
    )
    expect(window.start.getTime()).toBe(monday.getTime())
    expect(window.end.getTime()).toBe(mon.getTime())
    expect(window.seriesEnd.getTime()).toBe(
      addAnalyticsEtDays(monday, 7).getTime(),
    )
    expect(
      (window.seriesEnd.getTime() - window.start.getTime()) /
        (24 * 60 * 60 * 1000),
    ).toBe(7)
  })

  it('resolves last 7 calendar days including today', () => {
    const window = resolveAnalyticsWindow('7d', wed)
    const todayStart = startOfAnalyticsEtDay(wed)
    expect(window.start.getTime()).toBe(
      addAnalyticsEtDays(todayStart, -6).getTime(),
    )
    expect(window.end.getTime()).toBe(wed.getTime())
    expect(
      (window.seriesEnd.getTime() - window.start.getTime()) /
        (24 * 60 * 60 * 1000),
    ).toBe(7)
  })

  it('resolves last_week as previous Mon–Sun', () => {
    const window = resolveAnalyticsWindow('last_week', mon)
    expect(
      (window.seriesEnd.getTime() - window.start.getTime()) /
        (24 * 60 * 60 * 1000),
    ).toBe(7)
  })

  it('resolves this_month as month start→now for queries and full month for charts', () => {
    const window = resolveAnalyticsWindow('this_month', wed)
    expect(analyticsDayKey(window.start)).toBe('2026-07-01')
    expect(window.end.getTime()).toBe(wed.getTime())
    expect(analyticsDayKey(window.seriesEnd)).toBe('2026-08-01')
    expect(window.granularity).toBe('day')
    expect(
      (window.seriesEnd.getTime() - window.start.getTime()) /
        (24 * 60 * 60 * 1000),
    ).toBe(31)
  })

  it('resolves custom inclusive range', () => {
    const custom = parseAnalyticsCustomRange('2026-07-01', '2026-07-10')
    expect(custom).toEqual({ from: '2026-07-01', to: '2026-07-10' })
    const window = resolveAnalyticsWindow('custom', wed, custom)
    expect(window.rangeId).toBe('custom')
    expect(window.granularity).toBe('day')
    expect(
      (window.seriesEnd.getTime() - window.start.getTime()) /
        (24 * 60 * 60 * 1000),
    ).toBe(10)
  })

  it('resolves all_time as full history through end of today', () => {
    const origin = new Date('2026-01-15T15:00:00.000Z')
    const window = resolveAnalyticsWindow('all_time', wed, null, origin)
    expect(window.rangeId).toBe('all_time')
    expect(analyticsDayKey(window.start)).toBe('2000-01-01')
    expect(window.end.getTime()).toBe(
      addAnalyticsEtDays(startOfAnalyticsEtDay(wed), 1).getTime(),
    )
    expect(window.seriesEnd.getTime()).toBe(window.end.getTime())
    expect(window.granularity).toBe('month')
  })

  it('resolves all_time without origin to the same full-history window', () => {
    const window = resolveAnalyticsWindow('all_time', wed, null, null)
    expect(window.rangeId).toBe('all_time')
    expect(analyticsDayKey(window.start)).toBe('2000-01-01')
    expect(window.end.getTime()).toBe(
      addAnalyticsEtDays(startOfAnalyticsEtDay(wed), 1).getTime(),
    )
    expect(window.granularity).toBe('month')
  })

  it('caps insight lookback for all_time to the trailing 90 days', () => {
    const window = resolveAnalyticsWindow('all_time', wed, null, null)
    const insight = insightRangeQueryParams(window)
    const full = rangeQueryParams(window)
    expect(insight.range_to).toBe(full.range_to)
    expect(insight.range_from).not.toBe(full.range_from)
    const fromMs = Date.parse(insight.range_from.replace(' ', 'T') + 'Z')
    const toMs = Date.parse(insight.range_to.replace(' ', 'T') + 'Z')
    expect(toMs - fromMs).toBe(90 * 24 * 60 * 60 * 1000)
  })

  it('rejects inverted custom range', () => {
    expect(
      parseAnalyticsCustomRange('2026-07-10', '2026-07-01'),
    ).toBeUndefined()
  })
})

describe('rangeCacheKey', () => {
  it('is stable for open-ended presets within the same ET day', () => {
    const a = resolveAnalyticsWindow(
      '7d',
      new Date('2026-07-15T19:00:00.000Z'),
    )
    const b = resolveAnalyticsWindow(
      '7d',
      new Date('2026-07-15T19:00:00.001Z'),
    )
    expect(rangeCacheKey(a)).toBe(rangeCacheKey(b))
    expect(rangeCacheKey(a)).toBe('7d:2026-07-09:2026-07-15:all')
  })

  it('changes when the ET calendar day rolls over', () => {
    const before = resolveAnalyticsWindow(
      'today',
      new Date('2026-07-15T03:59:59.000Z'), // still 2026-07-14 ET
    )
    const after = resolveAnalyticsWindow(
      'today',
      new Date('2026-07-15T04:00:01.000Z'), // 2026-07-15 ET
    )
    expect(rangeCacheKey(before)).not.toBe(rangeCacheKey(after))
  })

  it('keeps custom ranges on explicit from/to keys', () => {
    const custom = parseAnalyticsCustomRange('2026-07-01', '2026-07-10')
    const window = resolveAnalyticsWindow(
      'custom',
      new Date('2026-07-15T19:00:00.000Z'),
      custom,
    )
    expect(rangeCacheKey(window, 'src:google')).toBe(
      'custom:2026-07-01:2026-07-10:src:google',
    )
  })
})
