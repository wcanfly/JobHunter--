import { app, shell, BrowserWindow, session } from 'electron'
import { join } from 'path'
import { writeFileSync } from 'fs'
import { initDatabase } from './db'
import { registerIpcHandlers } from './ipc'

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // 把渲染进程的报错/警告转发到主进程终端，便于开发期排查
  mainWindow.webContents.on('console-message', (_e, level, message) => {
    if (level >= 2) console.log(`[renderer:${level}] ${message}`)
  })
  mainWindow.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error(`[renderer] did-fail-load: ${code} ${desc}`)
  })

  // 外链用系统浏览器打开，不在应用内跳转
  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  try {
    await initDatabase()
  } catch (e) {
    try {
      const msg = e instanceof Error ? (e.stack ?? e.message) : String(e)
      writeFileSync(join(app.getPath('temp'), 'job-hunter-error.log'), msg)
    } catch {
      // 忽略日志写入失败
    }
  }
  registerIpcHandlers()

  // 放行麦克风权限（AI 模拟面试录音用）
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === 'media') return callback(true)
    callback(false)
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
