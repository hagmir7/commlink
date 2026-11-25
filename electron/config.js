const path = require('node:path')
const fs = require('node:fs')
const { app, safeStorage } = require('electron')

const imageKeyFile = () => path.join(app.getPath('userData'), 'product-images-key.bin')

function getProductImagesApiKey() {
  if (process.env.PRODUCT_IMAGES_API_KEY) return process.env.PRODUCT_IMAGES_API_KEY
  try {
    if (safeStorage.isEncryptionAvailable() && fs.existsSync(imageKeyFile())) {
      return safeStorage.decryptString(fs.readFileSync(imageKeyFile()))
    }
  } catch {
    // A key encrypted by another OS account must be configured again.
  }
  const configFile = path.join(app.getAppPath(), 'product-images.local.json')
  if (!fs.existsSync(configFile)) return ''
  try {
    return JSON.parse(fs.readFileSync(configFile, 'utf8')).apiKey || ''
  } catch {
    return ''
  }
}

function saveProductImagesApiKey(key) {
  if (typeof key !== 'string' || !key.trim() || key.length > 4096) {
    throw new Error('Clé API images invalide.')
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Le stockage sécurisé est indisponible sur cet ordinateur.')
  }
  fs.mkdirSync(app.getPath('userData'), { recursive: true })
  fs.writeFileSync(imageKeyFile(), safeStorage.encryptString(key.trim()), { mode: 0o600 })
}

module.exports = {
  getProductImagesApiKey,
  saveProductImagesApiKey,
  // Must match the appId used by electron-builder.
  APP_ID: 'com.comlink.app',
  APP_NAME: 'Comlink',

  // Small (16x16 / 32x32) png, ideally with an @2x variant next to it.
  TRAY_ICON_PATH: path.join(__dirname, 'assets', 'trayIcon.png'),

  // Your API origin, e.g. 'https://api.comlink.com' (no path, no trailing slash).
  // Used to resolve relative PDF paths and to make sure the bearer token is
  // only ever sent to your own API. Leave empty to allow any https host.
  API_ORIGIN: process.env.API_ORIGIN || ''
}
