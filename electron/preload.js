const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  // App
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  onNavigate: (callback) => {
    const listener = (_event, route) => callback(route)
    ipcRenderer.on('app:navigate', listener)
    return () => ipcRenderer.removeListener('app:navigate', listener)
  },
  getUpdateState: () => ipcRenderer.invoke('updater:get-state'),
  onUpdateState: (callback) => {
    const listener = (_event, state) => callback(state)
    ipcRenderer.on('updater:state', listener)
    return () => ipcRenderer.removeListener('updater:state', listener)
  },
  getProductImages: (reference) => ipcRenderer.invoke('products:get-images', reference),
  getProductImageKeyStatus: () => ipcRenderer.invoke('products:image-key-status'),
  saveProductImageKey: (key) => ipcRenderer.invoke('products:save-image-key', key),

  // Auth / session
  login: (data) => ipcRenderer.invoke('login', data),
  logout: () => ipcRenderer.invoke('logout'),
  getSession: () => ipcRenderer.invoke('get-session'),

  // Windows
  openShow: (payload) => ipcRenderer.invoke('openShow', payload),
  open: (preload) => ipcRenderer.invoke('open', preload),
  close: () => ipcRenderer.invoke('close'),
  minimizeWindow: (piece) => ipcRenderer.send('window-minimize', piece),
  isWindowMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  maximizeWindow: () => ipcRenderer.send('window-maximize'),
  closeWindow: () => ipcRenderer.send('window-close'),
  restoreWindow: () => ipcRenderer.send('window-restore'),
  user: (payload) => ipcRenderer.invoke('user', payload),
  showError: (message) => ipcRenderer.invoke('show-error', message),

  // Fired by the main process when this window is maximized/unmaximized.
  // Returns an unsubscribe function so the renderer can clean up.
  onWindowMaximized: (callback) => {
    const listener = (_event, isMaximized) => callback(isMaximized)
    ipcRenderer.on('window-maximized', listener)
    return () => ipcRenderer.removeListener('window-maximized', listener)
  },

  // Printing
  getPrinters: () => ipcRenderer.invoke('get-printers'),
  printPdf: (url, printerName, options) =>
    ipcRenderer.invoke('print-pdf-from-url', url, printerName, options),

  whatsappSendPdf: (url, opts) => ipcRenderer.invoke('whatsapp:send-pdf-from-url', url, opts),
  whatsappHasDesktop: () => ipcRenderer.invoke('whatsapp:has-desktop')
})
