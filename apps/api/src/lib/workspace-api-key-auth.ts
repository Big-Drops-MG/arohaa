import { and, eq, isNull } from 'drizzle-orm'
import {
  db,
  isWorkspaceApiKeyFormat,
  landingPages,
  verifyWorkspaceApiKeyHash,
  workspaceApiKeys,
} from '@workspace/database'

function parseBearerToken(
  authorization: string | string[] | undefined,
): string | null {
  const raw = Array.isArray(authorization) ? authorization[0] : authorization
  if (!raw?.startsWith('Bearer ')) return null
  const token = raw.slice('Bearer '.length).trim()
  return token || null
}

function keyHasScope(scopes: string[] | null | undefined, required: string): boolean {
  return (scopes ?? []).includes(required)
}

export type ResolvedWorkspaceApiKey = {
  keyId: string
  workspaceId: string
}

export async function resolveWorkspaceApiKey(
  authorization: string | string[] | undefined,
  requiredScope?: string,
): Promise<ResolvedWorkspaceApiKey | null> {
  const token = parseBearerToken(authorization)
  if (!token || !isWorkspaceApiKeyFormat(token)) return null

  const prefix = token.slice(0, 20)
  const rows = await db
    .select({
      id: workspaceApiKeys.id,
      workspaceId: workspaceApiKeys.workspaceId,
      keyHash: workspaceApiKeys.keyHash,
      scopes: workspaceApiKeys.scopes,
    })
    .from(workspaceApiKeys)
    .where(
      and(
        eq(workspaceApiKeys.keyPrefix, prefix),
        isNull(workspaceApiKeys.revokedAt),
      ),
    )

  for (const row of rows) {
    if (!verifyWorkspaceApiKeyHash(token, row.keyHash)) continue
    if (requiredScope && !keyHasScope(row.scopes, requiredScope)) continue

    await db
      .update(workspaceApiKeys)
      .set({ lastUsedAt: new Date() })
      .where(eq(workspaceApiKeys.id, row.id))

    return { keyId: row.id, workspaceId: row.workspaceId }
  }

  return null
}

export async function verifyWorkspaceApiKeyForWorkspace(
  authorization: string | string[] | undefined,
  workspaceId: string,
  requiredScope?: string,
): Promise<boolean> {
  const resolved = await resolveWorkspaceApiKey(authorization, requiredScope)
  return resolved?.workspaceId === workspaceId
}

export async function verifyWorkspaceApiKeyForLandingPage(
  authorization: string | string[] | undefined,
  landingPageId: string,
  requiredScope: string,
): Promise<boolean> {
  const landingPage = await db.query.landingPages.findFirst({
    where: eq(landingPages.id, landingPageId),
    columns: { workspaceId: true },
  })
  if (!landingPage) return false

  return verifyWorkspaceApiKeyForWorkspace(
    authorization,
    landingPage.workspaceId,
    requiredScope,
  )
}
