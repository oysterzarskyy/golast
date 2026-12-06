const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron')
const { spawn } = require('node:child_process')
const fs = require('node:fs/promises')
const path = require('node:path')

const projectBundleModule = app.isPackaged
  ? path.join(process.resourcesPath, 'golast-deps', 'goplauncher', 'project-bundle.cjs')
  : path.join(__dirname, '../../golast-deps/goplauncher/project-bundle.cjs')
const { decodeProjectFile } = require(projectBundleModule)
let mainWindow
let pendingProjectPath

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
