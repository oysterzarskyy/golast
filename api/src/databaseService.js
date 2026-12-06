import { readDatabase, updateDatabase } from './db.js'

const stores = {
  Users: { collection: 'users', key: 'id' },
  BannedAccounts: { collection: 'bannedAccounts', key: 'accountId' },
  SecurityReports: { collection: 'securityReports', key: 'id' },
}

function getStore(name) {
  const store = stores[name]
  if (!store) throw new Error(`Unknown database service store: ${name}`)
  return store
}

export async function GetAsync(storeName, key) {
  const store = getStore(storeName)
  const data = await readDatabase()
  const value = data[store.collection].find((entry) => entry[store.key] === key)
  return value ? structuredClone(value) : null
}

export async function SetAsync(storeName, key, value) {
  const store = getStore(storeName)
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Database service values must be objects.')
  }
  if (value[store.key] !== key) {
    throw new TypeError(`The ${storeName} key must match value.${store.key}.`)
  }

  return updateDatabase((data) => {
    const records = data[store.collection]
    const index = records.findIndex((entry) => entry[store.key] === key)
    if (index === -1) records.push(value)
    else records[index] = value

    if (storeName === 'BannedAccounts') {
      const user = data.users.find((entry) => entry.id === key)
      if (!user) throw new Error('Cannot ban an account that does not exist.')
      user.moderation = {
        status: 'banned',
        reason: value.reason,
        note: value.note,
        timestamp: value.timestamp,
      }
    }

    return value
  })
}

export async function DeleteAsync(storeName, key) {
  const store = getStore(storeName)
  return updateDatabase((data) => {
    const records = data[store.collection]
    const index = records.findIndex((entry) => entry[store.key] === key)
    if (index !== -1) records.splice(index, 1)

    if (storeName === 'BannedAccounts') {
      const user = data.users.find((entry) => entry.id === key)
      const hadLegacyBan = user?.moderation?.status === 'banned'
      if (user) delete user.moderation
      return index !== -1 || hadLegacyBan
    }
    return index !== -1
  })
}
