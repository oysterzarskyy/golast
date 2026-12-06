const { app, BrowserWindow, dialog } = require('electron')
const { randomBytes } = require('node:crypto')
const { mkdir, readFile, writeFile } = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

let apiServer
let mainWindow
let serverPort
let closing = false

async function loadJwtSecret(directory) {
  const secretPath = path.join(directory, 'jwt-secret')
  try {
    const secret = (await readFile(secretPath, 'utf8')).trim()
    if (secret.length < 32) throw new Error('The saved local JWT secret is invalid.')
    return secret
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }

  const secret = randomBytes(48).toString('base64url')
  await writeFile(secretPath, secret, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
  return secret
}

async function startApi() {
  const dataDirectory = path.join(app.getPath('userData'), 'data')
  await mkdir(dataDirectory, { recursive: true })

  const apiDirectory = app.isPackaged
    ? path.join(process.resourcesPath, 'api')
    : path.resolve(__dirname, '../../api')
  const webDirectory = app.isPackaged
    ? path.join(process.resourcesPath, 'web')
    : path.resolve(__dirname, '../../web/dist')

  process.env.JWT_SECRET = await loadJwtSecret(app.getPath('userData'))
  process.env.NODE_ENV = 'production'
  process.env.HOST = '127.0.0.1'
  process.env.PORT = process.env.GOLAST_PORT || '4000'
  process.env.WEB_ORIGIN = `http://127.0.0.1:${process.env.PORT}`
  process.env.GOLAST_DATA_DIR = dataDirectory
  process.env.WEB_DIST_DIR = webDirectory

  const apiModule = await import(pathToFileURL(path.join(apiDirectory, 'src', 'server.js')).href)
  return apiModule.app
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#191a1c',
    title: 'Golast',
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  mainWindow.setMenuBarVisibility(false)
  mainWindow.once('ready-to-show', () => mainWindow.show())
  mainWindow.on('closed', () => { mainWindow = null })
  return mainWindow.loadURL(`http://127.0.0.1:${serverPort}`)
}

const hasSingleInstance = app.requestSingleInstanceLock()
if (!hasSingleInstance) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady()
    .then(async () => {
      apiServer = await startApi()
      serverPort = apiServer.server.address().port
      await createWindow()
    })
    .catch((error) => {
      dialog.showErrorBox('Golast could not start', error.message)
      app.quit()
    })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && apiServer) createWindow()
  })

  app.on('before-quit', (event) => {
    if (!apiServer || closing) return
    event.preventDefault()
    closing = true
    apiServer.close()
      .then(() => {
        apiServer = null
        app.quit()
      })
      .catch((error) => {
        dialog.showErrorBox('Golast could not shut down cleanly', error.message)
        app.exit(1)
      })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
