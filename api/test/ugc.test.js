import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const dataDirectory = await mkdtemp(join(tmpdir(), 'golast-ugc-test-'))
Object.assign(process.env, {
  GOLAST_DATA_DIR: dataDirectory,
  HOST: '127.0.0.1',
  JWT_SECRET: 'ugc-test-secret-with-more-than-thirty-two-characters',
  NODE_ENV: 'production',
  PORT: '0',
})

const [{ app }, { updateDatabase }] = await Promise.all([
  import('../src/server.js'),
  import('../src/db.js'),
])

function multipartPayload(metadata, filename, content) {
  const boundary = 'golast-test-boundary'
  const payload = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="metadata"\r\n\r\n${JSON.stringify(metadata)}\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`),
    content,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ])
  return {
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload,
  }
}

function createGlb(document) {
  const json = Buffer.from(JSON.stringify(document))
  const paddedLength = Math.ceil(json.length / 4) * 4
  const jsonChunk = Buffer.alloc(paddedLength, 0x20)
  json.copy(jsonChunk)
  const header = Buffer.alloc(20)
  header.write('glTF', 0, 'ascii')
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(header.length + jsonChunk.length, 8)
  header.writeUInt32LE(jsonChunk.length, 12)
  header.writeUInt32LE(0x4e4f534a, 16)
  return Buffer.concat([header, jsonChunk])
}

test('UGC files remain private until a moderator uses a one-time review link', async (context) => {
  context.after(async () => {
    await app.close()
    await rm(dataDirectory, { recursive: true, force: true })
  })

  const registration = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { username: 'ugcplayer', password: 'secure-password-123' },
  })
  assert.equal(registration.statusCode, 201)
  const { token, user } = registration.json()
  await updateDatabase((data) => {
    data.users.find((candidate) => candidate.id === user.id).role = 'admin'
  })
  const authorization = { authorization: `Bearer ${token}` }

  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lJ8AAAAASUVORK5CYII=', 'base64')
  const imageUploadData = multipartPayload({
    title: 'Test decal',
    description: 'A pending decal for the review flow.',
    assetType: 'decal',
    rigs: ['R6', 'R15'],
  }, 'decal.png', image)
  const imageUpload = await app.inject({
    method: 'POST',
    url: '/api/ugc',
    headers: { ...imageUploadData.headers, ...authorization },
    payload: imageUploadData.payload,
  })
  assert.equal(imageUpload.statusCode, 202)
  const imageItem = imageUpload.json()
  assert.equal(imageItem.status, 'pending-review')

  const unpublished = await app.inject({ method: 'GET', url: '/api/catalog/items' })
  assert.deepEqual(unpublished.json(), [])

  const scriptUploadData = multipartPayload({
    title: 'Safe Goa snippet',
    description: 'A text-only Luau script asset.',
    assetType: 'script',
    rigs: ['R6', 'R15'],
    dialect: 'luau',
  }, 'snippet.luau', Buffer.from('print("hello")\n'))
  const scriptUpload = await app.inject({
    method: 'POST',
    url: '/api/ugc',
    headers: { ...scriptUploadData.headers, ...authorization },
    payload: scriptUploadData.payload,
  })
  assert.equal(scriptUpload.statusCode, 202)
  const scriptItem = scriptUpload.json()

  const glbDocument = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: 0 }],
    scenes: [{ nodes: [] }],
    scene: 0,
  }
  const modelUploadData = multipartPayload({
    title: 'Test model',
    description: 'A static glTF asset.',
    assetType: 'model3d',
    rigs: ['R15'],
  }, 'model.glb', createGlb(glbDocument))
  const modelUpload = await app.inject({
    method: 'POST',
    url: '/api/ugc',
    headers: { ...modelUploadData.headers, ...authorization },
    payload: modelUploadData.payload,
  })
  assert.equal(modelUpload.statusCode, 202)
  assert.equal(modelUpload.json().assetType, 'model3d')

  const externalModelData = multipartPayload({
    title: 'External model',
    assetType: 'model3d',
    rigs: ['R15'],
  }, 'external.glb', createGlb({
    asset: { version: '2.0' },
    buffers: [{ uri: 'https://example.invalid/model.bin', byteLength: 0 }],
  }))
  const externalModel = await app.inject({
    method: 'POST',
    url: '/api/ugc',
    headers: { ...externalModelData.headers, ...authorization },
    payload: externalModelData.payload,
  })
  assert.equal(externalModel.statusCode, 400)

  const moderationQueue = await app.inject({
    method: 'GET',
    url: '/api/moderation/ugc',
    headers: authorization,
  })
  assert.equal(moderationQueue.json().length, 3)

  const linkResponse = await app.inject({
    method: 'POST',
    url: `/api/moderation/ugc/${imageItem.id}/link`,
    headers: authorization,
  })
  assert.equal(linkResponse.statusCode, 201)
  assert.match(linkResponse.json().reviewUrl, /\/moderation\/review\//)
  const reviewToken = new URL(linkResponse.json().reviewUrl).pathname.split('/').pop()

  const reviewPage = await app.inject({
    method: 'GET',
    url: `/api/moderation/review/${reviewToken}`,
    headers: authorization,
  })
  assert.equal(reviewPage.statusCode, 200)
  assert.equal(reviewPage.json().id, imageItem.id)

  const approval = await app.inject({
    method: 'POST',
    url: `/api/moderation/review/${reviewToken}`,
    headers: authorization,
    payload: { decision: 'approve', notes: 'Approved for the catalog.' },
  })
  assert.equal(approval.statusCode, 200)
  assert.equal(approval.json().status, 'approved')

  const replay = await app.inject({
    method: 'POST',
    url: `/api/moderation/review/${reviewToken}`,
    headers: authorization,
    payload: { decision: 'approve', notes: '' },
  })
  assert.equal(replay.statusCode, 404)

  const catalog = await app.inject({ method: 'GET', url: '/api/catalog/items?type=decal' })
  assert.equal(catalog.statusCode, 200)
  assert.deepEqual(catalog.json().map((item) => item.id), [imageItem.id])

  const asset = await app.inject({ method: 'GET', url: imageItem.assetUrl })
  assert.equal(asset.statusCode, 200)
  assert.equal(asset.headers['x-content-type-options'], 'nosniff')
  assert.equal(asset.headers['content-type'], 'image/png')
  assert.deepEqual(asset.rawPayload, image)

  const scriptAsset = await app.inject({
    method: 'GET',
    url: scriptItem.assetUrl,
    headers: authorization,
  })
  assert.equal(scriptAsset.statusCode, 200)
  assert.match(scriptAsset.headers['content-type'], /^text\/plain/)
  assert.match(scriptAsset.headers['content-disposition'], /^attachment/)
})
