import 'dotenv/config'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import multipart from '@fastify/multipart'
import fastifyStatic from '@fastify/static'
import jwt from '@fastify/jwt'
import rateLimit from '@fastify/rate-limit'
import bcrypt from 'bcryptjs'
import { nanoid } from 'nanoid'
import { getDatabase, readDatabase, updateDatabase } from './db.js'
import { DeleteAsync, GetAsync, SetAsync } from './databaseService.js'
import { addNotification, recordActivity, registerCommunityRoutes } from './community.js'
import { sendSecurityReportAlert } from './mailer.js'
import { registerUgcRoutes } from './ugc.js'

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
await app.register(multipart, {
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 1,
    fields: 1,
    fieldSize: 16 * 1024,
    parts: 2,
  },
})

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
    displayName: user.displayName ?? user.username,
    bio: user.bio ?? '',
    coins: user.coins,
    avatarColor: user.avatarColor,
    avatar: user.avatar ?? defaultAvatar(),
    creatorVerified: Boolean(user.creatorVerified),
    badges: Array.isArray(user.badges) ? user.badges.filter((badge) => (
      badge && typeof badge.id === 'string'
      && typeof badge.name === 'string'
      && typeof badge.description === 'string'
      && typeof badge.earnedAt === 'string'
    )).map(({ id, name, description, earnedAt }) => ({ id, name, description, earnedAt })) : [],
  }
}

function defaultAvatar() {
  const skin = '#f2c9a5'
  return {
    rig: 'R6',
    bodyColors: {
      head: skin,
      torso: '#3b82f6',
      leftArm: skin,
      rightArm: skin,
      leftLeg: '#334155',
      rightLeg: '#334155',
    },
    itemIds: [],
  }
}

function viewerUser(user) {
  return {
    ...publicUser(user),
    role: user.role ?? 'user',
    preferences: user.preferences ?? { theme: 'dark' },
  }
}

function gameResponse(game, data, viewerId) {
  const creator = data.users.find((user) => user.id === game.creatorId)
  const forkedFrom = data.games.find((candidate) => candidate.id === game.forkedFrom)
  const likes = Array.isArray(game.likes) ? game.likes.length : Number(game.likes) || 0
  const dislikes = Array.isArray(game.dislikes) ? game.dislikes.length : Number(game.dislikes) || 0
  const totalVotes = likes + dislikes

  return {
    id: game.id,
    title: game.title,
    description: game.description,
    creator: creator?.username ?? game.creator ?? 'Unknown creator',
    creatorId: game.creatorId,
    forkedFrom: forkedFrom ? { id: forkedFrom.id, title: forkedFrom.title } : null,
    likes,
    dislikes,
    likePercentage: totalVotes === 0 ? 0 : Math.round((likes / totalVotes) * 100),
    likedByMe: Boolean(viewerId && Array.isArray(game.likes) && game.likes.includes(viewerId)),
    activePlayers: game.activePlayers ?? 0,
    genre: game.genre,
    thumbnailUrl: game.thumbnailUrl ?? '',
    scene: Array.isArray(game.scene) ? game.scene.map((part) => ({
      ...part,
      roughness: Number.isFinite(part.roughness) ? part.roughness : part.shape === 'sphere' ? 0.48 : 0.72,
      metalness: Number.isFinite(part.metalness) ? part.metalness : part.shape === 'sphere' ? 0.08 : 0,
      clearcoat: Number.isFinite(part.clearcoat) ? part.clearcoat : part.shape === 'sphere' ? 0.08 : 0,
    })) : [],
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
      roughness: { type: 'number', minimum: 0, maximum: 1 },
      metalness: { type: 'number', minimum: 0, maximum: 1 },
      clearcoat: { type: 'number', minimum: 0, maximum: 1 },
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

async function requireModerator(request, reply) {
  if (!['admin', 'moderator'].includes(request.account?.role)) {
    return reply.code(403).send({ error: 'Moderator access is required.' })
  }
}

function isBlocked(data, firstUserId, secondUserId) {
  return data.userBlocks.some((block) => (
    (block.blockerId === firstUserId && block.blockedId === secondUserId)
    || (block.blockerId === secondUserId && block.blockedId === firstUserId)
  ))
}

function isFriend(data, firstUserId, secondUserId) {
  return data.friendships.some((friendship) => (
    (friendship.userId === firstUserId && friendship.friendId === secondUserId)
    || (friendship.userId === secondUserId && friendship.friendId === firstUserId)
  ))
}

function presenceFor(data, userId) {
  const presence = data.presence.find((entry) => entry.userId === userId)
  const lastSeenAt = presence?.lastSeenAt ?? null
  const isOnline = lastSeenAt !== null && Date.now() - Date.parse(lastSeenAt) <= 90_000
  return { status: isOnline ? 'online' : 'offline', lastSeenAt }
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
      displayName: username,
      bio: '',
      avatar: defaultAvatar(),
      preferences: { theme: 'dark' },
      creatorVerified: false,
      role: 'user',
      createdAt: new Date().toISOString(),
    }
    data.users.push(created)
    return created
  })

  return reply.code(201).send({ token: app.jwt.sign({ sub: user.id }), user: viewerUser(user) })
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
  return { token: app.jwt.sign({ sub: user.id }), user: viewerUser(user) }
})

app.get('/api/auth/me', { preHandler: authenticate }, async (request) => {
  return { user: viewerUser(request.account) }
})

app.put('/api/profile', {
  preHandler: authenticate,
  schema: {
    body: {
      type: 'object',
      additionalProperties: false,
      properties: {
        displayName: { type: 'string', minLength: 1, maxLength: 32 },
        bio: { type: 'string', maxLength: 300 },
        theme: { type: 'string', enum: ['dark', 'light', 'classic'] },
      },
      minProperties: 1,
    },
  },
}, async (request) => {
  const profile = await updateDatabase((data) => {
    const user = data.users.find((candidate) => candidate.id === request.account.id)
    if (!user) throw new HttpError(401, 'Account no longer exists.')
    if (request.body.displayName !== undefined) user.displayName = request.body.displayName.trim() || user.username
    if (request.body.bio !== undefined) user.bio = request.body.bio.trim()
    if (request.body.theme !== undefined) {
      user.preferences = { ...(user.preferences ?? {}), theme: request.body.theme }
    }
    return viewerUser(user)
  })
  return { user: profile }
})

app.put('/api/profile/avatar', {
  preHandler: authenticate,
  schema: {
    body: {
      type: 'object',
      additionalProperties: false,
      required: ['rig', 'bodyColors', 'itemIds'],
      properties: {
        rig: { type: 'string', enum: ['R6', 'R15'] },
        bodyColors: {
          type: 'object',
          additionalProperties: false,
          required: ['head', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'],
          properties: Object.fromEntries(
            ['head', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg']
              .map((part) => [part, { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' }]),
          ),
        },
        itemIds: {
          type: 'array',
          uniqueItems: true,
          maxItems: 20,
          items: { type: 'string', minLength: 1, maxLength: 64 },
        },
      },
    },
  },
}, async (request) => {
  const savedUser = await updateDatabase((data) => {
    const user = data.users.find((candidate) => candidate.id === request.account.id)
    if (!user) throw new HttpError(401, 'Account no longer exists.')
    const equippedItems = request.body.itemIds.map((itemId) => (
      data.ugcItems.find((candidate) => candidate.id === itemId && candidate.status === 'approved')
    ))
    if (equippedItems.filter((item) => item?.assetType === 'model3d').length > 5) {
      throw new HttpError(400, 'You can equip up to five 3D catalog items.')
    }
    for (const item of equippedItems) {
      if (!item || item.assetType === 'script' || !item.rigs.includes(request.body.rig)) {
        throw new HttpError(400, 'Every equipped item must be an approved cosmetic compatible with the selected rig.')
      }
    }
    user.avatar = {
      rig: request.body.rig,
      bodyColors: request.body.bodyColors,
      itemIds: request.body.itemIds,
    }
    return viewerUser(user)
  })
  return { user: savedUser }
})

app.get('/api/users/search', { preHandler: authenticate }, async (request) => {
  const query = typeof request.query?.q === 'string' ? request.query.q.trim().toLowerCase() : ''
  if (query.length < 2) throw new HttpError(400, 'Search with at least two characters.')
  const data = await readDatabase()
  return data.users
    .filter((user) => user.id !== request.account.id && user.username.toLowerCase().includes(query))
    .filter((user) => !isBlocked(data, request.account.id, user.id))
    .slice(0, 20)
    .map((user) => ({ ...publicUser(user), presence: presenceFor(data, user.id) }))
})

app.get('/api/users/:id', async (request) => {
  const data = await readDatabase()
  const user = data.users.find((candidate) => candidate.id === request.params.id)
  if (!user) throw new HttpError(404, 'User not found.')
  return { user: publicUser(user), presence: presenceFor(data, user.id) }
})

app.post('/api/presence', {
  preHandler: authenticate,
  config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
}, async (request) => updateDatabase((data) => {
  const now = new Date().toISOString()
  const current = data.presence.find((entry) => entry.userId === request.account.id)
  if (current) current.lastSeenAt = now
  else data.presence.push({ userId: request.account.id, lastSeenAt: now })
  data.presence = data.presence.filter((entry) => Date.now() - Date.parse(entry.lastSeenAt) < 7 * 24 * 60 * 60 * 1000)
  return { status: 'online', lastSeenAt: now }
}))

app.get('/api/friends', { preHandler: authenticate }, async (request) => {
  const data = await readDatabase()
  return data.friendships
    .filter((friendship) => friendship.userId === request.account.id || friendship.friendId === request.account.id)
    .map((friendship) => friendship.userId === request.account.id ? friendship.friendId : friendship.userId)
    .map((userId) => data.users.find((user) => user.id === userId))
    .filter(Boolean)
    .map((user) => ({ ...publicUser(user), presence: presenceFor(data, user.id) }))
})

app.get('/api/friends/requests', { preHandler: authenticate }, async (request) => {
  const data = await readDatabase()
  return {
    incoming: data.friendRequests
      .filter((entry) => entry.toUserId === request.account.id && entry.status === 'pending')
      .map((entry) => ({ ...entry, user: publicUser(data.users.find((user) => user.id === entry.fromUserId)) })),
    outgoing: data.friendRequests
      .filter((entry) => entry.fromUserId === request.account.id && entry.status === 'pending')
      .map((entry) => ({ ...entry, user: publicUser(data.users.find((user) => user.id === entry.toUserId)) })),
  }
})

app.post('/api/friends/requests', {
  preHandler: authenticate,
  config: { rateLimit: { max: 20, timeWindow: '1 hour' } },
  schema: {
    body: {
      type: 'object',
      additionalProperties: false,
      required: ['userId'],
      properties: { userId: { type: 'string', minLength: 1, maxLength: 64 } },
    },
  },
}, async (request, reply) => {
  const friendRequest = await updateDatabase((data) => {
    const target = data.users.find((user) => user.id === request.body.userId)
    if (!target || target.id === request.account.id) throw new HttpError(404, 'User not found.')
    if (isBlocked(data, request.account.id, target.id)) throw new HttpError(403, 'Friend requests are unavailable for this user.')
    if (isFriend(data, request.account.id, target.id)) throw new HttpError(409, 'You are already friends.')
    if (data.friendRequests.some((entry) => entry.status === 'pending'
      && ((entry.fromUserId === request.account.id && entry.toUserId === target.id)
        || (entry.fromUserId === target.id && entry.toUserId === request.account.id)))) {
      throw new HttpError(409, 'A pending friend request already exists.')
    }
    const created = {
      id: nanoid(),
      fromUserId: request.account.id,
      toUserId: target.id,
      status: 'pending',
      createdAt: new Date().toISOString(),
    }
    data.friendRequests.push(created)
    addNotification(data, {
      userId: target.id,
      actorId: request.account.id,
      type: 'friend-request',
      targetId: request.account.id,
      summary: `${request.account.displayName ?? request.account.username} sent you a friend request.`,
    })
    return created
  })
  return reply.code(201).send(friendRequest)
})

app.post('/api/friends/requests/:id/:decision', {
  preHandler: authenticate,
  schema: {
    params: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'decision'],
      properties: {
        id: { type: 'string', minLength: 1, maxLength: 64 },
        decision: { type: 'string', enum: ['accept', 'decline'] },
      },
    },
  },
}, async (request) => updateDatabase((data) => {
  const friendRequest = data.friendRequests.find((entry) => (
    entry.id === request.params.id && entry.toUserId === request.account.id && entry.status === 'pending'
  ))
  if (!friendRequest) throw new HttpError(404, 'Pending friend request not found.')
  friendRequest.status = request.params.decision === 'accept' ? 'accepted' : 'declined'
  friendRequest.updatedAt = new Date().toISOString()
  if (request.params.decision === 'accept') {
    data.friendships.push({
      userId: friendRequest.fromUserId,
      friendId: friendRequest.toUserId,
      createdAt: new Date().toISOString(),
    })
    addNotification(data, {
      userId: friendRequest.fromUserId,
      actorId: request.account.id,
      type: 'friend-accepted',
      targetId: request.account.id,
      summary: `${request.account.displayName ?? request.account.username} accepted your friend request.`,
    })
  }
  return { status: friendRequest.status }
}))

app.delete('/api/friends/:userId', { preHandler: authenticate }, async (request) => updateDatabase((data) => {
  const before = data.friendships.length
  data.friendships = data.friendships.filter((friendship) => !(
    (friendship.userId === request.account.id && friendship.friendId === request.params.userId)
    || (friendship.userId === request.params.userId && friendship.friendId === request.account.id)
  ))
  if (before === data.friendships.length) throw new HttpError(404, 'Friendship not found.')
  return { removed: true }
}))

app.get('/api/blocks', { preHandler: authenticate }, async (request) => {
  const data = await readDatabase()
  return data.userBlocks
    .filter((block) => block.blockerId === request.account.id)
    .map((block) => ({ ...block, user: publicUser(data.users.find((user) => user.id === block.blockedId)) }))
})

app.post('/api/blocks/:userId', { preHandler: authenticate }, async (request, reply) => {
  await updateDatabase((data) => {
    const target = data.users.find((user) => user.id === request.params.userId)
    if (!target || target.id === request.account.id) throw new HttpError(404, 'User not found.')
    if (!data.userBlocks.some((block) => block.blockerId === request.account.id && block.blockedId === target.id)) {
      data.userBlocks.push({
        blockerId: request.account.id,
        blockedId: target.id,
        createdAt: new Date().toISOString(),
      })
    }
    data.friendships = data.friendships.filter((friendship) => !(
      (friendship.userId === request.account.id && friendship.friendId === target.id)
      || (friendship.userId === target.id && friendship.friendId === request.account.id)
    ))
    data.friendRequests = data.friendRequests.filter((entry) => !(
      (entry.fromUserId === request.account.id && entry.toUserId === target.id)
      || (entry.fromUserId === target.id && entry.toUserId === request.account.id)
    ))
  })
  return reply.code(200).send({ blocked: true })
})

app.delete('/api/blocks/:userId', { preHandler: authenticate }, async (request) => updateDatabase((data) => {
  const before = data.userBlocks.length
  data.userBlocks = data.userBlocks.filter((block) => !(
    block.blockerId === request.account.id && block.blockedId === request.params.userId
  ))
  return { unblocked: before !== data.userBlocks.length }
}))

app.get('/api/messages', { preHandler: authenticate }, async (request) => {
  const data = await readDatabase()
  return data.friendships
    .filter((friendship) => friendship.userId === request.account.id || friendship.friendId === request.account.id)
    .map((friendship) => friendship.userId === request.account.id ? friendship.friendId : friendship.userId)
    .filter((userId) => !isBlocked(data, request.account.id, userId))
    .map((userId) => {
      const messages = data.messages.filter((message) => (
        (message.senderId === request.account.id && message.recipientId === userId)
        || (message.senderId === userId && message.recipientId === request.account.id)
      )).sort((left, right) => right.sentAt.localeCompare(left.sentAt))
      return messages.length ? {
        user: publicUser(data.users.find((user) => user.id === userId)),
        presence: presenceFor(data, userId),
        lastMessage: messages[0],
      } : null
    })
    .filter(Boolean)
    .sort((left, right) => right.lastMessage.sentAt.localeCompare(left.lastMessage.sentAt))
})

app.get('/api/messages/:userId', { preHandler: authenticate }, async (request) => {
  const data = await readDatabase()
  const otherUser = data.users.find((user) => user.id === request.params.userId)
  if (!otherUser || !isFriend(data, request.account.id, otherUser.id) || isBlocked(data, request.account.id, otherUser.id)) {
    throw new HttpError(404, 'Conversation not found.')
  }
  const limit = Math.max(1, Math.min(50, Number(request.query?.limit) || 30))
  const messages = data.messages
    .filter((message) => (
      (message.senderId === request.account.id && message.recipientId === otherUser.id)
      || (message.senderId === otherUser.id && message.recipientId === request.account.id)
    ))
    .sort((left, right) => left.sentAt.localeCompare(right.sentAt))
  return {
    user: publicUser(otherUser),
    presence: presenceFor(data, otherUser.id),
    messages: messages.slice(-limit),
  }
})

app.post('/api/messages/:userId', {
  preHandler: authenticate,
  config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
  schema: {
    body: {
      type: 'object',
      additionalProperties: false,
      required: ['text'],
      properties: { text: { type: 'string', minLength: 1, maxLength: 2000 } },
    },
  },
}, async (request, reply) => {
  const message = await updateDatabase((data) => {
    const recipient = data.users.find((user) => user.id === request.params.userId)
    if (!recipient || !isFriend(data, request.account.id, recipient.id) || isBlocked(data, request.account.id, recipient.id)) {
      throw new HttpError(404, 'Conversation not found.')
    }
    const text = request.body.text.trim()
    if (!text) throw new HttpError(400, 'Message cannot be empty.')
    const created = {
      id: nanoid(),
      senderId: request.account.id,
      recipientId: recipient.id,
      text,
      sentAt: new Date().toISOString(),
    }
    data.messages.push(created)
    addNotification(data, {
      userId: recipient.id,
      actorId: request.account.id,
      type: 'direct-message',
      targetId: request.account.id,
      summary: `${request.account.displayName ?? request.account.username} sent you a message.`,
    })
    return created
  })
  return reply.code(201).send(message)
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
    recordActivity(data, {
      actorId: creator.id,
      type: 'world-published',
      targetId: created.id,
      targetTitle: created.title,
    })
    return gameResponse(created, data, creator.id)
  })
  return reply.code(201).send(game)
})

app.post('/api/games/:id/fork', {
  preHandler: authenticate,
  config: { rateLimit: { max: 10, timeWindow: '1 hour' } },
}, async (request, reply) => {
  const result = await updateDatabase((data) => {
    const source = data.games.find((candidate) => candidate.id === request.params.id && candidate.published)
    if (!source) throw new HttpError(404, 'Game not found.')
    const creator = data.users.find((user) => user.id === request.account.id)
    if (!creator) throw new HttpError(401, 'Account no longer exists.')

    const now = new Date().toISOString()
    const fork = {
      id: nanoid(),
      title: `Fork of ${source.title}`.slice(0, 80),
      description: `Forked from ${source.title}.\n\n${source.description}`.slice(0, 3000),
      creatorId: creator.id,
      genre: source.genre,
      thumbnailUrl: source.thumbnailUrl ?? '',
      scene: structuredClone(Array.isArray(source.scene) ? source.scene : []),
      likes: [],
      dislikes: [],
      activePlayers: 0,
      published: true,
      forkedFrom: source.id,
      createdAt: now,
    }
    data.games.push(fork)
    recordActivity(data, {
      actorId: creator.id,
      type: 'world-forked',
      targetId: fork.id,
      targetTitle: fork.title,
    })

    const badgeId = 'world-forker'
    creator.badges = Array.isArray(creator.badges) ? creator.badges : []
    const awardedBadge = !creator.badges.some((badge) => badge.id === badgeId)
    if (awardedBadge) {
      creator.badges.push({
        id: badgeId,
        name: 'World Forker',
        description: 'Forked a public Golast world and made it your own.',
        earnedAt: now,
      })
    }

    return {
      game: gameResponse(fork, data, creator.id),
      user: viewerUser(creator),
      awardedBadge,
    }
  })
  return reply.code(201).send(result)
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

registerCommunityRoutes(app, { authenticate, optionalAuthenticate })
await registerUgcRoutes(app, { authenticate, optionalAuthenticate, requireModerator, requireAdministrator })
await getDatabase()
const port = process.env.PORT === '0' ? 0 : Number(process.env.PORT) || 4000
await app.listen({ port, host: process.env.HOST || '0.0.0.0' })

export { app }
