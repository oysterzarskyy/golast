import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const dataDirectory = await mkdtemp(join(tmpdir(), 'golast-fork-test-'))
Object.assign(process.env, {
  GOLAST_DATA_DIR: dataDirectory,
  HOST: '127.0.0.1',
  JWT_SECRET: 'fork-test-secret-with-more-than-thirty-two-characters',
  NODE_ENV: 'production',
  PORT: '0',
})

const { app } = await import('../src/server.js')

test('forking a public world copies its scene and awards one account badge', async (context) => {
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

  const creator = await register('forkcreator')
  const player = await register('forkplayer')
  const part = {
    id: 'starter-block',
    name: 'Starter block',
    shape: 'block',
    x: 0,
    y: 1,
    z: 0,
    scaleX: 2,
    scaleY: 1,
    scaleZ: 2,
    color: '#789abc',
    roughness: 0.3,
    metalness: 0.6,
    clearcoat: 0.2,
  }
  const published = await app.inject({
    method: 'POST',
    url: '/api/games',
    headers: { authorization: `Bearer ${creator.token}` },
    payload: {
      title: 'Starter world',
      description: 'A starter world to fork and customize.',
      genre: 'Building',
      scene: [part],
    },
  })
  assert.equal(published.statusCode, 201)

  const fork = await app.inject({
    method: 'POST',
    url: `/api/games/${published.json().id}/fork`,
    headers: { authorization: `Bearer ${player.token}` },
  })
  assert.equal(fork.statusCode, 201)
  const forkResult = fork.json()
  assert.notEqual(forkResult.game.id, published.json().id)
  assert.equal(forkResult.game.creatorId, player.user.id)
  assert.deepEqual(forkResult.game.forkedFrom, { id: published.json().id, title: 'Starter world' })
  assert.deepEqual(forkResult.game.scene[0], part)
  assert.equal(forkResult.awardedBadge, true)
  assert.equal(forkResult.user.badges[0].id, 'world-forker')

  const secondFork = await app.inject({
    method: 'POST',
    url: `/api/games/${published.json().id}/fork`,
    headers: { authorization: `Bearer ${player.token}` },
  })
  assert.equal(secondFork.statusCode, 201)
  assert.equal(secondFork.json().awardedBadge, false)
  assert.equal(secondFork.json().user.badges.length, 1)

  const profile = await app.inject({ method: 'GET', url: `/api/users/${player.user.id}` })
  assert.equal(profile.json().user.badges[0].name, 'World Forker')
})
