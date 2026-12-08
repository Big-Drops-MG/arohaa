import {
  readAnalyticsCache,
  writeAnalyticsCache,
} from '../lib/analytics-cache.js'
import { CLICKHOUSE_EVENTS_TABLE } from '../lib/clickhouse-events-table.js'
import {
  fieldsForDashboardDisplay,
  normalizeLeadFields,
  pickLeadEmail,
  pickLeadZip,
  pickTrustedFormUrl,
} from '../lib/lead-fields.js'
import { LEAD_FRAUD_MODEL_VERSION } from '../lib/lead-fraud/constants.js'
import {
  decryptJsonBlob,
  FI_EVENT_NAME,
  OPAQUE_PROP_KEY,
} from '../lib/field-blob.js'
import { detectClipboardFromFiPayload } from '../lib/fi-clipboard.js'
import {
  extractFieldsFromFiPayload,
  mergeFieldMaps,
} from '../lib/fi-field-extract.js'
import {
  extractRawFieldMap,
  type LeadSessionSignalRow,
} from '../lib/lead-fraud/field-signals.js'
import { loadLeadSessionSignals } from '../lib/lead-fraud/load-sessions.js'
import { compareEnteredZipToIpGeo } from '../lib/lead-fraud/location-compare.js'
import { upsertLeadRiskBatch } from '../lib/lead-fraud/persist.js'
import {
  classifyLeadSessionRows,
  ensureSessionsFraudAssessments,
} from '../lib/lead-fraud/service.js'
import {
  resolveSessionEventWindow,
  sessionWindowParams,
  sessionWindowSql,
} from '../lib/lead-fraud/session-window.js'
import type { LeadFraudAssessment } from '../lib/lead-fraud/types.js'
import {
  getClickHouseClient,
  LEAD_CONTACT_KEYS_TABLE,
  LEAD_RISK_TABLE,
  shouldSkipClickHouse,
} from './clickhouse.service.js'
import {
  compareSessionRecencyDesc,
  newerTimestamp,
  selectReviewLeadsWithoutEvictingSeed,
} from './warehouse-review-leads.js'
import { and, eq, inArray } from 'drizzle-orm'
import {
  count,
  db,
  isNull,
  landingPages,
  users,
  workspaces,
} from '@workspace/database'

type CHJson<T> = { data: T[] }

export type WarehouseNameCount = {
  name: string
  count: number
}

export type WarehouseDomainCount = {
  domain: string
  count: number
  legit: number
  fraud: number
}

export type WarehouseShortcutCount = {
  name: string
  label: string
  sessions: number
  percent: number
}

export type WarehouseFraudLead = {
  workspaceId: string
  sessionId: string
  fingerprintId: string
  macId: string
  createdAt: string
  submittedAt: string | null
  zip: string
  geoZip: string
  email: string
  emailMasked: string
  firstName: string
  lastName: string
  utmSource: string
  firstObservedUtmSource: string
  attributionConfidence: string
  utmId: string
  trustedFormUrl: string
  trustedFormEvidenceTier: string
  formSubmitted: boolean
  fields: Record<string, string>
  fraud: LeadFraudAssessment
}

export type WarehouseShortcutLead = {
  workspaceId: string
  workspaceName: string
  lpPublicId: string
  sessionId: string
  tenantWorkspaceId: string
  fingerprintId: string
  macId: string
  createdAt: string
  submittedAt: string | null
  zip: string
  clientIp: string
  geoZip: string
  geoCountry: string
  geoCountryCode: string
  geoState: string
  geoCity: string
  locationComparison: string
  locationComparisonDetail: string
  networkClass: string
  networkAsn: number | null
  networkOrg: string
  networkEvidenceSource: string
  networkEvidenceAsOf: string
  email: string
  emailMasked: string
  firstName: string
  lastName: string
  utmSource: string
  firstObservedUtmSource: string
  attributionConfidence: string
  utmId: string
  trustedFormUrl: string
  trustedFormEvidenceTier: string
  formSubmitted: boolean
  usedCopy: boolean
  usedPaste: boolean
  fields: Record<string, string>
  fraud: LeadFraudAssessment | null
  relatedCount: number
}

function maskEmail(email: string): string {
  const trimmed = email.trim()
  const at = trimmed.indexOf('@')
  if (at <= 0) return trimmed ? '•••' : ''
  const local = trimmed.slice(0, at)
  const domain = trimmed.slice(at + 1)
  const visible = local.slice(0, Math.min(2, local.length))
  return `${visible}•••@${domain}`
}

export type WarehouseSummary = {
  totals: {
    events: number
    sessions: number
    visitors: number
    workspacesWithEvents: number
    formStarts: number
    formSubmits: number
    formSuccesses: number
    scoredLeads: number
    landingPages: number
    workspaces: number
    users: number
  }
  volume: {
    lastHour: number
    last24h: number
    last7d: number
  }
  risk: {
    legit: number
    fraud: number
    unscoredFormSubmits: number
    elevatedRisk: number
    lowerRisk: number
    insufficientData: number
  }
  quality: {
    submissions: number
    flagged: number
    incompleteAssessments: number
    pendingReviews: number
    relatedContactGroups: number
  }
  clicks: {
    total: number
    byName: WarehouseNameCount[]
  }
  shortcuts: {
    formSessions: number
    byName: WarehouseShortcutCount[]
  }
  eventsByName: WarehouseNameCount[]
  emailDomains: WarehouseDomainCount[]
  fraudReasons: WarehouseNameCount[]
  fraudLeads: WarehouseFraudLead[]
  shortcutLeads: WarehouseShortcutLead[]
  detectionHealth?: WarehouseDetectionHealth
  trafficQuality?: {
    visits: number
    nonSubmitVisits: number
    suspiciousVisits: number
    assessedVisits: number
    assessmentStatus: 'ok' | 'unavailable' | 'not_assessed'
  }
  generatedAt: string
}

export type WarehousePartnerScorecard = {
  partner: string
  submissions: number
  elevatedRisk: number
  incompleteAssessments: number
  reviewed: number
  unresolved: number
  wrongNumber: number
  neverRequested: number
  converted: number
  reviewedRate: number
  suspiciousVisitRate?: number
  visitCount?: number
}

export type WarehouseUtmSourceTrustRow = {
  utmSource: string
  trustScore: number | null
  leadsTotal: number
  leads7d: number
  leads30d: number
  mismatchTotal: number
  mismatch7d: number
  mismatch30d: number
  mismatchRate7d: number
  mismatchRate30d: number
  reputation: 'clean' | 'location_mismatch_cluster' | 'unknown'
}

export type WarehouseDetectionHealth = {
  sdkVersions: WarehouseNameCount[]
  eventsWithSdkVersion: number
  eventsMissingSdkVersion: number
  eventsMissingCapabilities: number
  integrityFindingEvents: number
  network: {
    source: string
    publicationDate: string
    expired: boolean
    parseStatus: string
    proxyListStatus: string
    hostingAsnStatus: string
    asnDbStatus: string
  }
  coverageLimits: string[]
}

export type WarehouseTrafficQualityRow = {
  workspaceId: string
  sessionId: string
  partner: string
  page: string
  sdkVersion: string
  formSubmitted: boolean
  suspicious: boolean
  coverage: string
  arrivedAt: string
}

export type WarehouseSessionEvidence = {
  sessionId: string
  workspaceId: string
  sdkVersion: string
  sdkCapabilities: string
  timeline: Array<{ eventName: string; createdAt: string; seq: number }>
  integrityFindings: unknown[]
  browserObs: unknown | null
  behaviorSummary: unknown | null
  attribution: {
    firstUtmSource: string
    submitUtmSource: string
    referrerOrigin: string
  }
  network: {
    networkClass: string
    asn: number
    org: string
    evidenceSource: string
    evidenceAsOf: string
  }
  location: {
    formZip: string
    geoZip: string
    geoCountry: string
    geoState: string
    geoCity: string
  }
}

const SHORTCUT_LEADS_LIMIT = 100
const ELEVATED_REVIEW_LIMIT = 100
const RELATED_REVIEW_LIMIT = 100
const FI_CLIPBOARD_SESSION_LIMIT = 4_000
const FI_CLIPBOARD_SCAN_LIMIT = 40_000
const WAREHOUSE_SUMMARY_CACHE_KEY = 'warehouse:summary:v12'
const WAREHOUSE_SUMMARY_CACHE_TTL_SEC = 120
const WAREHOUSE_SUMMARY_CACHE_STALE_SEC = 120
const WAREHOUSE_RESCORE_LOOKBACK_DAYS = 30
const WAREHOUSE_RESCORE_MIN_INTERVAL_MS = 10 * 60_000

type ShortcutSessionFlag = {
  workspaceId: string
  sessionId: string
  usedCopy: boolean
  usedPaste: boolean
  lastAt?: string
  fiFields?: Record<string, string>
}

const CLICK_EVENT_NAMES = [
  'button_click',
  'link_click',
  'heatmap_click',
  'call_click',
  'service_click',
] as const

const SHORTCUT_ROWS = [
  {
    name: 'form_shortcut_copy',
    label: 'Copy (Ctrl+C)',
  },
  {
    name: 'form_shortcut_paste',
    label: 'Paste (Ctrl+V)',
  },
] as const

function shortcutPercent(sessions: number, formSessions: number): number {
  if (formSessions <= 0 || sessions <= 0) return 0
  return Math.round((sessions / formSessions) * 1000) / 10
}

function n(value: unknown): number {
  const num = Number(value)
  return Number.isFinite(num) ? num : 0
}

function formatFingerprintId(fingerprint: string): string {
  const raw = fingerprint.trim()
  if (!raw) return ''
  if (raw.length <= 16) return raw
  return `${raw.slice(0, 8)}…${raw.slice(-4)}`
}

async function queryJson<T>(
  query: string,
  query_params?: Record<string, unknown>,
): Promise<T[]> {
  const ch = getClickHouseClient()
  const res = await ch.query({
    query,
    format: 'JSON',
    query_params,
  })
  return ((await res.json()) as CHJson<T>).data ?? []
}

async function loadPostgresTotals(): Promise<{
  landingPages: number
  workspaces: number
  users: number
}> {
  const [lpRow, wsRow, userRow] = await Promise.all([
    db
      .select({ total: count() })
      .from(landingPages)
      .where(isNull(landingPages.deletedAt)),
    db
      .select({ total: count() })
      .from(workspaces)
      .where(isNull(workspaces.deletedAt)),
    db.select({ total: count() }).from(users),
  ])
  return {
    landingPages: n(lpRow[0]?.total),
    workspaces: n(wsRow[0]?.total),
    users: n(userRow[0]?.total),
  }
}

type WarehouseLeadInsights = {
  risk: {
    legit: number
    fraud: number
    unscoredFormSubmits: number
    elevatedRisk: number
    lowerRisk: number
    insufficientData: number
  }
  quality: {
    submissions: number
    flagged: number
    incompleteAssessments: number
    pendingReviews: number
    relatedContactGroups: number
  }
  scoredLeads: number
  emailDomains: WarehouseDomainCount[]
  fraudReasons: WarehouseNameCount[]
  fraudLeads: WarehouseFraudLead[]
  shortcutLeads: WarehouseShortcutLead[]
  shortcutCopySessions: number
  shortcutPasteSessions: number
}

type SessionMeta = {
  createdAt: string
  submittedAt: string | null
  utmSource: string
  utmId: string
  sampleUrl: string
}

function pickQueryParam(url: string, keys: string[]): string {
  if (!url) return ''
  try {
    const parsed = new URL(url)
    for (const key of keys) {
      const value = (parsed.searchParams.get(key) || '').trim()
      if (value) return value.slice(0, 200)
    }
  } catch {
    /* ignore */
  }
  return ''
}

function isValidLeadTimestamp(value: string | null | undefined): boolean {
  if (!value) return false
  const trimmed = value.trim()
  if (!trimmed || trimmed.startsWith('1970-')) return false
  return !Number.isNaN(new Date(trimmed.replace(' ', 'T')).getTime())
}

async function loadSessionMetaByKey(
  sessionIds: string[],
): Promise<Map<string, SessionMeta>> {
  const out = new Map<string, SessionMeta>()
  const sids = [...new Set(sessionIds.map((s) => s.trim()).filter(Boolean))]
  if (sids.length === 0) return out

  const ch = getClickHouseClient()
  const res = await ch.query({
    format: 'JSON',
    query_params: { sids },
    query: `
      SELECT
        toString(workspace_id) AS workspace_id,
        session_id,
        max(created_at) AS last_at,
        maxIf(created_at, event_name IN ('form_submit', 'form_success', 'zip_submit')) AS submitted_at,
        anyIf(utm_source, utm_source != '') AS utm_source,
        anyIf(utm_id, utm_id != '') AS utm_id,
        anyIf(utm_s1, utm_s1 != '') AS utm_s1,
        argMaxIf(url, (length(url), created_at), url != '') AS sample_url
      FROM ${CLICKHOUSE_EVENTS_TABLE}
      WHERE session_id IN {sids:Array(String)}
      GROUP BY workspace_id, session_id
    `,
  })
  const rows =
    (
      (await res.json()) as CHJson<{
        workspace_id: string
        session_id: string
        last_at: string
        submitted_at: string
        utm_source: string
        utm_id: string
        utm_s1: string
        sample_url: string
      }>
    ).data ?? []

  for (const row of rows) {
    const wid = String(row.workspace_id || '').trim()
    const sid = String(row.session_id || '').trim()
    if (!wid || !sid) continue
    const sampleUrl = String(row.sample_url || '')
    out.set(`${wid}:${sid}`, {
      createdAt: String(row.last_at || ''),
      submittedAt: isValidLeadTimestamp(row.submitted_at)
        ? String(row.submitted_at).trim()
        : null,
      utmSource:
        String(row.utm_source || '').trim() ||
        String(row.utm_s1 || '').trim() ||
        pickQueryParam(sampleUrl, ['utm_source', 'sid', 's1']),
      utmId:
        String(row.utm_id || '').trim() ||
        pickQueryParam(sampleUrl, ['utm_id', 'tid', 'uid']),
      sampleUrl,
    })
  }
  return out
}

type LandingPageMeta = {
  projectName: string
  publicId: string
}

async function loadLandingPageMetaByIds(
  landingPageIds: string[],
): Promise<Map<string, LandingPageMeta>> {
  const ids = [
    ...new Set(landingPageIds.map((id) => id.trim()).filter(Boolean)),
  ]
  const out = new Map<string, LandingPageMeta>()
  if (ids.length === 0) return out

  try {
    const rows = await db
      .select({
        landingPageId: landingPages.id,
        publicId: landingPages.publicId,
        brandName: landingPages.brandName,
        workspaceName: workspaces.name,
      })
      .from(landingPages)
      .innerJoin(workspaces, eq(landingPages.workspaceId, workspaces.id))
      .where(
        and(inArray(landingPages.id, ids), isNull(landingPages.deletedAt)),
      )

    for (const row of rows) {
      const projectName = (row.brandName || row.workspaceName || '').trim()
      out.set(row.landingPageId, {
        projectName,
        publicId: (row.publicId || '').trim(),
      })
    }
  } catch (err) {
    console.error('[warehouse] landing page meta lookup failed', err)
  }
  return out
}

function mergeShortcutFlags(
  into: Map<string, ShortcutSessionFlag>,
  flag: ShortcutSessionFlag,
): void {
  const key = `${flag.workspaceId}:${flag.sessionId}`
  const existing = into.get(key)
  if (!existing) {
    into.set(key, { ...flag })
    return
  }
  existing.usedCopy = existing.usedCopy || flag.usedCopy
  existing.usedPaste = existing.usedPaste || flag.usedPaste
  existing.lastAt = newerTimestamp(existing.lastAt, flag.lastAt)
  if (flag.fiFields && Object.keys(flag.fiFields).length > 0) {
    existing.fiFields = mergeFieldMaps(existing.fiFields, flag.fiFields)
  }
}

async function loadFirstClassShortcutFlags(): Promise<ShortcutSessionFlag[]> {
  const rows = await queryJson<{
    workspace_id: string
    session_id: string
    used_copy: string | number | boolean
    used_paste: string | number | boolean
    last_at: string
  }>(`
    SELECT
      toString(workspace_id) AS workspace_id,
      session_id,
      max(event_name = 'form_shortcut_copy') AS used_copy,
      max(event_name = 'form_shortcut_paste') AS used_paste,
      toString(max(created_at)) AS last_at
    FROM ${CLICKHOUSE_EVENTS_TABLE}
    WHERE event_name IN ('form_shortcut_copy', 'form_shortcut_paste')
      AND session_id != ''
    GROUP BY workspace_id, session_id
    ORDER BY max(created_at) DESC
    LIMIT ${SHORTCUT_LEADS_LIMIT * 3}
  `)

  const out: ShortcutSessionFlag[] = []
  for (const row of rows) {
    const workspaceId = String(row.workspace_id || '').trim()
    const sessionId = String(row.session_id || '').trim()
    if (!workspaceId || !sessionId) continue
    out.push({
      workspaceId,
      sessionId,
      usedCopy: Boolean(Number(row.used_copy)),
      usedPaste: Boolean(Number(row.used_paste)),
      lastAt: String(row.last_at || '').trim() || undefined,
    })
  }
  return out
}


async function loadFiClipboardShortcutFlags(): Promise<ShortcutSessionFlag[]> {
  const ch = getClickHouseClient()
  const res = await ch.query({
    format: 'JSON',
    query_params: {
      lim: FI_CLIPBOARD_SCAN_LIMIT,
      sessionLim: FI_CLIPBOARD_SESSION_LIMIT,
      ev: FI_EVENT_NAME,
    },
    query: `
      WITH form_sessions AS (
        SELECT
          workspace_id,
          session_id
        FROM ${CLICKHOUSE_EVENTS_TABLE}
        WHERE event_name IN ('form_start', 'form_submit', 'form_success', 'zip_submit')
          AND session_id != ''
          AND created_at >= now() - INTERVAL 180 DAY
        GROUP BY workspace_id, session_id
        ORDER BY max(created_at) DESC
        LIMIT {sessionLim:UInt32}
      )
      SELECT
        toString(e.workspace_id) AS workspace_id,
        e.session_id AS session_id,
        e.properties AS properties,
        toString(e.created_at) AS created_at
      FROM ${CLICKHOUSE_EVENTS_TABLE} AS e
      INNER JOIN form_sessions AS f
        ON e.workspace_id = f.workspace_id
       AND e.session_id = f.session_id
      WHERE e.event_name = {ev:String}
        AND e.created_at >= now() - INTERVAL 180 DAY
      ORDER BY e.created_at DESC
      LIMIT {lim:UInt32}
    `,
  })
  const rows =
    (
      (await res.json()) as CHJson<{
        workspace_id: string
        session_id: string
        properties: string
        created_at: string
      }>
    ).data ?? []

  const byKey = new Map<string, ShortcutSessionFlag>()
  for (const row of rows) {
    const workspaceId = String(row.workspace_id || '').trim()
    const sessionId = String(row.session_id || '').trim()
    if (!workspaceId || !sessionId) continue
    try {
      const props = JSON.parse(row.properties || '{}') as Record<string, unknown>
      const blob = props[OPAQUE_PROP_KEY]
      if (typeof blob !== 'string' || !blob) continue
      const hit = detectClipboardFromFiPayload(decryptJsonBlob(blob))
      if (!hit.usedCopy && !hit.usedPaste) continue
      mergeShortcutFlags(byKey, {
        workspaceId,
        sessionId,
        usedCopy: hit.usedCopy,
        usedPaste: hit.usedPaste,
        lastAt: String(row.created_at || '').trim() || undefined,
      })
    } catch {
      /* skip undecryptable batch */
    }
  }
  return [...byKey.values()]
}

async function loadFiDerivedFieldsBySessions(
  flags: ShortcutSessionFlag[],
): Promise<Map<string, Record<string, string>>> {
  const out = new Map<string, Record<string, string>>()
  const sids = [
    ...new Set(flags.map((f) => f.sessionId.trim()).filter(Boolean)),
  ]
  if (sids.length === 0) return out

  const ch = getClickHouseClient()
  const res = await ch.query({
    format: 'JSON',
    query_params: {
      sids,
      ev: FI_EVENT_NAME,
      lim: Math.min(20_000, Math.max(500, sids.length * 40)),
    },
    query: `
      SELECT
        toString(workspace_id) AS workspace_id,
        session_id,
        properties
      FROM ${CLICKHOUSE_EVENTS_TABLE}
      WHERE event_name = {ev:String}
        AND session_id IN {sids:Array(String)}
        AND created_at >= now() - INTERVAL 180 DAY
      ORDER BY created_at ASC
      LIMIT {lim:UInt32}
    `,
  })
  const rows =
    (
      (await res.json()) as CHJson<{
        workspace_id: string
        session_id: string
        properties: string
      }>
    ).data ?? []

  for (const row of rows) {
    const workspaceId = String(row.workspace_id || '').trim()
    const sessionId = String(row.session_id || '').trim()
    if (!workspaceId || !sessionId) continue
    const key = `${workspaceId}:${sessionId}`
    try {
      const props = JSON.parse(row.properties || '{}') as Record<string, unknown>
      const blob = props[OPAQUE_PROP_KEY]
      if (typeof blob !== 'string' || !blob) continue
      const fields = extractFieldsFromFiPayload(decryptJsonBlob(blob))
      if (Object.keys(fields).length === 0) continue
      out.set(key, mergeFieldMaps(out.get(key), fields))
    } catch {
      /* skip */
    }
  }
  return out
}

async function loadShortcutSessionFlags(): Promise<{
  flags: ShortcutSessionFlag[]
  copySessions: number
  pasteSessions: number
}> {
  const [firstClass, fromFi] = await Promise.all([
    loadFirstClassShortcutFlags().catch((err) => {
      console.error('[warehouse] first-class shortcut sessions failed', err)
      return [] as ShortcutSessionFlag[]
    }),
    loadFiClipboardShortcutFlags().catch((err) => {
      console.error('[warehouse] FI clipboard scan failed', err)
      return [] as ShortcutSessionFlag[]
    }),
  ])

  const byKey = new Map<string, ShortcutSessionFlag>()
  for (const flag of [...fromFi, ...firstClass]) {
    mergeShortcutFlags(byKey, flag)
  }

  let flags = [...byKey.values()]
  if (flags.length > 0) {
    try {
      const fiFieldsByKey = await loadFiDerivedFieldsBySessions(flags)
      for (const flag of flags) {
        const key = `${flag.workspaceId}:${flag.sessionId}`
        const fiFields = fiFieldsByKey.get(key)
        if (fiFields && Object.keys(fiFields).length > 0) {
          flag.fiFields = mergeFieldMaps(flag.fiFields, fiFields)
        }
      }
    } catch (err) {
      console.error('[warehouse] FI field extract failed', err)
    }
  }

  let copySessions = 0
  let pasteSessions = 0
  for (const flag of byKey.values()) {
    if (flag.usedCopy) copySessions += 1
    if (flag.usedPaste) pasteSessions += 1
  }

  flags = [...byKey.values()].sort((a, b) => {
    const at = (a.lastAt || '').trim()
    const bt = (b.lastAt || '').trim()
    if (!at && bt) return 1
    if (at && !bt) return -1
    if (at !== bt) return bt.localeCompare(at)
    return a.sessionId.localeCompare(b.sessionId)
  })
  return { flags, copySessions, pasteSessions }
}

function leadRowFromSignal(
  row: LeadSessionSignalRow,
  meta: SessionMeta | undefined,
  fraud: LeadFraudAssessment | null,
  lpMeta: LandingPageMeta | undefined,
  fiFields?: Record<string, string>,
): Omit<WarehouseShortcutLead, 'usedCopy' | 'usedPaste'> {
  const rawFields = mergeFieldMaps(
    fiFields,
    extractRawFieldMap(row.props || '{}'),
  )
  const fields = normalizeLeadFields(rawFields)
  const email =
    pickLeadEmail(fields) ||
    (typeof fields.email === 'string' ? fields.email : '')
  const formZip = (pickLeadZip(fields) || '').trim()
  const geoZip = (row.geoZip || '').trim()
  const fingerprintId = formatFingerprintId(row.fingerprint || '')
  const trustedFormUrl = pickTrustedFormUrl(rawFields)
  const submitUtm = meta?.utmSource || row.utmSource || ''
  const firstUtm = row.firstObservedUtmSource || submitUtm
  let attributionConfidence = 'unknown'
  if (submitUtm || firstUtm) {
    if (!firstUtm || !submitUtm) attributionConfidence = 'submit_only'
    else if (submitUtm.toLowerCase() === firstUtm.toLowerCase()) {
      attributionConfidence = 'first_matches_submit'
    } else attributionConfidence = 'first_differs_from_submit'
  }
  const locationFinding = fraud?.findings.find((f) =>
    f.code.startsWith('location_'),
  )
  const locationComputed = compareEnteredZipToIpGeo({
    formZipEntered: formZip,
    ipCountry: row.geoCountry || '',
    ipCountryCode: row.geoCountryCode || '',
    ipStateCode: row.geoState || '',
    ipCity: row.geoCity || '',
    ipPostal: geoZip,
  })
  const locationComparison =
    locationFinding?.code ||
    (locationComputed.result === 'unavailable'
      ? 'location_comparison_unavailable'
      : `location_${locationComputed.result}`)
  const locationComparisonDetail =
    locationFinding?.detail || locationComputed.detail
  return {
    workspaceId: row.workspaceId,
    workspaceName: lpMeta?.projectName || '',
    lpPublicId: lpMeta?.publicId || '',
    sessionId: row.sessionId,
    tenantWorkspaceId: row.tenantWorkspaceId || '',
    fingerprintId,
    macId: fingerprintId,
    createdAt: meta?.createdAt || '',
    submittedAt: meta?.submittedAt ?? null,
    zip: formZip,
    clientIp: (row.clientIp || '').trim(),
    geoZip,
    geoCountry: row.geoCountry || '',
    geoCountryCode: row.geoCountryCode || '',
    geoState: row.geoState || '',
    geoCity: row.geoCity || '',
    locationComparison,
    locationComparisonDetail,
    networkClass: row.networkClass || 'unavailable',
    networkAsn: row.networkAsn && row.networkAsn > 0 ? row.networkAsn : null,
    networkOrg: row.networkOrg || '',
    networkEvidenceSource: row.networkEvidenceSource || '',
    networkEvidenceAsOf: row.networkEvidenceAsOf || '',
    email,
    emailMasked: maskEmail(email),
    firstName: (fields.first_name || '').trim(),
    lastName: (fields.last_name || '').trim(),
    utmSource: submitUtm,
    firstObservedUtmSource: firstUtm,
    attributionConfidence,
    utmId: meta?.utmId || '',
    trustedFormUrl,
    trustedFormEvidenceTier: trustedFormUrl ? 'url_present' : 'missing',
    formSubmitted: row.formSubmitted,
    fields: fieldsForDashboardDisplay(fields),
    fraud,
    relatedCount: 0,
  }
}

async function buildShortcutLeads(
  assessmentByKey: Map<string, LeadFraudAssessment>,
): Promise<{
  leads: WarehouseShortcutLead[]
  copySessions: number
  pasteSessions: number
}> {
  let discovery = {
    flags: [] as ShortcutSessionFlag[],
    copySessions: 0,
    pasteSessions: 0,
  }
  try {
    discovery = await loadShortcutSessionFlags()
  } catch (err) {
    console.error('[warehouse] shortcut sessions failed', err)
    return { leads: [], copySessions: 0, pasteSessions: 0 }
  }
  if (discovery.flags.length === 0) {
    return {
      leads: [],
      copySessions: discovery.copySessions,
      pasteSessions: discovery.pasteSessions,
    }
  }

  const sessionIds = discovery.flags.map((row) => row.sessionId)
  const landingPageIds = discovery.flags.map((row) => row.workspaceId)
  const [leadRows, metaByKey, lpMetaById] = await Promise.all([
    loadLeadSessionSignals({ sessionIds }),
    loadSessionMetaByKey(sessionIds).catch((err) => {
      console.error('[warehouse] shortcut lead meta failed', err)
      return new Map<string, SessionMeta>()
    }),
    loadLandingPageMetaByIds(landingPageIds),
    mergeLeadAssessments(assessmentByKey, discovery.flags),
  ])

  const leadByKey = new Map<string, LeadSessionSignalRow>()
  for (const row of leadRows) {
    leadByKey.set(`${row.workspaceId}:${row.sessionId}`, row)
  }

  const leads: WarehouseShortcutLead[] = []
  for (const flag of discovery.flags) {
    const key = `${flag.workspaceId}:${flag.sessionId}`
    const row = leadByKey.get(key)
    const meta = metaByKey.get(key)
    const lpMeta = lpMetaById.get(flag.workspaceId)
    if (row) {
      const base = leadRowFromSignal(
        row,
        meta,
        assessmentByKey.get(key) ?? null,
        lpMeta,
        flag.fiFields,
      )
      leads.push({
        ...base,
        usedCopy: flag.usedCopy,
        usedPaste: flag.usedPaste,
      })
    } else {
      const rawFields = mergeFieldMaps(flag.fiFields)
      const fields = normalizeLeadFields(rawFields)
      const email = pickLeadEmail(fields)
      const tf = pickTrustedFormUrl(rawFields)
      leads.push({
        workspaceId: flag.workspaceId,
        workspaceName: lpMeta?.projectName || '',
        lpPublicId: lpMeta?.publicId || '',
        sessionId: flag.sessionId,
        tenantWorkspaceId: '',
        fingerprintId: '',
        macId: '',
        createdAt: meta?.createdAt || '',
        submittedAt: meta?.submittedAt ?? null,
        zip: pickLeadZip(fields),
        clientIp: '',
        geoZip: '',
        geoCountry: '',
        geoCountryCode: '',
        geoState: '',
        geoCity: '',
        locationComparison: 'location_comparison_unavailable',
        locationComparisonDetail: '',
        networkClass: 'unavailable',
        networkAsn: null,
        networkOrg: '',
        networkEvidenceSource: '',
        networkEvidenceAsOf: '',
        email,
        emailMasked: maskEmail(email),
        firstName: (fields.first_name || '').trim(),
        lastName: (fields.last_name || '').trim(),
        utmSource: meta?.utmSource || '',
        firstObservedUtmSource: meta?.utmSource || '',
        attributionConfidence: meta?.utmSource ? 'submit_only' : 'unknown',
        utmId: meta?.utmId || '',
        trustedFormUrl: tf,
        trustedFormEvidenceTier: tf ? 'url_present' : 'missing',
        formSubmitted: Boolean(meta?.submittedAt),
        usedCopy: flag.usedCopy,
        usedPaste: flag.usedPaste,
        fields: fieldsForDashboardDisplay(fields),
        fraud: assessmentByKey.get(key) ?? null,
        relatedCount: 0,
      })
    }
    if (leads.length >= SHORTCUT_LEADS_LIMIT) break
  }

  leads.sort(compareSessionRecencyDesc)
  return {
    leads,
    copySessions: discovery.copySessions,
    pasteSessions: discovery.pasteSessions,
  }
}

async function loadElevatedRiskSessionRefs(
  limit: number,
): Promise<Array<{ workspaceId: string; sessionId: string }>> {
  const safeLimit = Math.max(
    1,
    Math.min(ELEVATED_REVIEW_LIMIT, Math.floor(limit)),
  )
  const ch = getClickHouseClient()
  try {
    const res = await ch.query({
      format: 'JSON',
      query_params: { mv: LEAD_FRAUD_MODEL_VERSION, lim: safeLimit },
      query: `
        SELECT
          toString(r.workspace_id) AS workspace_id,
          r.session_id AS session_id
        FROM ${LEAD_RISK_TABLE} AS r FINAL
        WHERE r.label = 'fraud'
          AND r.session_id != ''
          AND r.model_version = {mv:String}
          AND (r.coverage = '' OR r.coverage != 'insufficient')
        ORDER BY r.scored_at DESC
        LIMIT {lim:UInt32}
      `,
    })
    const rows =
      (
        (await res.json()) as CHJson<{
          workspace_id: string
          session_id: string
        }>
      ).data ?? []
    const out: Array<{ workspaceId: string; sessionId: string }> = []
    for (const row of rows) {
      const workspaceId = String(row.workspace_id || '').trim()
      const sessionId = String(row.session_id || '').trim()
      if (!workspaceId || !sessionId) continue
      out.push({ workspaceId, sessionId })
    }
    return out
  } catch (err) {
    console.error('[warehouse] elevated-risk session load failed', err)
    return []
  }
}

async function loadRelatedSessionRefs(
  limit: number,
): Promise<Array<{ workspaceId: string; sessionId: string }>> {
  const safeLimit = Math.max(
    1,
    Math.min(RELATED_REVIEW_LIMIT, Math.floor(limit)),
  )
  const ch = getClickHouseClient()
  try {
    const res = await ch.query({
      format: 'JSON',
      query_params: { lim: safeLimit },
      query: `
        SELECT
          k.landing_page_id AS workspace_id,
          k.session_id AS session_id
        FROM ${LEAD_CONTACT_KEYS_TABLE} AS k FINAL
        INNER JOIN (
          SELECT
            g.tenant_workspace_id AS tenant_workspace_id,
            g.key_type AS key_type,
            g.key_hash AS key_hash
          FROM ${LEAD_CONTACT_KEYS_TABLE} AS g FINAL
          WHERE g.tenant_workspace_id != ''
            AND g.key_hash != ''
            AND g.session_id != ''
          GROUP BY g.tenant_workspace_id, g.key_type, g.key_hash
          HAVING uniqExact(g.session_id) >= 2
        ) AS groups
          ON k.tenant_workspace_id = groups.tenant_workspace_id
         AND k.key_type = groups.key_type
         AND k.key_hash = groups.key_hash
        WHERE k.landing_page_id != ''
          AND k.session_id != ''
        GROUP BY k.landing_page_id, k.session_id
        ORDER BY max(k.submitted_at) DESC
        LIMIT {lim:UInt32}
      `,
    })
    const rows =
      (
        (await res.json()) as CHJson<{
          workspace_id: string
          session_id: string
        }>
      ).data ?? []
    const out: Array<{ workspaceId: string; sessionId: string }> = []
    for (const row of rows) {
      const workspaceId = String(row.workspace_id || '').trim()
      const sessionId = String(row.session_id || '').trim()
      if (!workspaceId || !sessionId) continue
      out.push({ workspaceId, sessionId })
    }
    return out
  } catch (err) {
    console.error('[warehouse] related-session load failed', err)
    return []
  }
}

async function loadRelatedCountBySession(
  sessions: Array<{ workspaceId: string; sessionId: string }>,
): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  const unique = new Map<string, { workspaceId: string; sessionId: string }>()
  for (const s of sessions) {
    const workspaceId = s.workspaceId.trim()
    const sessionId = s.sessionId.trim()
    if (!workspaceId || !sessionId) continue
    unique.set(`${workspaceId}:${sessionId}`, { workspaceId, sessionId })
  }
  if (unique.size === 0) return out

  const lpids = [...new Set([...unique.values()].map((s) => s.workspaceId))]
  const sids = [...new Set([...unique.values()].map((s) => s.sessionId))]
  const ch = getClickHouseClient()
  try {
    const res = await ch.query({
      format: 'JSON',
      query_params: { lpids, sids },
      query: `
        SELECT
          seed.landing_page_id AS workspace_id,
          seed.session_id AS session_id,
          uniqExact(peer.session_id) AS related_count
        FROM ${LEAD_CONTACT_KEYS_TABLE} AS seed FINAL
        INNER JOIN ${LEAD_CONTACT_KEYS_TABLE} AS peer FINAL
          ON seed.tenant_workspace_id = peer.tenant_workspace_id
         AND seed.key_type = peer.key_type
         AND seed.key_hash = peer.key_hash
         AND peer.session_id != seed.session_id
        WHERE seed.landing_page_id IN {lpids:Array(String)}
          AND seed.session_id IN {sids:Array(String)}
          AND seed.key_hash != ''
        GROUP BY seed.landing_page_id, seed.session_id
      `,
    })
    const rows =
      (
        (await res.json()) as CHJson<{
          workspace_id: string
          session_id: string
          related_count: string | number
        }>
      ).data ?? []
    for (const row of rows) {
      const key = `${row.workspace_id}:${row.session_id}`
      if (!unique.has(key)) continue
      out.set(key, Number(row.related_count) || 0)
    }
  } catch (err) {
    console.error('[warehouse] related-count load failed', err)
  }
  return out
}

async function expandReviewLeads(
  seed: WarehouseShortcutLead[],
  assessmentByKey: Map<string, LeadFraudAssessment>,
): Promise<WarehouseShortcutLead[]> {
  const byKey = new Map<string, WarehouseShortcutLead>()
  for (const lead of seed) {
    byKey.set(`${lead.workspaceId}:${lead.sessionId}`, lead)
  }

  const [elevatedRefs, relatedRefs] = await Promise.all([
    loadElevatedRiskSessionRefs(ELEVATED_REVIEW_LIMIT),
    loadRelatedSessionRefs(RELATED_REVIEW_LIMIT),
  ])

  const elevatedMissing: Array<{ workspaceId: string; sessionId: string }> = []
  for (const ref of elevatedRefs) {
    const key = `${ref.workspaceId}:${ref.sessionId}`
    if (byKey.has(key)) continue
    elevatedMissing.push(ref)
    if (elevatedMissing.length >= ELEVATED_REVIEW_LIMIT) break
  }

  const relatedMissing: Array<{ workspaceId: string; sessionId: string }> = []
  const elevatedMissingKeys = new Set(
    elevatedMissing.map((ref) => `${ref.workspaceId}:${ref.sessionId}`),
  )
  for (const ref of relatedRefs) {
    const key = `${ref.workspaceId}:${ref.sessionId}`
    if (byKey.has(key) || elevatedMissingKeys.has(key)) continue
    relatedMissing.push(ref)
    if (relatedMissing.length >= RELATED_REVIEW_LIMIT) break
  }

  const missing = [...elevatedMissing, ...relatedMissing]
  if (missing.length > 0) {
    const sessionIds = missing.map((m) => m.sessionId)
    const landingPageIds = missing.map((m) => m.workspaceId)
    const [leadRows, metaByKey, lpMetaById] = await Promise.all([
      loadLeadSessionSignals({ sessionIds }),
      loadSessionMetaByKey(sessionIds).catch((err) => {
        console.error('[warehouse] review lead meta failed', err)
        return new Map<string, SessionMeta>()
      }),
      loadLandingPageMetaByIds(landingPageIds),
      mergeLeadAssessments(assessmentByKey, missing),
    ])
    const signalByKey = new Map<string, LeadSessionSignalRow>()
    for (const row of leadRows) {
      signalByKey.set(`${row.workspaceId}:${row.sessionId}`, row)
    }
    for (const ref of missing) {
      const key = `${ref.workspaceId}:${ref.sessionId}`
      if (byKey.has(key)) continue
      const row = signalByKey.get(key)
      if (!row) continue
      const base = leadRowFromSignal(
        row,
        metaByKey.get(key),
        assessmentByKey.get(key) ?? null,
        lpMetaById.get(ref.workspaceId),
      )
      byKey.set(key, {
        ...base,
        usedCopy: false,
        usedPaste: false,
      })
    }
  }

  const relatedByKey = await loadRelatedCountBySession(
    [...byKey.values()].map((lead) => ({
      workspaceId: lead.workspaceId,
      sessionId: lead.sessionId,
    })),
  )
  for (const lead of byKey.values()) {
    lead.relatedCount =
      relatedByKey.get(`${lead.workspaceId}:${lead.sessionId}`) ?? 0
  }

  const seedKeys = new Set(
    seed.map((lead) => `${lead.workspaceId}:${lead.sessionId}`),
  )
  const seedLeads = [...byKey.values()].filter((lead) =>
    seedKeys.has(`${lead.workspaceId}:${lead.sessionId}`),
  )
  const extras = [...byKey.values()].filter(
    (lead) => !seedKeys.has(`${lead.workspaceId}:${lead.sessionId}`),
  )
  return selectReviewLeadsWithoutEvictingSeed(seedLeads, extras)
}

type LeadRiskParsed = {
  label: 'legit' | 'fraud'
  modelVersion: string
  assessment: LeadFraudAssessment
}

function parseLeadRiskRow(row: {
  label: string
  model_version: string
  score: string | number
  features_json: string
  reasons: unknown
}): LeadRiskParsed {
  const label: 'legit' | 'fraud' = row.label === 'legit' ? 'legit' : 'fraud'
  let coverage: LeadFraudAssessment['coverage'] = 'partial'
  let findings: LeadFraudAssessment['findings'] = []
  try {
    const parsed = JSON.parse(row.features_json || '{}') as {
      coverage?: unknown
      findings?: unknown
    }
    if (
      parsed.coverage === 'sufficient' ||
      parsed.coverage === 'partial' ||
      parsed.coverage === 'insufficient'
    ) {
      coverage = parsed.coverage
    }
    if (Array.isArray(parsed.findings)) {
      findings = parsed.findings.filter(
        (f): f is { code: string; detail: string } =>
          Boolean(
            f &&
              typeof f === 'object' &&
              typeof (f as { code?: unknown }).code === 'string' &&
              typeof (f as { detail?: unknown }).detail === 'string',
          ),
      )
    }
  } catch {
    /* ignore */
  }
  const scoreAvailable = coverage !== 'insufficient'
  const modelVersion = String(row.model_version || '')
  return {
    label,
    modelVersion,
    assessment: {
      score: scoreAvailable ? n(row.score) : null,
      scoreAvailable,
      label,
      effectiveLabel: label,
      coverage,
      findings,
      reasons: parseReasonsJson(row.reasons),
      modelVersion,
    },
  }
}

async function mergeLeadAssessments(
  target: Map<string, LeadFraudAssessment>,
  refs: Array<{ workspaceId: string; sessionId: string }>,
): Promise<void> {
  const wanted = new Set<string>()
  for (const ref of refs) {
    const key = `${ref.workspaceId}:${ref.sessionId}`
    if (!target.has(key)) wanted.add(key)
  }
  if (wanted.size === 0) return
  try {
    const ch = getClickHouseClient()
    const res = await ch.query({
      format: 'JSON',
      query_params: { ...sessionPairParams(refs), mv: LEAD_FRAUD_MODEL_VERSION },
      query: `
        SELECT
          toString(workspace_id) AS wid,
          session_id,
          score,
          label,
          model_version,
          features_json,
          reasons
        FROM ${LEAD_RISK_TABLE} FINAL
        WHERE workspace_id IN {wids:Array(UUID)}
          AND session_id IN {sids:Array(String)}
          AND model_version = {mv:String}
      `,
    })
    const rows = (
      (await res.json()) as CHJson<{
        wid: string
        session_id: string
        score: string | number
        label: string
        model_version: string
        features_json: string
        reasons: unknown
      }>
    ).data ?? []
    for (const row of rows) {
      const key = `${row.wid}:${row.session_id}`
      if (!wanted.has(key)) continue
      target.set(key, parseLeadRiskRow(row).assessment)
    }
  } catch (err) {
    console.error('[warehouse] lead assessments lookup failed', err)
  }
}

function sessionPairParams(
  refs: Array<{ workspaceId: string; sessionId: string }>,
): { wids: string[]; sids: string[] } {
  return {
    wids: [...new Set(refs.map((ref) => ref.workspaceId))],
    sids: [...new Set(refs.map((ref) => ref.sessionId))],
  }
}

async function loadScoredSessionKeys(
  refs: Array<{ workspaceId: string; sessionId: string }>,
): Promise<Set<string>> {
  const out = new Set<string>()
  if (refs.length === 0) return out
  const ch = getClickHouseClient()
  const res = await ch.query({
    format: 'JSON',
    query_params: { ...sessionPairParams(refs), mv: LEAD_FRAUD_MODEL_VERSION },
    query: `
      SELECT toString(workspace_id) AS wid, session_id
      FROM ${LEAD_RISK_TABLE} FINAL
      WHERE workspace_id IN {wids:Array(UUID)}
        AND session_id IN {sids:Array(String)}
        AND model_version = {mv:String}
    `,
  })
  const rows = ((await res.json()) as CHJson<{ wid: string; session_id: string }>).data ?? []
  for (const row of rows) out.add(`${row.wid}:${row.session_id}`)
  return out
}

let rescoreInFlight = false
let lastRescoreStartedAt = 0

function scheduleWarehouseLeadRescore(): void {
  const now = Date.now()
  if (rescoreInFlight || now - lastRescoreStartedAt < WAREHOUSE_RESCORE_MIN_INTERVAL_MS) {
    return
  }
  rescoreInFlight = true
  lastRescoreStartedAt = now
  void (async () => {
    try {
      const leadRows = await loadLeadSessionSignals({
        lookbackDays: WAREHOUSE_RESCORE_LOOKBACK_DAYS,
      })
      if (leadRows.length === 0) return
      const scored = await loadScoredSessionKeys(leadRows)
      const needKeys = new Set<string>()
      for (const row of leadRows) {
        const key = `${row.workspaceId}:${row.sessionId}`
        if (!scored.has(key)) needKeys.add(key)
      }
      if (needKeys.size === 0) return
      const classified = await classifyLeadSessionRows(leadRows, { onlyKeys: needKeys })
      if (classified.toPersist.length > 0) {
        await upsertLeadRiskBatch(classified.toPersist)
      }
    } catch (err) {
      console.error('[warehouse] background lead rescore failed', err)
    } finally {
      rescoreInFlight = false
    }
  })()
}

function parseReasonsJson(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((r): r is string => typeof r === 'string' && r.trim() !== '')
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (r): r is string => typeof r === 'string' && r.trim() !== '',
        )
      }
    } catch {
      /* ignore */
    }
  }
  return []
}


async function loadWarehouseLeadInsights(): Promise<WarehouseLeadInsights> {
  const ch = getClickHouseClient()
  const mv = LEAD_FRAUD_MODEL_VERSION
  const coverageExpr = `if(JSONExtractString(features_json, 'coverage') IN ('sufficient', 'partial', 'insufficient'), JSONExtractString(features_json, 'coverage'), 'partial')`

  const [countRows, domainRows, reasonRows] = await Promise.all([
    (async () =>
      (
        (
          await ch.query({
            format: 'JSON',
            query_params: { mv },
            query: `
              SELECT
                countIf(label = 'legit' AND cov != 'insufficient') AS legit,
                countIf(label != 'legit' AND cov != 'insufficient') AS fraud,
                countIf(cov = 'insufficient') AS insufficient
              FROM (
                SELECT label, ${coverageExpr} AS cov
                FROM ${LEAD_RISK_TABLE} FINAL
                WHERE model_version = {mv:String}
              )
            `,
          })
        ).json() as Promise<CHJson<{ legit: string | number; fraud: string | number; insufficient: string | number }>>
      ).then((j) => j.data ?? []))(),
    (async () =>
      (
        (
          await ch.query({
            format: 'JSON',
            query_params: { mv },
            query: `
              SELECT
                domain,
                count() AS cnt,
                countIf(label = 'legit') AS legit,
                countIf(label != 'legit') AS fraud
              FROM (
                SELECT
                  label,
                  lowerUTF8(trim(JSONExtractString(features_json, 'email'))) AS email,
                  substring(email, position(email, '@') + 1) AS domain
                FROM ${LEAD_RISK_TABLE} FINAL
                WHERE model_version = {mv:String}
              )
              WHERE position(email, '@') > 0 AND domain != ''
              GROUP BY domain
              ORDER BY cnt DESC, domain ASC
              LIMIT 100
            `,
          })
        ).json() as Promise<CHJson<{ domain: string; cnt: string | number; legit: string | number; fraud: string | number }>>
      ).then((j) => j.data ?? []))(),
    (async () =>
      (
        (
          await ch.query({
            format: 'JSON',
            query_params: { mv },
            query: `
              SELECT reason, count() AS cnt
              FROM (
                SELECT trim(replaceRegexpOne(arrayJoin(reasons), '(?i)\\\\s*\\\\(-\\\\d+\\\\s*trust\\\\)\\\\s*$', '')) AS reason
                FROM ${LEAD_RISK_TABLE} FINAL
                WHERE model_version = {mv:String} AND label != 'legit'
              )
              WHERE reason != ''
              GROUP BY reason
              ORDER BY cnt DESC, reason ASC
              LIMIT 25
            `,
          })
        ).json() as Promise<CHJson<{ reason: string; cnt: string | number }>>
      ).then((j) => j.data ?? []))(),
  ])

  scheduleWarehouseLeadRescore()

  const legit = n(countRows[0]?.legit)
  const fraud = n(countRows[0]?.fraud)
  const insufficientData = n(countRows[0]?.insufficient)
  const elevatedRisk = fraud
  const lowerRisk = legit

  const emailDomains = domainRows.map((row) => ({
    domain: row.domain,
    count: n(row.cnt),
    legit: n(row.legit),
    fraud: n(row.fraud),
  }))

  const fraudReasons = reasonRows.map((row) => ({
    name: row.reason,
    count: n(row.cnt),
  }))

  const assessmentByKey = new Map<string, LeadFraudAssessment>()
  const shortcutDiscovery = await buildShortcutLeads(assessmentByKey)
  const reviewLeads = await expandReviewLeads(
    shortcutDiscovery.leads,
    assessmentByKey,
  )
  const missingByWorkspace = new Map<string, string[]>()
  for (const lead of reviewLeads) {
    if (lead.fraud) continue
    const list = missingByWorkspace.get(lead.workspaceId) ?? []
    list.push(lead.sessionId)
    missingByWorkspace.set(lead.workspaceId, list)
  }
  for (const [workspaceId, sessionIds] of missingByWorkspace) {
    try {
      const scored = await ensureSessionsFraudAssessments({
        workspaceId,
        sessionIds,
        concurrency: 4,
      })
      for (const lead of reviewLeads) {
        if (lead.workspaceId !== workspaceId || lead.fraud) continue
        const assessment = scored.get(lead.sessionId)
        if (assessment) {
          lead.fraud = assessment
          assessmentByKey.set(
            `${lead.workspaceId}:${lead.sessionId}`,
            assessment,
          )
        }
      }
    } catch (err) {
      console.error(
        '[warehouse] review lead scoring failed',
        workspaceId,
        err,
      )
    }
  }
  let pendingReviews = 0
  try {
    const { countPendingReviews } = await import(
      '../lib/lead-fraud/lead-review.js'
    )
    pendingReviews = (await countPendingReviews()).pending
  } catch {
    pendingReviews = 0
  }
  let loadedElevated = 0
  let loadedIncomplete = 0
  let loadedRelated = 0
  for (const lead of reviewLeads) {
    const fraud = lead.fraud
    if (
      fraud?.scoreAvailable &&
      (fraud.effectiveLabel === 'fraud' || fraud.label === 'fraud')
    ) {
      loadedElevated += 1
    }
    if (fraud?.coverage === 'insufficient' || fraud == null) {
      loadedIncomplete += 1
    }
    if (lead.relatedCount > 0) {
      loadedRelated += 1
    }
  }

  return {
    risk: {
      legit,
      fraud,
      unscoredFormSubmits: 0,
      elevatedRisk,
      lowerRisk,
      insufficientData,
    },
    quality: {
      submissions: reviewLeads.length,
      flagged: loadedElevated,
      incompleteAssessments: loadedIncomplete,
      pendingReviews,
      relatedContactGroups: loadedRelated,
    },
    scoredLeads: legit + fraud + insufficientData,
    emailDomains,
    fraudReasons,
    fraudLeads: [],
    shortcutLeads: reviewLeads,
    shortcutCopySessions: shortcutDiscovery.copySessions,
    shortcutPasteSessions: shortcutDiscovery.pasteSessions,
  }
}

function emptySummary(generatedAt: string): WarehouseSummary {
  return {
    totals: {
      events: 0,
      sessions: 0,
      visitors: 0,
      workspacesWithEvents: 0,
      formStarts: 0,
      formSubmits: 0,
      formSuccesses: 0,
      scoredLeads: 0,
      landingPages: 0,
      workspaces: 0,
      users: 0,
    },
    volume: { lastHour: 0, last24h: 0, last7d: 0 },
    risk: {
      legit: 0,
      fraud: 0,
      unscoredFormSubmits: 0,
      elevatedRisk: 0,
      lowerRisk: 0,
      insufficientData: 0,
    },
    quality: {
      submissions: 0,
      flagged: 0,
      incompleteAssessments: 0,
      pendingReviews: 0,
      relatedContactGroups: 0,
    },
    clicks: { total: 0, byName: [] },
    shortcuts: {
      formSessions: 0,
      byName: SHORTCUT_ROWS.map((row) => ({
        name: row.name,
        label: row.label,
        sessions: 0,
        percent: 0,
      })),
    },
    eventsByName: [],
    emailDomains: [],
    fraudReasons: [],
    fraudLeads: [],
    shortcutLeads: [],
    detectionHealth: emptyDetectionHealth(),
    trafficQuality: {
      visits: 0,
      nonSubmitVisits: 0,
      suspiciousVisits: 0,
      assessedVisits: 0,
      assessmentStatus: 'not_assessed',
    },
    generatedAt,
  }
}

function emptyDetectionHealth(): WarehouseDetectionHealth {
  return {
    sdkVersions: [],
    eventsWithSdkVersion: 0,
    eventsMissingSdkVersion: 0,
    eventsMissingCapabilities: 0,
    integrityFindingEvents: 0,
    network: {
      source: '',
      publicationDate: '',
      expired: true,
      parseStatus: 'missing',
      proxyListStatus: 'missing',
      hostingAsnStatus: 'missing',
      asnDbStatus: 'missing',
    },
    coverageLimits: [
      'Upstream publisher ads stacking or hidden inventory',
      'Spoofed publisher inventory in ad auctions',
      'Complete cross-site cookie manipulation or redirect chains',
      'Mobile click injection, install farms, or app-store fraud',
      'Connected-TV impressions',
      'Phone possession or genuine callback intent',
    ],
  }
}

async function loadDetectionHealth(): Promise<WarehouseDetectionHealth> {
  const health = emptyDetectionHealth()
  try {
    const { getNetworkDatasetHealth } = await import(
      './network-classify.service.js'
    )
    const net = getNetworkDatasetHealth()
    health.network = {
      source: net.source,
      publicationDate: net.publicationDate,
      expired: net.expired,
      parseStatus: net.parseStatus,
      proxyListStatus: net.proxyListStatus,
      hostingAsnStatus: net.hostingAsnStatus,
      asnDbStatus: net.asnDbStatus,
    }
  } catch {
    /* keep defaults */
  }
  if (shouldSkipClickHouse()) return health
  try {
    const [versionRows, counts] = await Promise.all([
      queryJson<{ sdk_version: string; c: string | number }>(`
        SELECT if(sdk_version = '', '(missing)', sdk_version) AS sdk_version, count() AS c
        FROM ${CLICKHOUSE_EVENTS_TABLE}
        WHERE created_at >= now() - INTERVAL 7 DAY
        GROUP BY sdk_version
        ORDER BY c DESC
        LIMIT 20
      `),
      queryJson<{
        with_sdk: string | number
        missing_sdk: string | number
        missing_caps: string | number
        integrity_events: string | number
      }>(`
        SELECT
          countIf(sdk_version != '') AS with_sdk,
          countIf(sdk_version = '') AS missing_sdk,
          countIf(sdk_capabilities = '') AS missing_caps,
          countIf(integrity_json != '' AND integrity_json != '[]') AS integrity_events
        FROM ${CLICKHOUSE_EVENTS_TABLE}
        WHERE created_at >= now() - INTERVAL 7 DAY
      `),
    ])
    health.sdkVersions = versionRows.map((row) => ({
      name: row.sdk_version,
      count: n(row.c),
    }))
    const c0 = counts[0]
    health.eventsWithSdkVersion = n(c0?.with_sdk)
    health.eventsMissingSdkVersion = n(c0?.missing_sdk)
    health.eventsMissingCapabilities = n(c0?.missing_caps)
    health.integrityFindingEvents = n(c0?.integrity_events)
  } catch (err) {
    console.error('[warehouse] detection health failed', err)
  }
  return health
}

async function loadTrafficQualityTotals(): Promise<{
  visits: number
  nonSubmitVisits: number
  suspiciousVisits: number
  assessedVisits: number
  assessmentStatus: 'ok' | 'unavailable' | 'not_assessed'
}> {
  if (shouldSkipClickHouse()) {
    return {
      visits: 0,
      nonSubmitVisits: 0,
      suspiciousVisits: 0,
      assessedVisits: 0,
      assessmentStatus: 'unavailable',
    }
  }
  try {
    const rows = await queryJson<{
      visits: string | number
      non_submit: string | number
    }>(`
      SELECT
        uniqExact(session_id) AS visits,
        uniqExactIf(
          session_id,
          session_id NOT IN (
            SELECT DISTINCT session_id
            FROM ${CLICKHOUSE_EVENTS_TABLE}
            WHERE event_name IN ('form_submit', 'form_success', 'zip_submit')
              AND created_at >= now() - INTERVAL 7 DAY
          )
        ) AS non_submit
      FROM ${CLICKHOUSE_EVENTS_TABLE}
      WHERE created_at >= now() - INTERVAL 7 DAY
    `)

    let suspiciousVisits = 0
    let assessedVisits = 0
    let assessmentStatus: 'ok' | 'unavailable' | 'not_assessed' = 'not_assessed'
    try {
      const { VISIT_RISK_TABLE } = await import('./clickhouse.service.js')
      const visitRows = await queryJson<{
        suspicious: string | number
        assessed: string | number
      }>(`
        SELECT
          countIf(suspicious = 1) AS suspicious,
          count() AS assessed
        FROM ${VISIT_RISK_TABLE} FINAL
        WHERE scored_at >= now() - INTERVAL 7 DAY
      `)
      suspiciousVisits = n(visitRows[0]?.suspicious)
      assessedVisits = n(visitRows[0]?.assessed)
      assessmentStatus = assessedVisits > 0 ? 'ok' : 'not_assessed'
    } catch (err) {
      console.error('[warehouse] visit_risk totals unavailable', err)
      assessmentStatus = 'unavailable'
      suspiciousVisits = 0
      assessedVisits = 0
    }

    return {
      visits: n(rows[0]?.visits),
      nonSubmitVisits: n(rows[0]?.non_submit),
      suspiciousVisits,
      assessedVisits,
      assessmentStatus,
    }
  } catch (err) {
    console.error('[warehouse] traffic quality failed', err)
    return {
      visits: 0,
      nonSubmitVisits: 0,
      suspiciousVisits: 0,
      assessedVisits: 0,
      assessmentStatus: 'unavailable',
    }
  }
}

function emptyLeadInsights(): WarehouseLeadInsights {
  return {
    risk: {
      legit: 0,
      fraud: 0,
      unscoredFormSubmits: 0,
      elevatedRisk: 0,
      lowerRisk: 0,
      insufficientData: 0,
    },
    quality: {
      submissions: 0,
      flagged: 0,
      incompleteAssessments: 0,
      pendingReviews: 0,
      relatedContactGroups: 0,
    },
    scoredLeads: 0,
    emailDomains: [],
    fraudReasons: [],
    fraudLeads: [],
    shortcutLeads: [],
    shortcutCopySessions: 0,
    shortcutPasteSessions: 0,
  }
}

export async function getWarehouseSummary(): Promise<WarehouseSummary> {
  const generatedAt = new Date().toISOString()

  const cached = await readAnalyticsCache<WarehouseSummary>(
    WAREHOUSE_SUMMARY_CACHE_KEY,
  )
  if (cached) {
    return {
      ...cached,
      generatedAt: cached.generatedAt || generatedAt,
    }
  }

  if (shouldSkipClickHouse()) {
    const pg = await loadPostgresTotals().catch(() => ({
      landingPages: 0,
      workspaces: 0,
      users: 0,
    }))
    const empty = emptySummary(generatedAt)
    empty.totals.landingPages = pg.landingPages
    empty.totals.workspaces = pg.workspaces
    empty.totals.users = pg.users
    return empty
  }

  const clickList = CLICK_EVENT_NAMES.map((name) => `'${name}'`).join(', ')
  const clickSet = new Set<string>(CLICK_EVENT_NAMES)

  const [
    leadInsightsResult,
    inventoryResult,
    eventNameRows,
    pg,
    detectionHealth,
    trafficQuality,
  ] = await Promise.all([
      loadWarehouseLeadInsights().catch((err) => {
        console.error('[warehouse] lead insights failed', err)
        return emptyLeadInsights()
      }),
      queryJson<{
        events: string | number
        sessions: string | number
        visitors: string | number
        workspaces_with_events: string | number
        form_starts: string | number
        form_submits: string | number
        form_successes: string | number
        click_events: string | number
        last_hour: string | number
        last_24h: string | number
        last_7d: string | number
        form_sessions: string | number
      }>(`
      SELECT
        count() AS events,
        uniqExact(session_id) AS sessions,
        uniqExact(if(user_id = '', fingerprint, user_id)) AS visitors,
        uniqExact(workspace_id) AS workspaces_with_events,
        countIf(event_name = 'form_start') AS form_starts,
        countIf(event_name = 'form_submit') AS form_submits,
        countIf(event_name = 'form_success') AS form_successes,
        countIf(event_name IN (${clickList})) AS click_events,
        countIf(created_at >= now() - INTERVAL 1 HOUR) AS last_hour,
        countIf(created_at >= now() - INTERVAL 24 HOUR) AS last_24h,
        countIf(created_at >= now() - INTERVAL 7 DAY) AS last_7d,
        uniqExactIf(session_id, event_name = 'form_start') AS form_sessions
      FROM ${CLICKHOUSE_EVENTS_TABLE}
    `),
      queryJson<{
        event_name: string
        c: string | number
      }>(`
      SELECT
        event_name,
        count() AS c
      FROM ${CLICKHOUSE_EVENTS_TABLE}
      GROUP BY event_name
      ORDER BY c DESC
    `),
      loadPostgresTotals().catch(() => ({
        landingPages: 0,
        workspaces: 0,
        users: 0,
      })),
      loadDetectionHealth().catch(() => emptyDetectionHealth()),
      loadTrafficQualityTotals().catch(() => ({
        visits: 0,
        nonSubmitVisits: 0,
        suspiciousVisits: 0,
        assessedVisits: 0,
        assessmentStatus: 'unavailable' as const,
      })),
    ])

  const leadInsights = leadInsightsResult
  const inventory = inventoryResult[0]
  const formSessions = n(inventory?.form_sessions)
  const shortcutCounts: Record<string, number> = {
    form_shortcut_copy: leadInsights.shortcutCopySessions,
    form_shortcut_paste: leadInsights.shortcutPasteSessions,
  }
  const eventsByName = eventNameRows.map((row) => ({
    name: row.event_name || '(empty)',
    count: n(row.c),
  }))
  const clicksByName = eventsByName.filter((row) => clickSet.has(row.name))

  const summary: WarehouseSummary = {
    totals: {
      events: n(inventory?.events),
      sessions: n(inventory?.sessions),
      visitors: n(inventory?.visitors),
      workspacesWithEvents: n(inventory?.workspaces_with_events),
      formStarts: n(inventory?.form_starts),
      formSubmits: n(inventory?.form_submits),
      formSuccesses: n(inventory?.form_successes),
      scoredLeads: leadInsights.scoredLeads,
      landingPages: pg.landingPages,
      workspaces: pg.workspaces,
      users: pg.users,
    },
    volume: {
      lastHour: n(inventory?.last_hour),
      last24h: n(inventory?.last_24h),
      last7d: n(inventory?.last_7d),
    },
    risk: leadInsights.risk,
    quality: leadInsights.quality,
    clicks: {
      total: n(inventory?.click_events),
      byName: clicksByName,
    },
    shortcuts: {
      formSessions,
      byName: SHORTCUT_ROWS.map((row) => {
        const sessions = shortcutCounts[row.name] ?? 0
        return {
          name: row.name,
          label: row.label,
          sessions,
          percent: shortcutPercent(sessions, formSessions),
        }
      }),
    },
    eventsByName,
    emailDomains: leadInsights.emailDomains,
    fraudReasons: leadInsights.fraudReasons,
    fraudLeads: leadInsights.fraudLeads,
    shortcutLeads: leadInsights.shortcutLeads,
    detectionHealth,
    trafficQuality,
    generatedAt,
  }

  void writeAnalyticsCache(
    WAREHOUSE_SUMMARY_CACHE_KEY,
    summary,
    WAREHOUSE_SUMMARY_CACHE_TTL_SEC,
    WAREHOUSE_SUMMARY_CACHE_STALE_SEC,
  )
  return summary
}

export async function getWarehouseSessionEvidence(input: {
  workspaceId: string
  sessionId: string
  tenantWorkspaceId?: string
}): Promise<WarehouseSessionEvidence | null> {
  if (shouldSkipClickHouse()) return null
  const workspaceId = input.workspaceId.trim()
  const sessionId = input.sessionId.trim()
  const tenantWorkspaceId = input.tenantWorkspaceId?.trim() ?? ''
  if (!workspaceId || !sessionId) return null

  const window = await resolveSessionEventWindow({ workspaceId, sessionId })
  const events = await queryJson<{
    event_name: string
    created_at: string
    event_seq: string | number
    sdk_version: string
    sdk_capabilities: string
    integrity_json: string
    properties: string
    utm_source: string
    referrer: string
    network_class: string
    network_asn: string | number
    network_org: string
    network_evidence_source: string
    network_evidence_as_of: string
    form_zip_entered: string
    geo_zipcode: string
    country: string
    state: string
    city: string
    tenant_workspace_id: string
  }>(`
    SELECT
      event_name,
      created_at,
      event_seq,
      sdk_version,
      sdk_capabilities,
      integrity_json,
      properties,
      utm_source,
      referrer,
      network_class,
      network_asn,
      network_org,
      network_evidence_source,
      network_evidence_as_of,
      form_zip_entered,
      geo_zipcode,
      country,
      state,
      city,
      tenant_workspace_id
    FROM ${CLICKHOUSE_EVENTS_TABLE}
    WHERE workspace_id = {workspaceId:UUID}
      AND session_id = {sessionId:String}${sessionWindowSql(window)}
      AND (
        {tenantWorkspaceId:String} = ''
        OR tenant_workspace_id = {tenantWorkspaceId:String}
        OR tenant_workspace_id = ''
      )
    ORDER BY created_at ASC, event_seq ASC
    LIMIT 500
  `, { workspaceId, sessionId, tenantWorkspaceId, ...sessionWindowParams(window) })

  if (events.length === 0) return null

  let browserObs: unknown | null = null
  let behaviorSummary: unknown | null = null
  const integrityFindings: unknown[] = []
  let firstUtm = ''
  let submitUtm = ''
  let referrerOrigin = ''

  for (const row of events) {
    if (!firstUtm && row.utm_source) firstUtm = row.utm_source
    if (
      (row.event_name === 'form_submit' ||
        row.event_name === 'form_success' ||
        row.event_name === 'zip_submit') &&
      row.utm_source
    ) {
      submitUtm = row.utm_source
    }
    if (!referrerOrigin && row.referrer) {
      try {
        referrerOrigin = new URL(row.referrer).origin
      } catch {
        referrerOrigin = row.referrer.split('?')[0] ?? ''
      }
    }
    if (row.integrity_json && row.integrity_json !== '[]') {
      try {
        const parsed = JSON.parse(row.integrity_json)
        if (Array.isArray(parsed)) integrityFindings.push(...parsed)
      } catch {
        /* ignore */
      }
    }
    try {
      const props = JSON.parse(row.properties || '{}') as Record<string, unknown>
      if (row.event_name === 'sdk_connected' && props.browser_obs) {
        browserObs = props.browser_obs
      }
      if (row.event_name === 'behavior_summary') {
        behaviorSummary = props
      }
    } catch {
      /* ignore */
    }
  }

  const last = events[events.length - 1]!
  const allSequenced = events.every((e) => n(e.event_seq) > 0)
  const ordered = allSequenced
    ? [...events].sort((a, b) => n(a.event_seq) - n(b.event_seq))
    : events
  const uniqueIntegrityFindings: unknown[] = []
  const seenFindingCodes = new Set<string>()
  for (const finding of integrityFindings) {
    const code =
      finding &&
      typeof finding === 'object' &&
      'code' in finding &&
      typeof (finding as { code?: unknown }).code === 'string'
        ? (finding as { code: string }).code
        : ''
    const key = code || JSON.stringify(finding)
    if (seenFindingCodes.has(key)) continue
    seenFindingCodes.add(key)
    uniqueIntegrityFindings.push(finding)
  }

  return {
    sessionId,
    workspaceId,
    sdkVersion: last.sdk_version || events.find((e) => e.sdk_version)?.sdk_version || '',
    sdkCapabilities:
      last.sdk_capabilities ||
      events.find((e) => e.sdk_capabilities)?.sdk_capabilities ||
      '',
    timeline: ordered.map((e) => ({
      eventName: e.event_name,
      createdAt: e.created_at,
      seq: n(e.event_seq),
    })),
    integrityFindings: uniqueIntegrityFindings,
    browserObs,
    behaviorSummary,
    attribution: {
      firstUtmSource: firstUtm,
      submitUtmSource: submitUtm || firstUtm,
      referrerOrigin,
    },
    network: {
      networkClass: last.network_class || '',
      asn: n(last.network_asn),
      org: last.network_org || '',
      evidenceSource: last.network_evidence_source || '',
      evidenceAsOf: last.network_evidence_as_of || '',
    },
    location: {
      formZip: last.form_zip_entered || '',
      geoZip: last.geo_zipcode || '',
      geoCountry: last.country || '',
      geoState: last.state || '',
      geoCity: last.city || '',
    },
  }
}

export async function getWarehousePartnerScorecards(): Promise<
  WarehousePartnerScorecard[]
> {
  const ch = getClickHouseClient()
  try {
    const {
      LEAD_CONTACT_KEYS_TABLE: keysTable,
      LEAD_REVIEW_TABLE: reviewTable,
      LEAD_RISK_TABLE: riskTable,
    } = await import('./clickhouse.service.js')
    const res = await ch.query({
      format: 'JSON',
      query: `
        SELECT
          if(k.utm_source = '', '(none)', k.utm_source) AS partner,
          uniqExact((k.landing_page_id, k.session_id)) AS submissions,
          uniqExactIf(
            (k.landing_page_id, k.session_id),
            risk.label = 'fraud' AND risk.coverage != 'insufficient'
          ) AS elevated_risk,
          uniqExactIf(
            (k.landing_page_id, k.session_id),
            risk.coverage = 'insufficient'
          ) AS incomplete_assessments,
          uniqExactIf(
            (k.landing_page_id, k.session_id),
            r.review_status = 'reviewed'
          ) AS reviewed,
          uniqExactIf(
            (k.landing_page_id, k.session_id),
            r.session_id = '' OR r.review_status IN ('unreviewed', 'in_review')
          ) AS unresolved,
          uniqExactIf(
            (k.landing_page_id, k.session_id),
            r.call_outcome = 'wrong_number'
          ) AS wrong_number,
          uniqExactIf(
            (k.landing_page_id, k.session_id),
            r.call_outcome = 'never_requested'
          ) AS never_requested,
          uniqExactIf(
            (k.landing_page_id, k.session_id),
            r.call_outcome = 'converted'
          ) AS converted
        FROM ${keysTable} AS k FINAL
        LEFT JOIN ${reviewTable} AS r FINAL
          ON k.tenant_workspace_id = r.tenant_workspace_id
          AND k.session_id = r.session_id
        LEFT JOIN ${riskTable} AS risk FINAL
          ON k.landing_page_id = toString(risk.workspace_id)
          AND k.session_id = risk.session_id
        WHERE k.tenant_workspace_id != ''
        GROUP BY partner
        ORDER BY submissions DESC
        LIMIT 100
      `,
    })
    const rows =
      (
        (await res.json()) as CHJson<{
          partner: string
          submissions: string
          elevated_risk: string
          incomplete_assessments: string
          reviewed: string
          unresolved: string
          wrong_number: string
          never_requested: string
          converted: string
        }>
      ).data ?? []
    return rows.map((row) => {
      const submissions = n(row.submissions)
      const reviewed = n(row.reviewed)
      return {
        partner: row.partner,
        submissions,
        elevatedRisk: n(row.elevated_risk),
        incompleteAssessments: n(row.incomplete_assessments),
        reviewed,
        unresolved: n(row.unresolved),
        wrongNumber: n(row.wrong_number),
        neverRequested: n(row.never_requested),
        converted: n(row.converted),
        reviewedRate: submissions > 0 ? reviewed / submissions : 0,
      }
    })
  } catch (err) {
    console.error('[warehouse] partner scorecards failed', err)
    return []
  }
}

export async function getWarehouseUtmSourceTrust(): Promise<
  WarehouseUtmSourceTrustRow[]
> {
  const ch = getClickHouseClient()
  try {
    const { evaluateUtmSourceReputation } = await import(
      '../lib/lead-fraud/utm-source-reputation.js'
    )
    const {
      LEAD_CONTACT_KEYS_TABLE: keysTable,
      LEAD_RISK_TABLE: riskTable,
    } = await import('./clickhouse.service.js')
    const res = await ch.query({
      format: 'JSON',
      query: `
        SELECT
          if(k.utm_source = '', '(none)', k.utm_source) AS utm_source,
          uniqExact((k.landing_page_id, k.session_id)) AS leads_total,
          uniqExactIf(
            (k.landing_page_id, k.session_id),
            k.submitted_at >= now64(3, 'UTC') - INTERVAL 7 DAY
          ) AS leads_7d,
          uniqExactIf(
            (k.landing_page_id, k.session_id),
            k.submitted_at >= now64(3, 'UTC') - INTERVAL 30 DAY
          ) AS leads_30d,
          uniqExactIf(
            (k.landing_page_id, k.session_id),
            positionCaseInsensitive(risk.findings_json, 'location_inconsistency') > 0
          ) AS mismatch_total,
          uniqExactIf(
            (k.landing_page_id, k.session_id),
            k.submitted_at >= now64(3, 'UTC') - INTERVAL 7 DAY
              AND positionCaseInsensitive(risk.findings_json, 'location_inconsistency') > 0
          ) AS mismatch_7d,
          uniqExactIf(
            (k.landing_page_id, k.session_id),
            k.submitted_at >= now64(3, 'UTC') - INTERVAL 30 DAY
              AND positionCaseInsensitive(risk.findings_json, 'location_inconsistency') > 0
          ) AS mismatch_30d,
          avgIf(
            risk.score,
            risk.score IS NOT NULL AND risk.coverage != 'insufficient'
          ) AS avg_trust
        FROM ${keysTable} AS k FINAL
        LEFT JOIN ${riskTable} AS risk FINAL
          ON k.landing_page_id = toString(risk.workspace_id)
          AND k.session_id = risk.session_id
        WHERE k.tenant_workspace_id != ''
        GROUP BY utm_source
        HAVING leads_total >= 1
        ORDER BY leads_30d DESC, leads_total DESC
        LIMIT 200
      `,
    })
    const rows =
      (
        (await res.json()) as CHJson<{
          utm_source: string
          leads_total: string
          leads_7d: string
          leads_30d: string
          mismatch_total: string
          mismatch_7d: string
          mismatch_30d: string
          avg_trust: string | number | null
        }>
      ).data ?? []

    return rows.map((row) => {
      const leadsTotal = n(row.leads_total)
      const leads7d = n(row.leads_7d)
      const leads30d = n(row.leads_30d)
      const mismatchTotal = n(row.mismatch_total)
      const mismatch7d = n(row.mismatch_7d)
      const mismatch30d = n(row.mismatch_30d)
      const avgRaw =
        typeof row.avg_trust === 'number'
          ? row.avg_trust
          : Number(row.avg_trust)
      const trustScore =
        Number.isFinite(avgRaw) && avgRaw !== null ? Math.round(avgRaw) : null
      const rep = evaluateUtmSourceReputation({
        source: row.utm_source === '(none)' ? '' : row.utm_source,
        submitCount: leads30d,
        locationMismatchCount: mismatch30d,
      })
      return {
        utmSource: row.utm_source,
        trustScore,
        leadsTotal,
        leads7d,
        leads30d,
        mismatchTotal,
        mismatch7d,
        mismatch30d,
        mismatchRate7d: leads7d > 0 ? mismatch7d / leads7d : 0,
        mismatchRate30d: leads30d > 0 ? mismatch30d / leads30d : 0,
        reputation: rep.status,
      }
    })
  } catch (err) {
    console.error('[warehouse] utm source trust failed', err)
    return []
  }
}

export async function getWarehouseCalibrationSnapshot(): Promise<{
  sampleSize: number
  markedInvalid: number
  wrongNumber: number
  converted: number
  findingRates: Array<{ code: string; count: number; withInvalid: number }>
  note: string
}> {
  const ch = getClickHouseClient()
  const note =
    'Compare finding rates against reviewed outcomes before changing weights. Partner history is context — not individual guilt.'
  const empty = {
    sampleSize: 0,
    markedInvalid: 0,
    wrongNumber: 0,
    converted: 0,
    findingRates: [] as Array<{
      code: string
      count: number
      withInvalid: number
    }>,
    note,
  }
  try {
    const {
      LEAD_REVIEW_TABLE: reviewTable,
      LEAD_RISK_TABLE: riskTable,
    } = await import('./clickhouse.service.js')
    const summaryRes = await ch.query({
      format: 'JSON',
      query: `
        SELECT
          count() AS sample_size,
          countIf(decision = 'marked_invalid') AS marked_invalid,
          countIf(call_outcome = 'wrong_number') AS wrong_number,
          countIf(call_outcome = 'converted') AS converted
        FROM ${reviewTable} FINAL
        WHERE review_status = 'reviewed'
      `,
    })
    const summary = (
      (await summaryRes.json()) as CHJson<{
        sample_size: string
        marked_invalid: string
        wrong_number: string
        converted: string
      }>
    ).data?.[0]

    let findingRates: Array<{
      code: string
      count: number
      withInvalid: number
    }> = []
    try {
      const findingsRes = await ch.query({
        format: 'JSON',
        query: `
          SELECT
            code,
            count() AS cnt,
            countIf(decision = 'marked_invalid') AS with_invalid
          FROM (
            SELECT
              r.decision AS decision,
              JSONExtractString(f, 'code') AS code
            FROM ${reviewTable} AS r FINAL
            INNER JOIN ${riskTable} AS risk FINAL
              ON r.workspace_id = risk.workspace_id
              AND r.session_id = risk.session_id
            ARRAY JOIN JSONExtractArrayRaw(ifNull(nullIf(risk.findings_json, ''), '[]')) AS f
            WHERE r.review_status = 'reviewed'
          )
          WHERE code != ''
          GROUP BY code
          ORDER BY cnt DESC
          LIMIT 40
        `,
      })
      findingRates = (
        (
          (await findingsRes.json()) as CHJson<{
            code: string
            cnt: string
            with_invalid: string
          }>
        ).data ?? []
      ).map((row) => ({
        code: row.code,
        count: n(row.cnt),
        withInvalid: n(row.with_invalid),
      }))
    } catch {
      findingRates = []
    }

    return {
      sampleSize: n(summary?.sample_size),
      markedInvalid: n(summary?.marked_invalid),
      wrongNumber: n(summary?.wrong_number),
      converted: n(summary?.converted),
      findingRates,
      note,
    }
  } catch (err) {
    console.error('[warehouse] calibration snapshot failed', err)
    return empty
  }
}
