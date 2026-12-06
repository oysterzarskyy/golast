import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const dataDirectory = await mkdtemp(join(tmpdir(), 'golast-community-test-'))
Object.assign(process.env, {
  GOLAST_DATA_DIR: dataDirectory,
  HOST: '127.0.0.1',
  JWT_SECRET: 'community-test-secret-with-more-than-thirty-two-characters',
  NODE_ENV: 'production',
  PORT: '0',
})

const { app } = await import('../src/server.js')

test('groups, membership, notifications, and community activity are account-backed', async (context) => {
  context.after(async () => {
    await app.close()
    await rm(dataDirectory, { recursive: true, force: true })
  })

  async function register(username) {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { username, password: 'secure-password-123' },
    })
    assert.equal(response.statusCode, 201)
    return response.json()
  }

  const owner = await register('groupowner')
  const member = await register('groupmember')
  const outsider = await register('groupoutsider')

  const createResponse = await app.inject({
    method: 'POST',
    url: '/api/groups',
    headers: { authorization: `Bearer ${owner.token}` },
    payload: { name: 'World Builders', description: 'Make something great.' },
  })
  assert.equal(createResponse.statusCode, 201)
  const group = createResponse.json()
  assert.equal(group.memberCount, 1)
  assert.equal(group.isMember, true)

  const duplicateResponse = await app.inject({
    method: 'POST',
    url: '/api/groups',
    headers: { authorization: `Bearer ${owner.token}` },
    payload: { name: 'world builders' },
  })
  assert.equal(duplicateResponse.statusCode, 409)

  const joinResponse = await app.inject({
    method: 'POST',
    url: `/api/groups/${group.id}/join`,
    headers: { authorization: `Bearer ${member.token}` },
  })
  assert.equal(joinResponse.statusCode, 200)
  assert.equal(joinResponse.json().memberCount, 2)

  const detailResponse = await app.inject({
    method: 'GET',
    url: `/api/groups/${group.id}`,
    headers: { authorization: `Bearer ${member.token}` },
  })
  assert.equal(detailResponse.json().members.length, 2)
  assert.equal(detailResponse.json().isMember, true)

  const outsiderList = await app.inject({ method: 'GET', url: '/api/groups' })
  assert.equal(outsiderList.json()[0].isMember, false)

  const ownerNotifications = await app.inject({
    method: 'GET',
    url: '/api/notifications',
    headers: { authorization: `Bearer ${owner.token}` },
  })
  assert.equal(ownerNotifications.json().unreadCount, 1)
  assert.equal(ownerNotifications.json().notifications[0].actor.id, member.user.id)

  const readResponse = await app.inject({
    method: 'POST',
    url: '/api/notifications/read',
    headers: { authorization: `Bearer ${owner.token}` },
  })
  assert.equal(readResponse.json().updated, 1)

  const activityResponse = await app.inject({
    method: 'GET',
    url: '/api/activity',
    headers: { authorization: `Bearer ${member.token}` },
  })
  assert.equal(activityResponse.statusCode, 200)
  assert.ok(activityResponse.json().some((entry) => entry.type === 'group-joined' && entry.groupId === group.id))

  const unauthorizedDelete = await app.inject({
    method: 'DELETE',
    url: `/api/groups/${group.id}`,
    headers: { authorization: `Bearer ${outsider.token}` },
  })
  assert.equal(unauthorizedDelete.statusCode, 403)

  const leaveResponse = await app.inject({
    method: 'DELETE',
    url: `/api/groups/${group.id}/membership`,
    headers: { authorization: `Bearer ${member.token}` },
  })
  assert.equal(leaveResponse.statusCode, 200)

  const deleteResponse = await app.inject({
    method: 'DELETE',
    url: `/api/groups/${group.id}`,
    headers: { authorization: `Bearer ${owner.token}` },
  })
  assert.equal(deleteResponse.statusCode, 200)
  const missingGroup = await app.inject({ method: 'GET', url: `/api/groups/${group.id}` })
  assert.equal(missingGroup.statusCode, 404)
})
