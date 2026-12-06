import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { nanoid } from 'nanoid'
import { readDatabase, updateDatabase } from './db.js'

const maximumImageBytes = 8 * 1024 * 1024 // equals to 8 mebibytes
const maximumModelBytes = 25 * 1024 * 1024 // 25 Mebibytes
const maximumScriptBytes = 64 * 1024 // 64 Kibibytes
const defaultDataDirectory = fileURLToPath(new URL('../data', import.meta.url))
const assetDirectory = join(resolve(process.env.GOLAST_DATA_DIR || defaultDataDirectory), 'ugc-assets')

class UGCError extends Error {
  constructor(statusCode, message) {
    super(message)
    this.statusCode = statusCode
  }
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function tokenMatches(token, expectedHash) {
  if (typeof token !== 'string' || typeof expectedHash !== 'string') return false
  const actual = Buffer.from(hashToken(token), 'hex')
  const expected = Buffer.from(expectedHash, 'hex')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

function assetResponse(item) {
  return {
    id: item.id,
    creatorId: item.creatorId,
    creator: item.creator,
    title: item.title,
    description: item.description,
    assetType: item.assetType,
    rigs: item.rigs,
    attachment: item.attachment ?? 'hat',
    dialect: item.dialect ?? null,
    mimeType: item.mimeType,
    size: item.size,
    sha256: item.sha256,
    status: item.status,
    createdAt: item.createdAt,
    reviewedAt: item.reviewedAt ?? null,
    assetUrl: `/api/catalog/items/${encodeURIComponent(item.id)}/asset`,
  }
}

function imageType(buffer) {
  const maxDimension = 8192
  const maxPixels = 16_777_216
  const dimensionsAreSafe = (width, height) => (
    Number.isInteger(width) && Number.isInteger(height)
    && width > 0 && height > 0
    && width <= maxDimension && height <= maxDimension
    && width * height <= maxPixels
  )

  if (buffer.length >= 33
    && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    && buffer.readUInt32BE(8) === 13
    && buffer.toString('ascii', 12, 16) === 'IHDR'
    && buffer.toString('ascii', buffer.length - 8, buffer.length - 4) === 'IEND'
    && dimensionsAreSafe(buffer.readUInt32BE(16), buffer.readUInt32BE(20))) {
    return { extension: '.png', mimeType: 'image/png' }
  }
  if (buffer.length >= 16
    && buffer[0] === 0xff && buffer[1] === 0xd8
    && buffer[buffer.length - 2] === 0xff && buffer[buffer.length - 1] === 0xd9) {
    let offset = 2
    while (offset + 4 < buffer.length) {
      if (buffer[offset] !== 0xff) break
      while (buffer[offset] === 0xff) offset += 1
      const marker = buffer[offset]
      offset += 1
      if (marker === 0xd9 || marker === 0xda) break
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue
      if (offset + 2 > buffer.length) break
      const segmentLength = buffer.readUInt16BE(offset)
      if (segmentLength < 2 || offset + segmentLength > buffer.length) break
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        if (segmentLength < 7) break
        const height = buffer.readUInt16BE(offset + 3)
        const width = buffer.readUInt16BE(offset + 5)
        if (dimensionsAreSafe(width, height)) return { extension: '.jpg', mimeType: 'image/jpeg' }
        break
      }
      offset += segmentLength
    }
  }
  if (buffer.length >= 12
    && buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.readUInt32LE(4) + 8 === buffer.length
    && buffer.toString('ascii', 8, 12) === 'WEBP'
    && buffer.length >= 30) {
    const chunkType = buffer.toString('ascii', 12, 16)
    let width
    let height
    if (chunkType === 'VP8X' && buffer.readUInt32LE(16) >= 10) {
      if (buffer[20] & 0x02) return null
      width = 1 + buffer.readUIntLE(24, 3)
      height = 1 + buffer.readUIntLE(27, 3)
    } else if (chunkType === 'VP8L' && buffer.readUInt32LE(16) >= 5 && buffer[20] === 0x2f) {
      width = 1 + (buffer[21] & 0x3f) + ((buffer[22] & 0x3f) << 8)
      height = 1 + ((buffer[22] >> 6) | ((buffer[23] & 0x0f) << 2) | (buffer[24] << 6))
    } else if (chunkType === 'VP8 ' && buffer.readUInt32LE(16) >= 10
      && buffer[23] === 0x9d && buffer[24] === 0x01 && buffer[25] === 0x2a) {
      width = buffer.readUInt16LE(26) & 0x3fff
      height = buffer.readUInt16LE(28) & 0x3fff
    }
    if (dimensionsAreSafe(width, height)) return { extension: '.webp', mimeType: 'image/webp' }
  }
  return null
}

function rejectExternalUris(value) {
  const pending = [value]
  while (pending.length) {
    const current = pending.pop()
    if (!current || typeof current !== 'object') continue
    for (const [key, child] of Object.entries(current)) {
      if (key === 'uri') throw new UGCError(400, 'GLB files must embed all resources and cannot reference external URLs.')
      if (child && typeof child === 'object') pending.push(child)
    }
  }
}

function validateGlb(buffer) {
  if (buffer.length < 20 || buffer.toString('ascii', 0, 4) !== 'glTF') {
    throw new UGCError(400, '3D uploads must be valid binary glTF (.glb) files.')
  }
  if (buffer.readUInt32LE(4) !== 2 || buffer.readUInt32LE(8) !== buffer.length) {
    throw new UGCError(400, 'Only correctly-sized glTF 2.0 binary assets are supported.')
  }

  const jsonChunkLength = buffer.readUInt32LE(12)
  const jsonChunkType = buffer.readUInt32LE(16)
  if (jsonChunkType !== 0x4e4f534a || jsonChunkLength > buffer.length - 20) {
    throw new UGCError(400, 'The GLB JSON chunk is invalid.')
  }

  let document
  try {
    document = JSON.parse(buffer.toString('utf8', 20, 20 + jsonChunkLength).trim())
  } catch {
    throw new UGCError(400, 'The GLB JSON chunk could not be parsed.')
  }
  if (document.asset?.version !== '2.0') {
    throw new UGCError(400, 'Only glTF 2.0 binary assets are supported.')
  }
  rejectExternalUris(document)

  const accessorCount = Array.isArray(document.accessors) ? document.accessors.length : 0
  const nodeCount = Array.isArray(document.nodes) ? document.nodes.length : 0
  const meshCount = Array.isArray(document.meshes) ? document.meshes.length : 0
  const vertexCount = (document.accessors ?? [])
    .filter((accessor) => accessor.type === 'VEC3')
    .reduce((sum, accessor) => sum + (Number(accessor.count) || 0), 0)
  if (accessorCount > 2000 || nodeCount > 2000 || meshCount > 500 || vertexCount > 1_000_000) {
    throw new UGCError(400, 'The GLB exceeds supported scene-complexity limits.')
  }
}

function validateAsset(buffer, filename, assetType, dialect) {
  const extension = extname(filename).toLowerCase()
  if (assetType === 'decal' || assetType === 'image') {
    if (buffer.length > maximumImageBytes) throw new UGCError(413, 'Image uploads are limited to 8 MiB.')
    const detected = imageType(buffer)
    if (!detected) throw new UGCError(400, 'Images must be PNG, JPEG, or WebP raster files.')
    return { ...detected, dialect: null }
  }

  if (assetType === 'model3d') {
    if (extension !== '.glb') throw new UGCError(400, '3D uploads must use the .glb format.')
    if (buffer.length > maximumModelBytes) throw new UGCError(413, '3D uploads are limited to 25 MiB.')
    validateGlb(buffer)
    return { extension: '.glb', mimeType: 'model/gltf-binary', dialect: null }
  }

  if (assetType === 'script') {
    const expectedExtension = dialect === 'lua55' ? '.lua' : '.luau'
    if (extension !== expectedExtension && !(dialect === 'luau' && extension === '.goa')) {
      throw new UGCError(400, 'Script extension must match the selected Goa dialect.')
    }
    if (buffer.length > maximumScriptBytes) throw new UGCError(413, 'Goa scripts are limited to 64 KiB.')
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(buffer)
    } catch {
      throw new UGCError(400, 'Goa scripts must be valid UTF-8 text.')
    }
    return { extension, mimeType: 'text/plain; charset=utf-8', dialect }
  }

  throw new UGCError(400, 'Asset type must be decal, image, model3d, or script.')
}

function parseMetadata(value) {
  let metadata
  try {
    metadata = JSON.parse(value)
  } catch {
    throw new UGCError(400, 'Asset metadata must be valid JSON.')
  }
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    throw new UGCError(400, 'Asset metadata must be an object.')
  }
  const {
    title,
    description = '',
    assetType,
    rigs = ['R6', 'R15'],
    dialect = 'luau',
    attachment = 'hat',
  } = metadata
  if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 80) {
    throw new UGCError(400, 'Asset title must be between 3 and 80 characters.')
  }
  if (typeof description !== 'string' || description.length > 1000) {
    throw new UGCError(400, 'Asset description must be no more than 1000 characters.')
  }
  if (!['decal', 'image', 'model3d', 'script'].includes(assetType)) {
    throw new UGCError(400, 'Asset type must be decal, image, model3d, or script.')
  }
  if (!Array.isArray(rigs) || rigs.length === 0 || rigs.length > 2
    || rigs.some((rig) => !['R6', 'R15'].includes(rig))
    || new Set(rigs).size !== rigs.length) {
    throw new UGCError(400, 'Choose one or both supported avatar rigs.')
  }
  if (assetType === 'script' && !['lua55', 'luau'].includes(dialect)) {
    throw new UGCError(400, 'Script dialect must be lua55 or luau.')
  }
  if (assetType === 'model3d' && !['hat', 'back', 'torso', 'leftHand', 'rightHand'].includes(attachment)) {
    throw new UGCError(400, 'Choose a supported 3D accessory attachment.')
  }
  return {
    title: title.trim(),
    description: description.trim(),
    assetType,
    rigs,
    dialect: assetType === 'script' ? dialect : null,
    attachment: assetType === 'model3d' ? attachment : 'hat',
  }
}

async function readUpload(request) {
  let metadataValue
  let uploadedFile
  for await (const part of request.parts()) {
    if (part.type === 'file' && part.fieldname === 'file' && !uploadedFile) {
      uploadedFile = {
        filename: part.filename,
        buffer: await part.toBuffer(),
      }
    } else if (part.type === 'field' && part.fieldname === 'metadata' && metadataValue === undefined) {
      metadataValue = String(part.value)
    } else {
      throw new UGCError(400, 'Upload must contain one metadata field and one file field.')
    }
  }
  if (!metadataValue || !uploadedFile) {
    throw new UGCError(400, 'Upload must contain one metadata field and one file field.')
  }
  return { metadata: parseMetadata(metadataValue), ...uploadedFile }
}

function reviewTokenFor(data, token) {
  const record = data.ugcReviewTokens.find((entry) => tokenMatches(token, entry.tokenHash))
  if (!record || record.usedAt || record.revokedAt) throw new UGCError(404, 'Review link is invalid or already used.')
  if (Date.parse(record.expiresAt) <= Date.now()) throw new UGCError(410, 'Review link has expired.')
  const item = data.ugcItems.find((candidate) => candidate.id === record.itemId)
  if (!item || item.status !== 'pending-review') throw new UGCError(404, 'This asset is no longer awaiting review.')
  return { record, item }
}

export async function registerUgcRoutes(app, { authenticate, optionalAuthenticate, requireModerator, requireAdministrator }) {
  app.post('/api/ugc', {
    preHandler: authenticate,
    config: { rateLimit: { max: 5, timeWindow: '1 hour' } },
  }, async (request, reply) => {
    const { metadata, filename, buffer } = await readUpload(request)
    const detected = validateAsset(buffer, filename, metadata.assetType, metadata.dialect)
    const id = nanoid()
    const storageName = `${id}.asset`
    await mkdir(assetDirectory, { recursive: true })
    const filePath = join(assetDirectory, storageName)
    await writeFile(filePath, buffer, { flag: 'wx', mode: 0o600 })

    try {
      const item = await updateDatabase((data) => {
        const creator = data.users.find((user) => user.id === request.account.id)
        if (!creator) throw new UGCError(401, 'Account no longer exists.')
        const pendingItems = data.ugcItems.filter((entry) => (
          entry.creatorId === creator.id && entry.status === 'pending-review'
        )).length
        const pendingLimit = creator.creatorVerified ? 10 : 3
        if (pendingItems >= pendingLimit) {
          throw new UGCError(429, `You can have up to ${pendingLimit} assets awaiting moderation.`)
        }
        const created = {
          id,
          storageName,
          creatorId: creator.id,
          creator: creator.username,
          title: metadata.title,
          description: metadata.description,
          assetType: metadata.assetType,
          rigs: metadata.rigs,
          attachment: metadata.attachment,
          dialect: detected.dialect,
          extension: detected.extension,
          mimeType: detected.mimeType,
          size: buffer.length,
          sha256: createHash('sha256').update(buffer).digest('hex'),
          status: 'pending-review',
          createdAt: new Date().toISOString(),
          reviewHistory: [],
        }
        data.ugcItems.push(created)
        return assetResponse(created)
      })
      return reply.code(202).send(item)
    } catch (error) {
      await rm(filePath, { force: true })
      throw error
    }
  })

  app.get('/api/ugc/mine', { preHandler: authenticate }, async (request) => {
    const data = await readDatabase()
    return data.ugcItems
      .filter((item) => item.creatorId === request.account.id)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map((item) => ({ ...assetResponse(item), moderationNotes: item.moderationNotes ?? '' }))
  })

  app.get('/api/catalog/items', async (request) => {
    const data = await readDatabase()
    const assetType = typeof request.query?.type === 'string' ? request.query.type : ''
    const rig = typeof request.query?.rig === 'string' ? request.query.rig : ''
    const search = typeof request.query?.search === 'string' ? request.query.search.trim().toLowerCase() : ''
    return data.ugcItems
      .filter((item) => item.status === 'approved')
      .filter((item) => !assetType || item.assetType === assetType)
      .filter((item) => !rig || item.rigs.includes(rig))
      .filter((item) => !search || `${item.title} ${item.description} ${item.creator}`.toLowerCase().includes(search))
      .sort((left, right) => right.reviewedAt.localeCompare(left.reviewedAt))
      .slice(0, 100)
      .map(assetResponse)
  })

  app.get('/api/catalog/items/:id', {
    preHandler: optionalAuthenticate,
  }, async (request) => {
    const data = await readDatabase()
    const item = data.ugcItems.find((candidate) => candidate.id === request.params.id)
    if (!item) throw new UGCError(404, 'Catalog item not found.')
    const viewer = data.users.find((user) => user.id === request.user?.sub)
    if (item.status !== 'approved' && item.creatorId !== viewer?.id && !['admin', 'moderator'].includes(viewer?.role)) {
      throw new UGCError(404, 'Catalog item not found.')
    }
    return assetResponse(item)
  })

  app.get('/api/catalog/items/:id/asset', {
    preHandler: optionalAuthenticate,
  }, async (request, reply) => {
    const data = await readDatabase()
    const item = data.ugcItems.find((candidate) => candidate.id === request.params.id)
    if (!item) throw new UGCError(404, 'Asset not found.')
    const viewer = data.users.find((user) => user.id === request.user?.sub)
    if (item.status !== 'approved' && item.creatorId !== viewer?.id && !['admin', 'moderator'].includes(viewer?.role)) {
      throw new UGCError(404, 'Asset not found.')
    }
    let asset
    try {
      asset = await readFile(join(assetDirectory, item.storageName))
    } catch (error) {
      if (error.code === 'ENOENT') throw new UGCError(404, 'Asset file is unavailable.')
      throw error
    }
    const inline = item.assetType === 'decal' || item.assetType === 'image'
    const filename = `${item.id}${item.extension}`
    reply
      .header('Content-Type', item.mimeType)
      .header('Content-Length', asset.length)
      .header('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${filename}"`)
      .header('X-Content-Type-Options', 'nosniff')
    return reply.send(asset)
  })

  app.get('/api/moderation/ugc', {
    preHandler: [authenticate, requireModerator],
  }, async () => {
    const data = await readDatabase()
    return data.ugcItems
      .filter((item) => item.status === 'pending-review')
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
      .map(assetResponse)
  })

  app.post('/api/moderation/ugc/:id/link', {
    preHandler: [authenticate, requireModerator],
    config: { rateLimit: { max: 20, timeWindow: '1 hour' } },
  }, async (request, reply) => {
    const token = randomBytes(32).toString('base64url')
    const created = await updateDatabase((data) => {
      const item = data.ugcItems.find((candidate) => candidate.id === request.params.id && candidate.status === 'pending-review')
      if (!item) throw new UGCError(404, 'Pending asset not found.')
      for (const prior of data.ugcReviewTokens) {
        if (prior.itemId === item.id && !prior.usedAt) prior.revokedAt = new Date().toISOString()
      }
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      data.ugcReviewTokens.push({
        id: nanoid(),
        itemId: item.id,
        tokenHash: hashToken(token),
        issuedBy: request.account.id,
        createdAt: new Date().toISOString(),
        expiresAt,
        usedAt: null,
        revokedAt: null,
      })
      return { itemId: item.id, expiresAt }
    })
    const origin = (process.env.WEB_ORIGIN || 'http://localhost:5173').split(',')[0].trim()
    const reviewUrl = new URL(`/moderation/review/${encodeURIComponent(token)}`, origin).toString()
    return reply.code(201).send({ ...created, reviewUrl })
  })

  app.get('/api/moderation/review/:token', {
    preHandler: [authenticate, requireModerator],
  }, async (request) => {
    const data = await readDatabase()
    const { item } = reviewTokenFor(data, request.params.token)
    return assetResponse(item)
  })

  app.get('/api/moderation/review/:token/asset', {
    preHandler: [authenticate, requireModerator],
  }, async (request, reply) => {
    const data = await readDatabase()
    const { item } = reviewTokenFor(data, request.params.token)
    let asset
    try {
      asset = await readFile(join(assetDirectory, item.storageName))
    } catch (error) {
      if (error.code === 'ENOENT') throw new UGCError(404, 'Asset file is unavailable.')
      throw error
    }
    reply
      .header('Content-Type', item.mimeType)
      .header('Content-Length', asset.length)
      .header('Content-Disposition', `attachment; filename="${item.id}${item.extension}"`)
      .header('X-Content-Type-Options', 'nosniff')
    return reply.send(asset)
  })

  app.post('/api/moderation/review/:token', {
    preHandler: [authenticate, requireModerator],
    schema: {
      body: {
        type: 'object',
        additionalProperties: false,
        required: ['decision', 'notes'],
        properties: {
          decision: { type: 'string', enum: ['approve', 'reject'] },
          notes: { type: 'string', maxLength: 1000 },
        },
      },
    },
  }, async (request) => updateDatabase((data) => {
    const { record, item } = reviewTokenFor(data, request.params.token)
    const timestamp = new Date().toISOString()
    const decision = request.body.decision
    record.usedAt = timestamp
    item.status = decision === 'approve' ? 'approved' : 'rejected'
    item.reviewedAt = timestamp
    item.reviewedBy = request.account.id
    item.moderationNotes = request.body.notes.trim()
    item.reviewHistory.push({
      moderatorId: request.account.id,
      decision,
      notes: item.moderationNotes,
      timestamp,
    })
    return { id: item.id, status: item.status, reviewedAt: timestamp }
  }))

  app.post('/api/admin/users/:id/creator-verification', {
    preHandler: [authenticate, requireAdministrator],
    schema: {
      body: {
        type: 'object',
        additionalProperties: false,
        required: ['verified'],
        properties: { verified: { type: 'boolean' } },
      },
    },
  }, async (request) => updateDatabase((data) => {
    const user = data.users.find((candidate) => candidate.id === request.params.id)
    if (!user) throw new UGCError(404, 'Account not found.')
    user.creatorVerified = request.body.verified
    user.creatorVerifiedAt = request.body.verified ? new Date().toISOString() : null
    user.creatorVerifiedBy = request.body.verified ? request.account.id : null
    return { userId: user.id, creatorVerified: user.creatorVerified }
  }))

  app.get('/api/admin/users', {
    preHandler: [authenticate, requireAdministrator],
  }, async (request) => {
    const data = await readDatabase()
    const search = typeof request.query?.search === 'string' ? request.query.search.trim().toLowerCase() : ''
    return data.users
      .filter((user) => !search || user.username.toLowerCase().includes(search))
      .sort((left, right) => left.username.localeCompare(right.username))
      .slice(0, 100)
      .map((user) => ({
        id: user.id,
        username: user.username,
        role: user.role ?? 'user',
        creatorVerified: Boolean(user.creatorVerified),
      }))
  })

  app.post('/api/admin/users/:id/moderator', {
    preHandler: [authenticate, requireAdministrator],
    schema: {
      body: {
        type: 'object',
        additionalProperties: false,
        required: ['enabled'],
        properties: { enabled: { type: 'boolean' } },
      },
    },
  }, async (request) => updateDatabase((data) => {
    const user = data.users.find((candidate) => candidate.id === request.params.id)
    if (!user) throw new UGCError(404, 'Account not found.')
    if (user.id === request.account.id) throw new UGCError(400, 'Administrators cannot change their own moderator role.')
    if (user.role === 'admin') throw new UGCError(400, 'Administrator roles cannot be changed through this endpoint.')
    user.role = request.body.enabled ? 'moderator' : 'user'
    return { userId: user.id, role: user.role }
  }))
}
