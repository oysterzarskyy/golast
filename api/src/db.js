import bcrypt from 'bcryptjs'
import { JSONFilePreset } from 'lowdb/node'
import { nanoid } from 'nanoid'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const databasePath = process.env.GOLAST_DATA_DIR
  ? join(process.env.GOLAST_DATA_DIR, 'db.json')
  : fileURLToPath(new URL('../db.json', import.meta.url))
const createEmptyData = () => ({
  users: [],
  games: [],
  inventory: [],
  sessions: [],
  bannedAccounts: [],
  securityReports: [],
  friendRequests: [],
  friendships: [],
  userBlocks: [],
  messages: [],
  presence: [],
  ugcItems: [],
  ugcReviewTokens: [],
  groups: [],
  groupMemberships: [],
  notifications: [],
  activities: [],
  ugcFavorites: [],
  ugcRatings: [],
  ugcCollections: [],
})
let databasePromise
let writeQueue = Promise.resolve()

async function openDatabase() {
  const db = await JSONFilePreset(databasePath, createEmptyData())
  const data = db.data ?? createEmptyData()
  let normalized = false

  for (const collection of [
    'users',
    'games',
    'inventory',
    'sessions',
    'bannedAccounts',
    'securityReports',
    'friendRequests',
    'friendships',
    'userBlocks',
    'messages',
    'presence',
    'ugcItems',
    'ugcReviewTokens',
    'groups',
    'groupMemberships',
    'notifications',
    'activities',
    'ugcFavorites',
    'ugcRatings',
    'ugcCollections',
  ]) {
    if (!Array.isArray(data[collection])) {
      data[collection] = []
      normalized = true
    }
  }
  db.data = data
  if (normalized) await db.write()

  const isEmpty = ['users', 'games', 'inventory', 'sessions', 'bannedAccounts', 'securityReports']
    .every((collection) => data[collection].length === 0)

  if (isEmpty) {
    const seedDevelopmentAccount = process.env.NODE_ENV !== 'production'
    const bootstrapUsername = process.env.BOOTSTRAP_ADMIN_USERNAME
    const bootstrapPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD
    if (Boolean(bootstrapUsername) !== Boolean(bootstrapPassword)) {
      throw new Error('Set both BOOTSTRAP_ADMIN_USERNAME and BOOTSTRAP_ADMIN_PASSWORD to create the initial production administrator.')
    }
    if (bootstrapUsername && (!/^[a-zA-Z0-9_]{3,20}$/.test(bootstrapUsername)
      || Buffer.byteLength(bootstrapPassword, 'utf8') < 12
      || Buffer.byteLength(bootstrapPassword, 'utf8') > 72)) {
      throw new Error('Bootstrap administrator credentials must use a 3-20 character username and a 12-72 byte password.')
    }
    const adminId = nanoid()
    const accountToSeed = bootstrapUsername ? {
      id: adminId,
      username: bootstrapUsername,
      passwordHash: await bcrypt.hash(bootstrapPassword, 10),
      coins: 1000,
      avatarColor: '#34d399',
      role: 'admin',
      createdAt: new Date().toISOString(),
    } : {
      id: adminId,
      username: 'admin',
      passwordHash: await bcrypt.hash('password123', 10),
      coins: 1000,
      avatarColor: '#34d399',
      role: 'admin',
      createdAt: new Date().toISOString(),
    }

    if (seedDevelopmentAccount || bootstrapUsername) data.users.push(accountToSeed)
    await db.write()
  }

  return db
}

export function getDatabase() {
  if (!databasePromise) databasePromise = openDatabase()
  return databasePromise
}

export async function readDatabase() {
  await writeQueue
  const db = await getDatabase()
  return db.data
}

export async function updateDatabase(mutator) {
  const db = await getDatabase()
  const operation = writeQueue.then(async () => {
    const snapshot = structuredClone(db.data)
    try {
      const result = await mutator(db.data)
      await db.write()
      return structuredClone(result)
    } catch (error) {
      db.data = snapshot
      throw error
    }
  })
  writeQueue = operation.then(() => undefined, () => undefined)
  return operation
}
