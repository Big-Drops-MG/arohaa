import type { FastifyInstance } from 'fastify'
import { WORKSPACE_API_KEY_SCOPE_DATA_EXPORT } from '@workspace/database'
import { resolveWorkspaceApiKey } from '../lib/workspace-api-key-auth.js'
import {
  decodeFeedbackCursor,
  listFeedbackSubmissions,
} from '../services/feedback-submissions.service.js'

type FeedbackSubmissionsQuery = {
  limit?: string
  since?: string
  cursor?: string
}

function parseLimit(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined
  const n = Number.parseInt(raw, 10)
  return Number.isFinite(n) ? n : undefined
}

function parseSince(raw: string | undefined): Date | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) return null
  return date
}

export async function feedbackSubmissionsRoutes(app: FastifyInstance) {
  app.get<{ Querystring: FeedbackSubmissionsQuery }>(
    '/v1/feedback-submissions',
    async (request, reply) => {
      const auth = await resolveWorkspaceApiKey(
        request.headers.authorization,
        WORKSPACE_API_KEY_SCOPE_DATA_EXPORT,
      )
      if (!auth) {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const sinceRaw = request.query.since?.trim()
      if (sinceRaw && !parseSince(sinceRaw)) {
        return reply.code(400).send({ error: 'Invalid since' })
      }

      const cursorRaw = request.query.cursor?.trim()
      if (cursorRaw && !decodeFeedbackCursor(cursorRaw)) {
        return reply.code(400).send({ error: 'Invalid cursor' })
      }

      try {
        const result = await listFeedbackSubmissions({
          workspaceId: auth.workspaceId,
          since: parseSince(sinceRaw),
          cursor: cursorRaw || null,
          limit: parseLimit(request.query.limit),
        })
        return reply.send(result)
      } catch (err) {
        request.log.error({ err }, 'feedback-submissions list failed')
        const detail =
          err instanceof Error
            ? err.message.replace(/\s+/g, ' ').slice(0, 240)
            : 'unknown'
        return reply.code(503).send({
          error: 'Feedback store unavailable',
          detail,
        })
      }
    },
  )
}
