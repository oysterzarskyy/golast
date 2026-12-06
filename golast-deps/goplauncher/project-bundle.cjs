'use strict'

const { closeSync, fstatSync, openSync, readSync, statSync } = require('node:fs')
const path = require('node:path')
const { deflateRawSync, inflateRawSync } = require('node:zlib')

const protocolPrefix = 'GOPL1.'
const maxProjectBundleBytes = 128 * 1024
const maxManifestBytes = 1024 * 1024

function isAbsoluteManifestPath(value) {
  return path.isAbsolute(value) || path.win32.isAbsolute(value)
}

function resolveInside(root, relativePath, fieldName) {
  if (typeof relativePath !== 'string' || relativePath.length > 2048 || isAbsoluteManifestPath(relativePath)) {
    throw new Error(`${fieldName} must be a relative path of 2048 characters or fewer.`)
  }
  const resolved = path.resolve(root, relativePath || '.')
  const relative = path.relative(root, resolved)
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`${fieldName} must stay inside the project root.`)
  }
  return resolved
}

function validateManifest(project, bundleDirectory) {
  if (
    !project
    || typeof project !== 'object'
    || Array.isArray(project)
    || project.version !== 1
    || typeof project.name !== 'string'
    || !project.name.trim()
    || project.name.length > 80
    || !Array.isArray(project.tasks)
    || project.tasks.length < 1
    || project.tasks.length > 8
  ) {
    throw new Error('The project bundle has an invalid or unsupported manifest.')
  }

  const projectRootPath = project.root === undefined ? '.' : project.root
  if (typeof projectRootPath !== 'string' || projectRootPath.length > 2048 || isAbsoluteManifestPath(projectRootPath)) {
    throw new Error('Project root must be a relative path of 2048 characters or fewer.')
  }
  const root = path.resolve(bundleDirectory, projectRootPath || '.')
  const tasks = project.tasks.map((task) => {
    if (
      !task
      || typeof task !== 'object'
      || typeof task.label !== 'string'
      || !task.label.trim()
      || task.label.length > 80
      || typeof task.command !== 'string'
      || !task.command.trim()
      || task.command.length > 128
      || task.command.includes('\0')
      || !Array.isArray(task.args)
      || task.args.length > 64
    ) {
      throw new Error('The project manifest contains an invalid task.')
    }
    if (task.args.some((argument) => (
      typeof argument !== 'string'
      || argument.length > 2048
      || argument.includes('\0')
    ))) {
      throw new Error('Task arguments must be strings of 2048 characters or fewer.')
    }
    const cwd = resolveInside(root, task.cwd === undefined ? '.' : task.cwd, 'Task working directory')
    return { label: task.label, command: task.command, args: task.args, cwd }
  })

  let projectUrl = ''
  if (project.projectUrl !== undefined && project.projectUrl !== '') {
    if (typeof project.projectUrl !== 'string' || project.projectUrl.length > 2048) {
      throw new Error('Project URL must be a string of 2048 characters or fewer.')
    }
    let url
    try {
      url = new URL(project.projectUrl)
    } catch {
      throw new Error('Project URL must be a valid HTTP or HTTPS URL.')
    }
    if (!['http:', 'https:'].includes(url.protocol)) {
      throw new Error('Project URL must use HTTP or HTTPS.')
    }
    projectUrl = url.toString()
  }

  return { name: project.name, root, tasks, projectUrl }
}

function readBoundedBundle(filePath) {
  if (typeof filePath !== 'string' || !filePath.toLowerCase().endsWith('.gle')) {
    throw new Error('Choose a .gle project file.')
  }
  if (!statSync(filePath).isFile()) throw new Error('Project bundle must be a regular file.')
  const descriptor = openSync(filePath, 'r')
  try {
    if (!fstatSync(descriptor).isFile()) throw new Error('Project bundle must be a regular file.')
    const buffer = Buffer.allocUnsafe(maxProjectBundleBytes + 1)
    let length = 0
    while (length < buffer.length) {
      const bytesRead = readSync(descriptor, buffer, length, buffer.length - length, null)
      if (bytesRead === 0) break
      length += bytesRead
    }
    if (length > maxProjectBundleBytes) throw new Error('Project bundle is too large.')
    return buffer.toString('utf8', 0, length).trim()
  } finally {
    closeSync(descriptor)
  }
}

function decodeProjectFile(filePath) {
  const encoded = readBoundedBundle(filePath)
  const encodedPayload = encoded.slice(protocolPrefix.length)
  if (!encoded.startsWith(protocolPrefix) || !/^[A-Za-z0-9_-]+$/.test(encodedPayload)) {
    throw new Error('This is not a supported GopLauncher project file.')
  }

  let project
  try {
    const compressed = Buffer.from(encodedPayload, 'base64url')
    project = JSON.parse(inflateRawSync(compressed, { maxOutputLength: maxManifestBytes }).toString('utf8'))
  } catch {
    throw new Error('The project bundle is damaged or could not be decoded.')
  }

  return validateManifest(project, path.dirname(filePath))
}

function encodeProjectBundle(project, bundleDirectory) {
  const directory = path.resolve(bundleDirectory || process.cwd())
  const manifest = validateManifest(project, directory)
  const serializable = {
    version: 1,
    name: manifest.name,
    root: project.root === undefined ? '.' : project.root,
    ...(manifest.projectUrl ? { projectUrl: manifest.projectUrl } : {}),
    tasks: project.tasks.map((task) => ({
      label: task.label,
      command: task.command,
      args: task.args,
      ...(task.cwd === undefined ? {} : { cwd: task.cwd }),
    })),
  }
  const json = Buffer.from(JSON.stringify(serializable))
  if (json.length > maxManifestBytes) throw new Error('Project manifest exceeds the 1 MiB decompressed limit.')
  const bundle = `${protocolPrefix}${deflateRawSync(json).toString('base64url')}\n`
  if (Buffer.byteLength(bundle) > maxProjectBundleBytes) {
    throw new Error(`Project bundle exceeds the ${maxProjectBundleBytes} byte launcher limit.`)
  }
  return bundle
}

module.exports = {
  decodeProjectFile,
  encodeProjectBundle,
  maxManifestBytes,
  maxProjectBundleBytes,
  protocolPrefix,
}
