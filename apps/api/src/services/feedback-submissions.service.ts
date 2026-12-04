import {
  getClickHouseClient,
  noteClickHouseFailure,
  noteClickHouseSuccess,
  shouldSkipClickHouse,
} from './clickhouse.service.js'
import { CLICKHOUSE_EVENTS_TABLE } from '../lib/clickhouse-events-table.js'
import { extractRawFieldMap } from '../lib/lead-fraud/field-signals.js'
import {
  fieldsWithoutReserved,
  normalizeLeadFields,
  pickLeadEmail,
} from '../lib/lead-fields.js'

type CHJson<T> = { data: T[] }

export type FeedbackSubmissionItem = {
  submission_id: string
  email?: string | null
  external_user_id?: string | null
  message_id?: string | null
  form_version_id?: string | null
  answers: Record<string, unknown>
  submitted_at: string
}

export type ListFeedbackSubmissionsInput = {
  workspaceId: string
  since?: Date | null
  cursor?: string | null
  limit?: number
}

export type ListFeedbackSubmissionsResult = {
  items: FeedbackSubmissionItem[]
  next_cursor: string | null
}

type FeedbackEventRow = {
  event_id: string
  session_id: string
  user_id: string
  event_name: string
  properties: string
  created_at: string
}

type CursorPayload = {
  createdAt: string
  eventId: string
}

const DEFAULT_LIMIT = 100
const MAX_LIMIT = 200
const FETCH_MULTIPLIER = 3

function clampLimit(limit: number | undefined): number {
  if (!Number.isFinite(limit) || !limit || limit < 1) return DEFAULT_LIMIT
  return Math.min(MAX_LIMIT, Math.floor(limit))
}

function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(
    JSON.stringify({
      createdAt: payload.createdAt,
      eventId: payload.eventId,
    }),
    'utf8',
  ).toString('base64url')
}

export function decodeFeedbackCursor(
  raw: string | null | undefined,
): CursorPayload | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  try {
    const parsed = JSON.parse(
      Buffer.from(trimmed, 'base64url').toString('utf8'),
    ) as Partial<CursorPayload>
    if (
      typeof parsed.createdAt !== 'string' ||
      !parsed.createdAt.trim() ||
      typeof parsed.eventId !== 'string'
    ) {
      return null
    }
    const createdAt = new Date(parsed.createdAt)
    if (Number.isNaN(createdAt.getTime())) return null
    return {
      createdAt: createdAt.toISOString(),
      eventId: parsed.eventId,
    }
  } catch {
    return null
  }
}

function toSubmittedAt(raw: string): string {
  const date = new Date(raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`)
  if (Number.isNaN(date.getTime())) {
    return new Date(0).toISOString()
  }
  return date.toISOString()
}

function resolveSubmissionId(row: FeedbackEventRow): string {
  const eventId = String(row.event_id || '').trim()
  if (eventId) return eventId
  const sessionId = String(row.session_id || '').trim() || 'unknown'
  const at = toSubmittedAt(row.created_at)
  return `session:${sessionId}:${at}`
}

function pickFormVersionId(raw: Record<string, string>): string | null {
  for (const key of ['formId', 'form_id', 'form_version_id', 'formVersionId']) {
    const value = (raw[key] || '').trim()
    if (value) return value.slice(0, 200)
  }
  return null
}

export function mapFeedbackEventRow(
  row: FeedbackEventRow,
): FeedbackSubmissionItem | null {
  const rawFields = extractRawFieldMap(row.properties || '{}')
  const fields = normalizeLeadFields(rawFields)
  const email = pickLeadEmail(fields).trim() || null
  const externalUserId = String(row.user_id || '').trim() || null

  if (!email && !externalUserId) return null

  const answers: Record<string, unknown> = {
    ...fieldsWithoutReserved(fields),
  }
  if (email) answers.email = email
  for (const [key, value] of Object.entries(rawFields)) {
    if (/^zip|postal.?code$/i.test(key) && value.trim()) {
      answers.zip = value.trim().slice(0, 32)
      break
    }
  }

  return {
    submission_id: resolveSubmissionId(row),
    email,
    external_user_id: externalUserId,
    message_id: null,
    form_version_id: pickFormVersionId(rawFields),
    answers,
    submitted_at: toSubmittedAt(row.created_at),
  }
}

export function buildFeedbackEventsQuery(input: {
  since: Date | null
  cursor: CursorPayload | null
}): { query: string; params: Record<string, unknown> } {
  const params: Record<string, unknown> = {}
  const filters: string[] = [
    'tenant_workspace_id = {wid:String}',
    `event_name IN ('form_submit', 'form_success')`,
    `created_at >= now64(3, 'UTC') - toIntervalDay(180)`,
  ]

  if (input.since) {
    params.since = input.since.toISOString()
    filters.push(
      `created_at > parseDateTime64BestEffort({since:String}, 3, 'UTC')`,
    )
  }

  if (input.cursor) {
    params.cursor_at = input.cursor.createdAt
    params.cursor_id = input.cursor.eventId
    filters.push(`(
      created_at > parseDateTime64BestEffort({cursor_at:String}, 3, 'UTC')
      OR (
        created_at = parseDateTime64BestEffort({cursor_at:String}, 3, 'UTC')
        AND event_id > {cursor_id:String}
      )
    )`)
  }

  const query = `
      SELECT
        event_id,
        session_id,
        user_id,
        event_name,
        properties,
        toString(created_at) AS created_at_str
      FROM ${CLICKHOUSE_EVENTS_TABLE}
      WHERE ${filters.join('\n        AND ')}
      ORDER BY created_at ASC, event_id ASC
      LIMIT {lim:UInt32}
    `

  return { query, params }
}

async function queryFeedbackEvents(input: {
  workspaceId: string
  since: Date | null
  cursor: CursorPayload | null
  fetchLimit: number
}): Promise<FeedbackEventRow[]> {
  if (shouldSkipClickHouse()) return []

  const ch = getClickHouseClient()
  const built = buildFeedbackEventsQuery({
    since: input.since,
    cursor: input.cursor,
  })
  const params: Record<string, unknown> = {
    // API keys are scoped to the team workspace. In events_raw that is
    // tenant_workspace_id; workspace_id is the landing-page id.
    wid: input.workspaceId,
    lim: input.fetchLimit,
    ...built.params,
  }

  try {
    const res = await ch.query({
      format: 'JSON',
      query_params: params,
      query: built.query,
    })

    const rows =
      ((await res.json()) as CHJson<
        FeedbackEventRow & { created_at_str?: string }
      >).data ?? []
    noteClickHouseSuccess()
    return rows.map((row) => ({
      event_id: String(row.event_id ?? ''),
      session_id: String(row.session_id ?? ''),
      user_id: String(row.user_id ?? ''),
      event_name: String(row.event_name ?? ''),
      properties: String(row.properties ?? ''),
      created_at: String(row.created_at_str ?? row.created_at ?? ''),
    }))
  } catch (err) {
    noteClickHouseFailure()
    throw err
  }
}

export async function listFeedbackSubmissions(
  input: ListFeedbackSubmissionsInput,
): Promise<ListFeedbackSubmissionsResult> {
  const limit = clampLimit(input.limit)
  const since = input.since ?? null
  const cursor = decodeFeedbackCursor(input.cursor)

  const items: FeedbackSubmissionItem[] = []
  let nextCursor: string | null = null
  let pageCursor = cursor
  let guard = 0

  while (items.length < limit && guard < 5) {
    guard += 1
    const fetchLimit = Math.max(
      limit - items.length,
      Math.min(MAX_LIMIT, (limit - items.length) * FETCH_MULTIPLIER),
    )
    const rows = await queryFeedbackEvents({
      workspaceId: input.workspaceId,
      since,
      cursor: pageCursor,
      fetchLimit,
    })

    if (rows.length === 0) break

    for (const row of rows) {
      pageCursor = {
        createdAt: toSubmittedAt(row.created_at),
        eventId: String(row.event_id || ''),
      }
      const mapped = mapFeedbackEventRow(row)
      if (!mapped) continue
      items.push(mapped)
      if (items.length >= limit) {
        nextCursor = encodeCursor(pageCursor)
        break
      }
    }

    if (items.length >= limit) break
    if (rows.length < fetchLimit) break
    nextCursor = null
  }

  if (items.length >= limit && !nextCursor && pageCursor) {
    nextCursor = encodeCursor(pageCursor)
  }

  if (items.length < limit) {
    nextCursor = null
  }

  return { items, next_cursor: nextCursor }
}
