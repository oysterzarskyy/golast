import 'dotenv/config'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import fastifyStatic from '@fastify/static'
import jwt from '@fastify/jwt'
import rateLimit from '@fastify/rate-limit'
import bcrypt from 'bcryptjs'
import { nanoid } from 'nanoid'
import { getDatabase, readDatabase, updateDatabase } from './db.js'
import { DeleteAsync, GetAsync, SetAsync } from './databaseService.js'
import { sendSecurityReportAlert } from './mailer.js'

class HttpError extends Error {
  constructor(statusCode, message, code, moderation) {
    super(message)
    this.statusCode = statusCode
    this.code = code
    this.moderation = moderation
  }
}

const jwtSecret = process.env.JWT_SECRET
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be set to at least 32 characters. Configure it in api/.env.')
}
if (process.env.NODE_ENV === 'production' && jwtSecret.includes('change-before-deploying')) {
  throw new Error('Replace the development JWT_SECRET before running in production.')
}

const app = Fastify({ logger: true })
const allowedOrigins = (process.env.WEB_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

await app.register(cors, { origin: allowedOrigins, credentials: true })
await app.register(helmet, {
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
})
await app.register(jwt, { secret: jwtSecret, sign: { expiresIn: '7d' } })
await app.register(rateLimit, { global: false })

app.setErrorHandler((error, request, reply) => {
  const statusCode = error.statusCode && error.statusCode < 500 ? error.statusCode : 500
  if (statusCode === 500) request.log.error(error)
  reply.code(statusCode).send({
    error: statusCode === 500 ? 'Internal server error' : error.message,
    ...(error.code ? { code: error.code } : {}),
    ...(error.moderation ? { moderation: error.moderation } : {}),
  })
})

if (process.env.WEB_DIST_DIR) {
  await app.register(fastifyStatic, {
    root: process.env.WEB_DIST_DIR,
    prefix: '/',
    wildcard: false,
  })
  app.setNotFoundHandler((request, reply) => {
    if (request.method === 'GET' && !request.url.startsWith('/api/')) {
      return reply.type('text/html').sendFile('index.html')
    }
    return reply.code(404).send({ error: 'Route not found.' })
  })
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    coins: user.coins,
    avatarColor: user.avatarColor,
  }
}

function gameResponse(game, data, viewerId) {
  const creator = data.users.find((user) => user.id === game.creatorId)
  const likes = Array.isArray(game.likes) ? game.likes.length : Number(game.likes) || 0
  const dislikes = Array.isArray(game.dislikes) ? game.dislikes.length : Number(game.dislikes) || 0
  const totalVotes = likes + dislikes

  return {
    id: game.id,
    title: game.title,
    description: game.description,
    creator: creator?.username ?? game.creator ?? 'Unknown creator',
    creatorId: game.creatorId,
    likes,
    dislikes,
    likePercentage: totalVotes === 0 ? 0 : Math.round((likes / totalVotes) * 100),
    likedByMe: Boolean(viewerId && Array.isArray(game.likes) && game.likes.includes(viewerId)),
    activePlayers: game.activePlayers ?? 0,
    genre: game.genre,
    thumbnailUrl: game.thumbnailUrl ?? '',
    scene: Array.isArray(game.scene) ? game.scene : [],
    createdAt: game.createdAt,
  }
}

const sceneSchema = {
  type: 'array',
  maxItems: 100,
  items: {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'name', 'shape', 'x', 'y', 'z', 'scaleX', 'scaleY', 'scaleZ', 'color'],
    properties: {
      id: { type: 'string', minLength: 1, maxLength: 64, pattern: '^[a-zA-Z0-9_-]+$' },
      name: { type: 'string', minLength: 1, maxLength: 40 },
      shape: { type: 'string', enum: ['block', 'sphere'] },
      x: { type: 'number', minimum: -100, maximum: 100 },
      y: { type: 'number', minimum: -100, maximum: 100 },
      z: { type: 'number', minimum: -100, maximum: 100 },
      scaleX: { type: 'number', minimum: 0.25, maximum: 24 },
      scaleY: { type: 'number', minimum: 0.25, maximum: 24 },
      scaleZ: { type: 'number', minimum: 0.25, maximum: 24 },
      color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
    },
  },
}

async function authenticate(request, reply) {
  try {
    await request.jwtVerify()
  } catch {
    return reply.code(401).send({ error: 'Authentication required.' })
  }

  const data = await readDatabase()
  const user = data.users.find((candidate) => candidate.id === request.user.sub)
  if (!user) return reply.code(401).send({ error: 'Account no longer exists.' })
  request.account = user

  const ban = data.bannedAccounts.find((entry) => entry.accountId === user.id)
  if (ban || user.moderation?.status === 'banned') {
    const moderation = ban ?? user.moderation
    return reply.code(403).send({
      error: 'This account has been moderated.',
      code: 'ACCOUNT_BANNED',
      moderation: {
        reason: moderation.reason,
        note: moderation.note ?? '',
        timestamp: moderation.timestamp,
      },
    })
  }
}

async function requireAdministrator(request, reply) {
  if (request.account?.role !== 'admin') {
    return reply.code(403).send({ error: 'Administrator access is required.' })
  }
}

async function optionalAuthenticate(request) {
  if (!request.headers.authorization) return
  try {
    await request.jwtVerify()
  } catch {
    // Public game details remain accessible if an optional token is expired.
  }
}

function validateThumbnailUrl(value) {
  if (!value) return ''
  let parsed
  try {
    parsed = new URL(value)
  } catch {
    throw new HttpError(400, 'Thumbnail URL must be a valid HTTP or HTTPS URL.')
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new HttpError(400, 'Thumbnail URL must use HTTP or HTTPS.')
  }
  return parsed.toString()
}

app.get('/api/health', async () => ({ status: 'ok' }))

app.post('/api/auth/register', {
  config: { rateLimit: { max: 10, timeWindow: '10 minutes' } },
  schema: {
    body: {
      type: 'object',
      additionalProperties: false,
      required: ['username', 'password'],
      properties: {
        username: { type: 'string', minLength: 3, maxLength: 20, pattern: '^[a-zA-Z0-9_]+$' },
        password: { type: 'string', minLength: 8, maxLength: 72 },
      },
    },
  },
}, async (request, reply) => {
  const { username, password } = request.body
  if (Buffer.byteLength(password, 'utf8') > 72) throw new HttpError(400, 'Password must be no more than 72 bytes.')
  const passwordHash = await bcrypt.hash(password, 10)
  const user = await updateDatabase((data) => {
    if (data.users.some((existing) => existing.username.toLowerCase() === username.toLowerCase())) {
      throw new HttpError(409, 'That username is already taken.')
    }
    const created = {
      id: nanoid(),
      username,
      passwordHash,
      coins: 1000,
      avatarColor: `hsl(${Math.floor(Math.random() * 360)} 70% 58%)`,
      role: 'user',
      createdAt: new Date().toISOString(),
    }
    data.users.push(created)
    return created
  })

  return reply.code(201).send({ token: app.jwt.sign({ sub: user.id }), user: publicUser(user) })
})

app.post('/api/auth/login', {
  config: { rateLimit: { max: 10, timeWindow: '10 minutes' } },
  schema: {
    body: {
      type: 'object',
      additionalProperties: false,
      required: ['username', 'password'],
      properties: {
        username: { type: 'string', minLength: 1, maxLength: 64 },
        password: { type: 'string', minLength: 1, maxLength: 72 },
      },
    },
  },
}, async (request, reply) => {
  const { username, password } = request.body
  const data = await readDatabase()
  const user = data.users.find((candidate) => candidate.username.toLowerCase() === username.toLowerCase())
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Incorrect username or password.')
  }
  const ban = await GetAsync('BannedAccounts', user.id)
  if (ban || user.moderation?.status === 'banned') {
    const moderation = ban ?? user.moderation
    return reply.code(403).send({
      error: 'This account has been moderated.',
      code: 'ACCOUNT_BANNED',
      moderation: {
        reason: moderation.reason,
        note: moderation.note ?? '',
        timestamp: moderation.timestamp,
      },
    })
  }
  return { token: app.jwt.sign({ sub: user.id }), user: publicUser(user) }
})

app.get('/api/auth/me', { preHandler: authenticate }, async (request) => {
  return { user: publicUser(request.account) }
})

app.post('/api/security/reports', {
  preHandler: authenticate,
  config: { rateLimit: { max: 5, timeWindow: '1 hour' } },
  schema: {
    body: {
      type: 'object',
      additionalProperties: false,
      required: ['category', 'details'],
      properties: {
        category: { type: 'string', enum: ['integrity-check', 'client-error', 'player-report'] },
        details: { type: 'string', minLength: 5, maxLength: 2000 },
      },
    },
  },
}, async (request, reply) => {
  const report = {
    id: nanoid(),
    accountId: request.account.id,
    username: request.account.username,
    category: request.body.category,
    details: request.body.details.trim(),
    timestamp: new Date().toISOString(),
    status: 'pending-review',
  }
  await SetAsync('SecurityReports', report.id, report)

  try {
    const notification = await sendSecurityReportAlert(report)
    return reply.code(202).send({
      reportId: report.id,
      status: report.status,
      alertSent: notification.sent,
      ...(notification.reason ? { alertMessage: notification.reason } : {}),
    })
  } catch (error) {
    request.log.error({ err: error, reportId: report.id }, 'Could not send security report alert')
    return reply.code(503).send({
      error: 'The report was saved, but the email alert could not be sent.',
      reportId: report.id,
    })
  }
})

app.post('/api/admin/users/:id/ban', {
  preHandler: [authenticate, requireAdministrator],
  schema: {
    body: {
      type: 'object',
      additionalProperties: false,
      required: ['reason', 'note'],
      properties: {
        reason: { type: 'string', minLength: 3, maxLength: 500 },
        note: { type: 'string', maxLength: 1000 },
      },
    },
  },
}, async (request, reply) => {
  const data = await readDatabase()
  const user = data.users.find((candidate) => candidate.id === request.params.id)
  if (!user) throw new HttpError(404, 'Account not found.')
  if (user.id === request.account.id) throw new HttpError(400, 'Administrators cannot ban their own account.')

  const ban = {
    accountId: user.id,
    reason: request.body.reason.trim(),
    note: request.body.note.trim(),
    timestamp: new Date().toISOString(),
    moderatorId: request.account.id,
  }
  await SetAsync('BannedAccounts', user.id, ban)
  return reply.code(200).send({
    accountId: ban.accountId,
    reason: ban.reason,
    note: ban.note,
    timestamp: ban.timestamp,
  })
})

app.delete('/api/admin/users/:id/ban', {
  preHandler: [authenticate, requireAdministrator],
}, async (request) => {
  const user = await GetAsync('Users', request.params.id)
  if (!user) throw new HttpError(404, 'Account not found.')
  const removed = await DeleteAsync('BannedAccounts', user.id)
  return { accountId: user.id, unbanned: removed }
})

app.get('/api/admin/security/reports', {
  preHandler: [authenticate, requireAdministrator],
}, async () => {
  const data = await readDatabase()
  return data.securityReports
    .slice()
    .sort((left, right) => right.timestamp.localeCompare(left.timestamp))
    .slice(0, 100)
})

app.get('/api/games', async (request) => {
  const data = await readDatabase()
  const search = typeof request.query?.search === 'string' ? request.query.search.trim().toLowerCase() : ''
  return data.games
    .filter((game) => game.published)
    .filter((game) => !search || [game.title, game.description, game.genre, data.users.find((user) => user.id === game.creatorId)?.username]
      .some((value) => value?.toLowerCase().includes(search)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((game) => gameResponse(game, data))
})

app.get('/api/games/:id', { preHandler: optionalAuthenticate }, async (request) => {
  const data = await readDatabase()
  const game = data.games.find((candidate) => candidate.id === request.params.id && candidate.published)
  if (!game) throw new HttpError(404, 'Game not found.')
  return gameResponse(game, data, request.user?.sub)
})

app.post('/api/games', {
  preHandler: authenticate,
  schema: {
    body: {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'description', 'genre'],
      properties: {
        title: { type: 'string', minLength: 3, maxLength: 80 },
        description: { type: 'string', minLength: 10, maxLength: 3000 },
        genre: { type: 'string', minLength: 2, maxLength: 40 },
        thumbnailUrl: { type: 'string', maxLength: 2048 },
        scene: sceneSchema,
      },
    },
  },
}, async (request, reply) => {
  const { title, description, genre, thumbnailUrl = '', scene = [] } = request.body
  const thumbnail = validateThumbnailUrl(thumbnailUrl)
  const game = await updateDatabase((data) => {
    const creator = data.users.find((user) => user.id === request.user.sub)
    if (!creator) throw new HttpError(401, 'Account no longer exists.')
    const created = {
      id: nanoid(),
      title: title.trim(),
      description: description.trim(),
      creatorId: creator.id,
      genre: genre.trim(),
      thumbnailUrl: thumbnail,
      scene,
      likes: [],
      dislikes: [],
      activePlayers: 0,
      published: true,
      createdAt: new Date().toISOString(),
    }
    data.games.push(created)
    return gameResponse(created, data, creator.id)
  })
  return reply.code(201).send(game)
})

app.post('/api/games/:id/like', { preHandler: authenticate }, async (request) => {
  return updateDatabase((data) => {
    const game = data.games.find((candidate) => candidate.id === request.params.id && candidate.published)
    if (!game) throw new HttpError(404, 'Game not found.')
    game.likes = Array.isArray(game.likes) ? game.likes : []
    game.dislikes = Array.isArray(game.dislikes) ? game.dislikes : []
    const existingIndex = game.likes.indexOf(request.user.sub)
    const liked = existingIndex === -1
    if (liked) game.likes.push(request.user.sub)
    else game.likes.splice(existingIndex, 1)
    return {
      liked,
      likes: game.likes.length,
      dislikes: game.dislikes.length,
      likePercentage: game.likes.length + game.dislikes.length === 0
        ? 0
        : Math.round((game.likes.length / (game.likes.length + game.dislikes.length)) * 100),
    }
  })
})

app.post('/api/games/:id/launch', { preHandler: authenticate }, async (request) => {
  return updateDatabase((data) => {
    const game = data.games.find((candidate) => candidate.id === request.params.id && candidate.published)
    if (!game) throw new HttpError(404, 'Game not found.')
    const ticket = nanoid(32)
    const now = new Date()
    data.sessions = data.sessions.filter((session) => new Date(session.expiresAt).getTime() > now.getTime())
    data.sessions.push({
      ticket,
      userId: request.user.sub,
      gameId: game.id,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 5 * 60 * 1000).toISOString(),
      usedAt: null,
    })
    const query = new URLSearchParams({ ticket, gameId: game.id })
    return {
      gameLaunchTicket: ticket,
      launchUrl: `myroblox://launch?${query.toString()}`,
      expiresAt: new Date(now.getTime() + 5 * 60 * 1000).toISOString(),
    }
  })
})

app.post('/api/launch/redeem', {
  schema: {
    body: {
      type: 'object',
      additionalProperties: false,
      required: ['ticket'],
      properties: { ticket: { type: 'string', minLength: 32, maxLength: 64 } },
    },
  },
}, async (request) => {
  return updateDatabase((data) => {
    const session = data.sessions.find((candidate) => candidate.ticket === request.body.ticket)
    if (!session || session.usedAt || new Date(session.expiresAt).getTime() <= Date.now()) {
      throw new HttpError(401, 'Launch ticket is invalid, expired, or already used.')
    }
    const game = data.games.find((candidate) => candidate.id === session.gameId && candidate.published)
    const user = data.users.find((candidate) => candidate.id === session.userId)
    if (!game || !user) throw new HttpError(404, 'Game or account for this ticket no longer exists.')
    const ban = data.bannedAccounts.find((candidate) => candidate.accountId === user.id)
    if (ban || user.moderation?.status === 'banned') {
      const moderation = ban ?? user.moderation
      throw new HttpError(403, 'This account has been moderated.', 'ACCOUNT_BANNED', {
        reason: moderation.reason,
        note: moderation.note ?? '',
        timestamp: moderation.timestamp,
      })
    }
    session.usedAt = new Date().toISOString()
    return { game: gameResponse(game, data), user: publicUser(user) }
  })
})

await getDatabase()
const port = process.env.PORT === '0' ? 0 : Number(process.env.PORT) || 4000
await app.listen({ port, host: process.env.HOST || '0.0.0.0' })

export { app }
