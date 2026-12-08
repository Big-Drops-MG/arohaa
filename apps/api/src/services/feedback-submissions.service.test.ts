import { describe, expect, it } from 'vitest'
import {
  buildFeedbackEventsQuery,
  decodeFeedbackCursor,
  mapFeedbackEventRow,
} from './feedback-submissions.service.js'

describe('mapFeedbackEventRow', () => {
  it('maps email and answers from plaintext form fields', () => {
    const item = mapFeedbackEventRow({
      event_id: 'evt_1',
      session_id: 'sess_1',
      user_id: 'user_42',
      event_name: 'form_success',
      properties: JSON.stringify({
        email: 'ada@example.com',
        rating: 'good',
        formId: 'feedback-v2',
        zip: '78701',
      }),
      created_at: '2026-12-04T12:00:00.000Z',
    })

    expect(item).toEqual({
      submission_id: 'evt_1',
      email: 'ada@example.com',
      external_user_id: 'user_42',
      message_id: null,
      form_version_id: 'feedback-v2',
      answers: {
        rating: 'good',
        email: 'ada@example.com',
        zip: '78701',
      },
      submitted_at: '2026-12-04T12:00:00.000Z',
    })
  })

  it('includes real phone numbers in export answers', () => {
    const item = mapFeedbackEventRow({
      event_id: 'evt_phone',
      session_id: 'sess_phone',
      user_id: 'user_phone',
      event_name: 'form_success',
      properties: JSON.stringify({
        email: 'phone@example.com',
        phone: '5125550199',
        city: 'Austin',
      }),
      created_at: '2026-12-04T12:00:00.000Z',
    })

    expect(item?.answers).toMatchObject({
      email: 'phone@example.com',
      phone: '5125550199',
      city: 'Austin',
    })
  })

  it('falls back to session-based submission_id and user id only', () => {
    const item = mapFeedbackEventRow({
      event_id: '',
      session_id: 'sess_9',
      user_id: 'ext-9',
      event_name: 'form_submit',
      properties: JSON.stringify({ rating: 'ok' }),
      created_at: '2026-12-04 12:00:00.000',
    })

    expect(item?.submission_id).toBe(
      'session:sess_9:2026-12-04T12:00:00.000Z',
    )
    expect(item?.email).toBeNull()
    expect(item?.external_user_id).toBe('ext-9')
    expect(item?.answers).toMatchObject({ rating: 'ok' })
  })

  it('skips rows without email or external user id', () => {
    expect(
      mapFeedbackEventRow({
        event_id: 'evt_2',
        session_id: 'sess_2',
        user_id: '',
        event_name: 'form_submit',
        properties: JSON.stringify({ rating: 'bad' }),
        created_at: '2026-12-04T12:00:00.000Z',
      }),
    ).toBeNull()
  })
})

describe('buildFeedbackEventsQuery', () => {
  it('scopes by tenant_workspace_id and avoids created_at String alias clash', () => {
    const { query } = buildFeedbackEventsQuery({ since: null, cursor: null })
    expect(query).toContain('tenant_workspace_id = {wid:String}')
    expect(query).toContain('toString(created_at) AS created_at_str')
    expect(query).toContain('ORDER BY created_at ASC, event_id ASC')
    expect(query).not.toMatch(/toString\(created_at\)\s+AS created_at\b/)
    expect(query).not.toMatch(/(?<!tenant_)workspace_id\s*=/)
  })
})

describe('decodeFeedbackCursor', () => {
  it('round-trips cursor payloads', () => {
    const encoded = Buffer.from(
      JSON.stringify({
        createdAt: '2026-12-04T12:00:00.000Z',
        eventId: 'evt_1',
      }),
      'utf8',
    ).toString('base64url')

    expect(decodeFeedbackCursor(encoded)).toEqual({
      createdAt: '2026-12-04T12:00:00.000Z',
      eventId: 'evt_1',
    })
  })

  it('rejects garbage cursors', () => {
    expect(decodeFeedbackCursor('not-a-cursor')).toBeNull()
    expect(decodeFeedbackCursor('')).toBeNull()
  })
})
