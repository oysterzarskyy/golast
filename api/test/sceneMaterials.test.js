import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const dataDirectory = await mkdtemp(join(tmpdir(), 'golast-pbr-test-'))
Object.assign(process.env, {
  GOLAST_DATA_DIR: dataDirectory,
  HOST: '127.0.0.1',
  JWT_SECRET: 'pbr-test-secret-with-more-than-thirty-two-characters',
  NODE_ENV: 'production',
  PORT: '0',
})

const { app } = await import('../src/server.js')

test('scene materials persist bounded PBR values and default older scenes', async (context) => {
  context.after(async () => {
    await app.close()
    await rm(dataDirectory, { recursive: true, force: true })
  })

  const registration = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { username: 'pbrcreator', password: 'secure-password-123' },
  })
  assert.equal(registration.statusCode, 201)
  const { token } = registration.json()
  const headers = { authorization: `Bearer ${token}` }
  const basePart = {
    id: 'pbr-part',
    name: 'Metal panel',
    shape: 'block',
    x: 0,
    y: 1,
    z: 0,
    scaleX: 2,
    scaleY: 1,
    scaleZ: 2,
    color: '#789abc',
  }

  const legacyScene = await app.inject({
    method: 'POST',
    url: '/api/games',
    headers,
    payload: {
      title: 'Legacy scene',
      description: 'A scene without material properties.',
      genre: 'Building',
      scene: [basePart],
    },
  })
  assert.equal(legacyScene.statusCode, 201)
  assert.equal(legacyScene.json().scene[0].roughness, 0.72)
  assert.equal(legacyScene.json().scene[0].metalness, 0)

  const materialScene = await app.inject({
    method: 'POST',
    url: '/api/games',
    headers,
    payload: {
      title: 'Material scene',
      description: 'A scene with editable physically based material properties.',
      genre: 'Building',
      scene: [{ ...basePart, roughness: 0.15, metalness: 0.8, clearcoat: 0.6 }],
    },
  })
  assert.equal(materialScene.statusCode, 201)
  assert.deepEqual(
    ((await app.inject({ method: 'GET', url: `/api/games/${materialScene.json().id}` })).json().scene[0]),
    { ...basePart, roughness: 0.15, metalness: 0.8, clearcoat: 0.6 },
  )

  const invalidMaterial = await app.inject({
    method: 'POST',
    url: '/api/games',
    headers,
    payload: {
      title: 'Invalid scene',
      description: 'A scene with an out-of-range material value.',
      genre: 'Building',
      scene: [{ ...basePart, roughness: 1.1 }],
    },
  })
  assert.equal(invalidMaterial.statusCode, 400)
})
