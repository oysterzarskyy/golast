import { nanoid } from 'nanoid'
import { readDatabase, updateDatabase } from './db.js'

class CommunityError extends Error {
  constructor(statusCode, message) {
    super(message)
    this.statusCode = statusCode
  }
}

function accountSummary(user) {
  if (!user) return null
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName ?? user.username,
    avatarColor: user.avatarColor,
  }
}

function groupResponse(group, data, viewerId) {
  const memberships = data.groupMemberships.filter((entry) => entry.groupId === group.id)
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    owner: accountSummary(data.users.find((user) => user.id === group.ownerId)),
    memberCount: memberships.length,
    isMember: memberships.some((entry) => entry.userId === viewerId),
    createdAt: group.createdAt,
  }
}

export function recordActivity(data, activity) {
  data.activities.push({
    id: nanoid(),
    ...activity,
    createdAt: new Date().toISOString(),
  })
  if (data.activities.length > 1000) data.activities.splice(0, data.activities.length - 1000)
}

export function addNotification(data, notification) {
  data.notifications.push({
    id: nanoid(),
    ...notification,
    readAt: null,
    createdAt: new Date().toISOString(),
  })
  if (data.notifications.length > 5000) data.notifications.splice(0, data.notifications.length - 5000)
}

export function registerCommunityRoutes(app, { authenticate, optionalAuthenticate }) {
  app.get('/api/groups', { preHandler: optionalAuthenticate }, async (request) => {
    const data = await readDatabase()
    const search = typeof request.query?.search === 'string' ? request.query.search.trim().toLowerCase() : ''
    return data.groups
      .filter((group) => !search || group.name.toLowerCase().includes(search))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, 50)
      .map((group) => groupResponse(group, data, request.user?.sub))
  })

  app.get('/api/groups/mine', { preHandler: authenticate }, async (request) => {
    const data = await readDatabase()
    const groupIds = new Set(data.groupMemberships
      .filter((membership) => membership.userId === request.account.id)
      .map((membership) => membership.groupId))
    return data.groups
      .filter((group) => groupIds.has(group.id))
      .map((group) => groupResponse(group, data, request.account.id))
  })

  app.get('/api/groups/:id', { preHandler: optionalAuthenticate }, async (request) => {
    const data = await readDatabase()
    const group = data.groups.find((entry) => entry.id === request.params.id)
    if (!group) throw new CommunityError(404, 'Group not found.')
    return {
      ...groupResponse(group, data, request.user?.sub),
      members: data.groupMemberships
        .filter((entry) => entry.groupId === group.id)
        .map((entry) => ({
          ...accountSummary(data.users.find((user) => user.id === entry.userId)),
          role: entry.role,
          joinedAt: entry.joinedAt,
        }))
        .filter((member) => member.id),
    }
  })

  app.post('/api/groups', {
    preHandler: authenticate,
    config: { rateLimit: { max: 3, timeWindow: '1 hour' } },
    schema: {
      body: {
        type: 'object',
        additionalProperties: false,
        required: ['name'],
        properties: {
          name: { type: 'string', minLength: 3, maxLength: 40 },
          description: { type: 'string', maxLength: 300 },
        },
      },
    },
  }, async (request, reply) => {
    const group = await updateDatabase((data) => {
      const name = request.body.name.trim()
      if (name.length < 3) throw new CommunityError(400, 'Group names need at least three non-space characters.')
      if (data.groups.some((entry) => entry.name.toLowerCase() === name.toLowerCase())) {
        throw new CommunityError(409, 'A group with that name already exists.')
      }
      const created = {
        id: nanoid(),
        name,
        description: (request.body.description ?? '').trim(),
        ownerId: request.account.id,
        createdAt: new Date().toISOString(),
      }
      data.groups.push(created)
      data.groupMemberships.push({
        groupId: created.id,
        userId: request.account.id,
        role: 'owner',
        joinedAt: created.createdAt,
      })
      recordActivity(data, {
        actorId: request.account.id,
        type: 'group-created',
        groupId: created.id,
        groupName: created.name,
      })
      return groupResponse(created, data, request.account.id)
    })
    return reply.code(201).send(group)
  })

  app.post('/api/groups/:id/join', {
    preHandler: authenticate,
    config: { rateLimit: { max: 20, timeWindow: '1 hour' } },
  }, async (request, reply) => {
    const group = await updateDatabase((data) => {
      const target = data.groups.find((entry) => entry.id === request.params.id)
      if (!target) throw new CommunityError(404, 'Group not found.')
      if (data.groupMemberships.some((entry) => (
        entry.groupId === target.id && entry.userId === request.account.id
      ))) {
        throw new CommunityError(409, 'You are already a group member.')
      }
      const now = new Date().toISOString()
      data.groupMemberships.push({
        groupId: target.id,
        userId: request.account.id,
        role: 'member',
        joinedAt: now,
      })
      addNotification(data, {
        userId: target.ownerId,
        actorId: request.account.id,
        type: 'group-join',
        targetId: target.id,
        summary: `${request.account.displayName ?? request.account.username} joined ${target.name}.`,
      })
      recordActivity(data, {
        actorId: request.account.id,
        type: 'group-joined',
        groupId: target.id,
        groupName: target.name,
      })
      return groupResponse(target, data, request.account.id)
    })
    return reply.code(200).send(group)
  })

  app.delete('/api/groups/:id/membership', { preHandler: authenticate }, async (request) => (
    updateDatabase((data) => {
      const membershipIndex = data.groupMemberships.findIndex((entry) => (
        entry.groupId === request.params.id && entry.userId === request.account.id
      ))
      if (membershipIndex === -1) throw new CommunityError(404, 'Group membership not found.')
      if (data.groupMemberships[membershipIndex].role === 'owner') {
        throw new CommunityError(409, 'Group owners must delete the group or transfer ownership before leaving.')
      }
      data.groupMemberships.splice(membershipIndex, 1)
      return { left: true }
    })
  ))

  app.delete('/api/groups/:id', { preHandler: authenticate }, async (request) => (
    updateDatabase((data) => {
      const group = data.groups.find((entry) => entry.id === request.params.id)
      if (!group) throw new CommunityError(404, 'Group not found.')
      if (group.ownerId !== request.account.id) throw new CommunityError(403, 'Only the group owner can delete it.')
      data.groups = data.groups.filter((entry) => entry.id !== group.id)
      data.groupMemberships = data.groupMemberships.filter((entry) => entry.groupId !== group.id)
      data.notifications = data.notifications.filter((entry) => entry.targetId !== group.id)
      return { deleted: true }
    })
  ))

  app.get('/api/notifications', { preHandler: authenticate }, async (request) => {
    const data = await readDatabase()
    const notifications = data.notifications
      .filter((entry) => entry.userId === request.account.id)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    return {
      unreadCount: notifications.filter((entry) => !entry.readAt).length,
      notifications: notifications.slice(0, 50).map((entry) => ({
        id: entry.id,
        type: entry.type,
        summary: entry.summary,
        targetId: entry.targetId,
        createdAt: entry.createdAt,
        readAt: entry.readAt,
        actor: accountSummary(data.users.find((user) => user.id === entry.actorId)),
      })),
    }
  })

  app.post('/api/notifications/read', { preHandler: authenticate }, async (request) => (
    updateDatabase((data) => {
      const now = new Date().toISOString()
      let updated = 0
      for (const notification of data.notifications) {
        if (notification.userId === request.account.id && !notification.readAt) {
          notification.readAt = now
          updated += 1
        }
      }
      return { updated }
    })
  ))

  app.get('/api/activity', { preHandler: authenticate }, async (request) => {
    const data = await readDatabase()
    const visibleUsers = new Set([request.account.id])
    for (const friendship of data.friendships) {
      if (friendship.userId === request.account.id) visibleUsers.add(friendship.friendId)
      if (friendship.friendId === request.account.id) visibleUsers.add(friendship.userId)
    }
    return data.activities
      .filter((entry) => visibleUsers.has(entry.actorId))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, 50)
      .map((entry) => ({
        id: entry.id,
        type: entry.type,
        targetId: entry.targetId ?? null,
        targetTitle: entry.targetTitle ?? null,
        groupId: entry.groupId ?? null,
        groupName: entry.groupName ?? null,
        createdAt: entry.createdAt,
        actor: accountSummary(data.users.find((user) => user.id === entry.actorId)),
      }))
      .filter((entry) => entry.actor)
  })
}
