import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const dataDirectory = await mkdtemp(join(tmpdir(), 'golast-social-test-'))
Object.assign(process.env, {
  GOLAST_DATA_DIR: dataDirectory,
  HOST: '127.0.0.1',
  JWT_SECRET: 'social-test-secret-with-more-than-thirty-two-characters',
  NODE_ENV: 'production',
  PORT: '0',
})

const { app } = await import('../src/server.js')

test('profiles, friend requests, presence, messages, and blocks are account-backed', async (context) => {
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

  const first = await register('socialfirst')
  const second = await register('socialsecond')

  const profileResponse = await app.inject({
    method: 'PUT',
    url: '/api/profile',
    headers: { authorization: `Bearer ${first.token}` },
    payload: { displayName: 'First Player', bio: 'Building worlds.', theme: 'classic' },
  })
  assert.equal(profileResponse.statusCode, 200)
  assert.equal(profileResponse.json().user.displayName, 'First Player')
  assert.equal(profileResponse.json().user.preferences.theme, 'classic')

  const avatarResponse = await app.inject({
    method: 'PUT',
    url: '/api/profile/avatar',
    headers: { authorization: `Bearer ${first.token}` },
    payload: {
      rig: 'R15',
      bodyColors: {
        head: '#f2c9a5',
        torso: '#3b82f6',
        leftArm: '#f2c9a5',
        rightArm: '#f2c9a5',
        leftLeg: '#334155',
        rightLeg: '#334155',
      },
      itemIds: [],
    },
  })
  assert.equal(avatarResponse.statusCode, 200)
  assert.equal(avatarResponse.json().user.avatar.rig, 'R15')

  const searchResponse = await app.inject({
    method: 'GET',
    url: '/api/users/search?q=socialsec',
    headers: { authorization: `Bearer ${first.token}` },
  })
  assert.equal(searchResponse.statusCode, 200)
  assert.equal(searchResponse.json()[0].id, second.user.id)

  const presenceResponse = await app.inject({
    method: 'POST',
    url: '/api/presence',
    headers: { authorization: `Bearer ${second.token}` },
  })
  assert.equal(presenceResponse.statusCode, 200)

  const requestResponse = await app.inject({
    method: 'POST',
    url: '/api/friends/requests',
    headers: { authorization: `Bearer ${first.token}` },
    payload: { userId: second.user.id },
  })
  assert.equal(requestResponse.statusCode, 201)
  const requestId = requestResponse.json().id

  const incomingResponse = await app.inject({
    method: 'GET',
    url: '/api/friends/requests',
    headers: { authorization: `Bearer ${second.token}` },
  })
  assert.equal(incomingResponse.json().incoming[0].user.id, first.user.id)

  const acceptResponse = await app.inject({
    method: 'POST',
    url: `/api/friends/requests/${requestId}/accept`,
    headers: { authorization: `Bearer ${second.token}` },
  })
  assert.equal(acceptResponse.statusCode, 200)

  const friendsResponse = await app.inject({
    method: 'GET',
    url: '/api/friends',
    headers: { authorization: `Bearer ${first.token}` },
  })
  assert.equal(friendsResponse.json()[0].presence.status, 'online')

  const messageResponse = await app.inject({
    method: 'POST',
    url: `/api/messages/${second.user.id}`,
    headers: { authorization: `Bearer ${first.token}` },
    payload: { text: 'Hello there.' },
  })
  assert.equal(messageResponse.statusCode, 201)

  const conversationResponse = await app.inject({
    method: 'GET',
    url: `/api/messages/${first.user.id}`,
    headers: { authorization: `Bearer ${second.token}` },
  })
  assert.equal(conversationResponse.json().messages[0].text, 'Hello there.')

  const blockResponse = await app.inject({
    method: 'POST',
    url: `/api/blocks/${second.user.id}`,
    headers: { authorization: `Bearer ${first.token}` },
  })
  assert.equal(blockResponse.statusCode, 200)

  const hiddenConversation = await app.inject({
    method: 'GET',
    url: `/api/messages/${second.user.id}`,
    headers: { authorization: `Bearer ${first.token}` },
  })
  assert.equal(hiddenConversation.statusCode, 404)

  const blockedRequest = await app.inject({
    method: 'POST',
    url: '/api/friends/requests',
    headers: { authorization: `Bearer ${second.token}` },
    payload: { userId: first.user.id },
  })
  assert.equal(blockedRequest.statusCode, 403)
})
