'use strict'

const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const {
  decodeProjectFile,
  encodeProjectBundle,
  maxProjectBundleBytes,
} = require('./project-bundle.cjs')

test('project bundle codec round-trips a bounded manifest and resolves task paths', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'golast-bundle-'))
  try {
    const projectPath = path.join(directory, 'project.gle')
    const project = {
      version: 1,
      name: 'Test Project',
      root: '.',
      projectUrl: 'https://example.test/play',
      tasks: [{ label: 'API', command: 'node', args: ['server.js'], cwd: 'api' }],
    }
    writeFileSync(projectPath, encodeProjectBundle(project, directory), 'utf8')
    const decoded = decodeProjectFile(projectPath)
    assert.equal(decoded.name, project.name)
    assert.equal(decoded.root, directory)
    assert.equal(decoded.tasks[0].cwd, path.join(directory, 'api'))
    assert.equal(decoded.projectUrl, project.projectUrl)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('project bundle codec rejects path traversal and oversized bundles', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'golast-bundle-'))
  try {
    assert.throws(() => encodeProjectBundle({
      version: 1,
      name: 'Traversal',
      tasks: [{ label: 'bad', command: 'node', args: [], cwd: '../outside' }],
    }, directory), /inside the project root/)

    const noisy = Array.from({ length: 64 }, () => randomBytes(1536).toString('base64').slice(0, 2048))
    assert.throws(() => encodeProjectBundle({
      version: 1,
      name: 'Large',
      tasks: [{ label: 'data', command: 'node', args: noisy }],
    }, directory), new RegExp(`${maxProjectBundleBytes} byte launcher limit`))
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
