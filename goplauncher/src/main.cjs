const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron')
const { spawn } = require('node:child_process')
const { inflateRawSync } = require('node:zlib')
const { readFileSync } = require('node:fs')
const fs = require('node:fs/promises')
const path = require('node:path')

const protocolPrefix = 'GOPL1.'
let mainWindow
let pendingProjectPath

function decodeProjectFile(filePath) {
  const encoded = readFileSync(filePath, 'utf8').trim()
  if (encoded.length > 128 * 1024) throw new Error('Project bundle is too large.')
  if (!encoded.startsWith(protocolPrefix) || !/^[A-Za-z0-9_-]+$/.test(encoded.slice(protocolPrefix.length))) {
    throw new Error('This is not a supported GopLauncher project file.')
  }
  let project
  try {
    const bytes = Buffer.from(encoded.slice(protocolPrefix.length), 'base64url')
    project = JSON.parse(inflateRawSync(bytes, { maxOutputLength: 1024 * 1024 }).toString('utf8'))
  } catch {
    throw new Error('The project bundle is damaged or could not be decoded.')
  }

  if (project.version !== 1 || typeof project.name !== 'string' || !project.name.trim() || project.name.length > 80 || !Array.isArray(project.tasks) || project.tasks.length < 1 || project.tasks.length > 8) {
    throw new Error('The project bundle has an invalid or unsupported manifest.')
  }
  if (project.root !== undefined && typeof project.root !== 'string') throw new Error('Project root must be a relative path.')
  const root = path.resolve(path.dirname(filePath), project.root || '.')
  const tasks = project.tasks.map((task) => {
    if (!task || typeof task.label !== 'string' || !task.label.trim() || task.label.length > 80 || typeof task.command !== 'string' || !task.command.trim() || task.command.length > 128 || !Array.isArray(task.args) || task.args.length > 64) {
      throw new Error('The project manifest contains an invalid task.')
    }
    const cwd = path.resolve(root, typeof task.cwd === 'string' ? task.cwd : '.')
    const relative = path.relative(root, cwd)
    if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Task working directories must stay inside the project root.')
    if (task.args.some((argument) => typeof argument !== 'string' || argument.length > 2048)) throw new Error('Task arguments must be strings of 2048 characters or fewer.')
    return { label: task.label, command: task.command, args: task.args, cwd }
  })

  let projectUrl = ''
  if (project.projectUrl) {
    const url = new URL(project.projectUrl)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Project URL must use HTTP or HTTPS.')
    projectUrl = url.toString()
  }

  return { name: project.name, root, tasks, projectUrl }
}

function sendProjectPath(filePath) {
  pendingProjectPath = filePath
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('project-opened', filePath)
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 660,
    minWidth: 700,
    minHeight: 540,
    backgroundColor: '#111318',
    title: 'GopLauncher',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  mainWindow.setMenuBarVisibility(false)
  mainWindow.loadFile(path.join(__dirname, 'index.html'))
  mainWindow.webContents.once('did-finish-load', () => {
    if (pendingProjectPath) mainWindow.webContents.send('project-opened', pendingProjectPath)
  })
  mainWindow.on('closed', () => { mainWindow = null })
}

ipcMain.handle('select-project', async () => {
  const selection = await dialog.showOpenDialog(mainWindow, {
    title: 'Open GopLauncher project',
    properties: ['openFile'],
    filters: [{ name: 'GopLauncher project', extensions: ['gle'] }],
  })
  return selection.canceled ? null : selection.filePaths[0]
})

ipcMain.handle('load-project', async (_event, filePath) => {
  if (typeof filePath !== 'string' || !filePath.toLowerCase().endsWith('.gle')) throw new Error('Choose a .gle project file.')
  await fs.access(filePath)
  const project = decodeProjectFile(filePath)
  return { filePath, name: project.name, root: project.root, projectUrl: project.projectUrl, tasks: project.tasks.map(({ label, command, args }) => ({ label, command, args })) }
})

ipcMain.handle('launch-project', async (_event, filePath) => {
  const project = decodeProjectFile(filePath)
  const detail = project.tasks.map((task) => `• ${task.label}: ${task.command} ${task.args.join(' ')}`).join('\n')
  const confirmation = await dialog.showMessageBox(mainWindow, {
    type: 'warning',
    title: `Launch ${project.name}?`,
    message: 'Only launch project bundles you trust.',
    detail: `${project.root}\n\n${detail}`,
    buttons: ['Cancel', 'Launch project'],
    defaultId: 1,
    cancelId: 0,
    noLink: true,
  })
  if (confirmation.response !== 1) return { cancelled: true }

  const processes = []
  for (const task of project.tasks) {
    const command = process.platform === 'win32' && task.command.toLowerCase() === 'npm' ? 'npm.cmd' : task.command
    const child = spawn(command, task.args, {
      cwd: task.cwd,
      detached: true,
      stdio: 'ignore',
      shell: process.platform === 'win32',
      env: {
        ...process.env,
        PATH: [process.env.PATH, '/usr/local/bin', '/opt/homebrew/bin', '/usr/bin', '/bin'].filter(Boolean).join(path.delimiter),
      },
    })
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve)
      child.once('error', reject)
    })
    child.unref()
    processes.push({ label: task.label, pid: child.pid })
  }

  if (project.projectUrl) await shell.openExternal(project.projectUrl)
  return { name: project.name, processes, projectUrl: project.projectUrl }
})

ipcMain.handle('open-project-folder', async (_event, filePath) => {
  const project = decodeProjectFile(filePath)
  return shell.openPath(project.root)
})

const hasSingleInstance = app.requestSingleInstanceLock()
if (!hasSingleInstance) {
  app.quit()
} else {
  app.on('second-instance', (_event, commandLine) => {
    const projectPath = commandLine.find((argument) => argument.toLowerCase().endsWith('.gle'))
    if (projectPath) sendProjectPath(projectPath)
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })
  app.on('open-file', (event, filePath) => {
    event.preventDefault()
    sendProjectPath(filePath)
  })
  app.whenReady().then(() => {
    createWindow()
    const initialProjectPath = process.argv.find((argument) => argument.toLowerCase().endsWith('.gle'))
    if (initialProjectPath) sendProjectPath(initialProjectPath)
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
