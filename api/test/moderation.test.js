import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const dataDirectory = await mkdtemp(join(tmpdir(), 'golast-api-test-'))
Object.assign(process.env, {
  GOLAST_DATA_DIR: dataDirectory,
  HOST: '127.0.0.1',
  JWT_SECRET: 'test-secret-with-more-than-thirty-two-characters',
  NODE_ENV: 'production',
  PORT: '0',
})
for (const name of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'MODERATION_ALERT_TO']) {
  delete process.env[name]
}

const [{ app }, databaseService] = await Promise.all([
  import('../src/server.js'),
  import('../src/databaseService.js'),
])

test('security reports are saved for review and bans are visible on login', async (context) => {
  context.after(async () => {
    await app.close()
    await rm(dataDirectory, { recursive: true, force: true })
  })

  const gamesResponse = await app.inject({ method: 'GET', url: '/api/games' })
  assert.equal(gamesResponse.statusCode, 200)
  assert.deepEqual(gamesResponse.json(), [])

  const registration = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { username: 'testplayer', password: 'secure-password-123' },
  })
  assert.equal(registration.statusCode, 201)
  const session = registration.json()

  const reportResponse = await app.inject({
    method: 'POST',
    url: '/api/security/reports',
    headers: { authorization: `Bearer ${session.token}` },
    payload: {
      category: 'client-error',
      details: 'A reported integrity check did not match the installed client.',
    },
  })
  assert.equal(reportResponse.statusCode, 202)
  const report = await databaseService.GetAsync('SecurityReports', reportResponse.json().reportId)
  assert.equal(report.status, 'pending-review')
  assert.equal(report.accountId, session.user.id)
  assert.equal(reportResponse.json().alertSent, false)

  const ban = {
    accountId: session.user.id,
    reason: 'Repeated client integrity violations',
    note: 'Appeals can be sent to support.',
    timestamp: '2026-12-06T00:00:00.000Z',
    moderatorId: 'moderator-test',
  }
  await databaseService.SetAsync('BannedAccounts', session.user.id, ban)

  const loginResponse = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { username: 'testplayer', password: 'secure-password-123' },
  })
  assert.equal(loginResponse.statusCode, 403)
  assert.equal(loginResponse.json().code, 'ACCOUNT_BANNED')
  assert.equal(loginResponse.json().moderation.reason, ban.reason)

  const existingSessionResponse = await app.inject({
    method: 'GET',
    url: '/api/auth/me',
    headers: { authorization: `Bearer ${session.token}` },
  })
  assert.equal(existingSessionResponse.statusCode, 403)
  assert.equal(existingSessionResponse.json().moderation.note, ban.note)
})
