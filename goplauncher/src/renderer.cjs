const browseButton = document.querySelector('#browse-project')
const launchButton = document.querySelector('#launch-project')
const folderButton = document.querySelector('#open-folder')
const projectName = document.querySelector('#project-name')
const projectPath = document.querySelector('#project-path')
const taskList = document.querySelector('#task-list')
const toast = document.querySelector('#toast')
let selectedPath = null
let toastTimer

function notify(message, isError = false) {
  toast.textContent = message
  toast.classList.toggle('error', isError)
  toast.classList.add('visible')
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 3600)
}

async function selectProject(filePath) {
  if (!filePath) return
  try {
    const project = await window.gopLauncher.loadProject(filePath)
    selectedPath = project.filePath
    projectName.textContent = project.name
    projectPath.textContent = project.root
    taskList.replaceChildren(...project.tasks.map((task) => {
      const row = document.createElement('div')
      row.className = 'task-row'
      const icon = document.createElement('span')
      icon.className = 'task-icon'
      icon.textContent = '↗'
      const details = document.createElement('div')
      details.className = 'task-details'
      const label = document.createElement('strong')
      label.textContent = task.label
      const command = document.createElement('code')
      command.textContent = `${task.command} ${task.args.join(' ')}`
      details.append(label, command)
      const state = document.createElement('span')
      state.className = 'task-state'
      state.textContent = 'READY'
      row.append(icon, details, state)
      return row
    }))
    launchButton.disabled = false
    folderButton.disabled = false
    notify('Project bundle decoded and ready.')
  } catch (error) {
    selectedPath = null
    projectName.textContent = 'No project selected'
    projectPath.textContent = 'Browse for a .gle file or open one with GopLauncher.'
    taskList.replaceChildren()
    launchButton.disabled = true
    folderButton.disabled = true
    notify(error.message || 'Could not open this project bundle.', true)
  }
}

browseButton.addEventListener('click', async () => selectProject(await window.gopLauncher.selectProject()))
launchButton.addEventListener('click', async () => {
  if (!selectedPath) return
  launchButton.disabled = true
  launchButton.innerHTML = '<span>…</span> Starting project'
  try {
    const result = await window.gopLauncher.launchProject(selectedPath)
    if (result.cancelled) notify('Launch cancelled.')
    else notify(`${result.name} started · ${result.processes.length} service${result.processes.length === 1 ? '' : 's'} running.`)
  } catch (error) {
    notify(error.message || 'Could not start this project.', true)
  } finally {
    launchButton.disabled = !selectedPath
    launchButton.innerHTML = '<span>▶</span> Launch project'
  }
})
folderButton.addEventListener('click', async () => {
  if (!selectedPath) return
  const error = await window.gopLauncher.openProjectFolder(selectedPath)
  if (error) notify(error, true)
})
window.gopLauncher.onProjectOpened(selectProject)
