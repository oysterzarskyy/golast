const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('gopLauncher', {
  selectProject: () => ipcRenderer.invoke('select-project'),
  loadProject: (filePath) => ipcRenderer.invoke('load-project', filePath),
  launchProject: (filePath) => ipcRenderer.invoke('launch-project', filePath),
  openProjectFolder: (filePath) => ipcRenderer.invoke('open-project-folder', filePath),
  onProjectOpened: (callback) => {
    const listener = (_event, filePath) => callback(filePath)
    ipcRenderer.on('project-opened', listener)
    return () => ipcRenderer.removeListener('project-opened', listener)
  },
})
