const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { test } = require('node:test')

test('Traitement menu navigates to sales and purchase pages without replacing child windows', () => {
  let template
  const routes = []
  const loaded = { exports: {} }
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '../electron/services/menu.js'), 'utf8'),
    {
      require: (name) =>
        name === 'electron'
          ? {
              Menu: {
                buildFromTemplate: (items) => {
                  template = items
                  return items
                },
                setApplicationMenu: () => {}
              }
            }
          : {
              createShowWindow: () => {
                throw new Error('Document menu must navigate the main window')
              }
            },
      module: loaded,
      console
    }
  )
  loaded.exports.createMenu({ onNavigate: (route) => routes.push(route) })
  const menu = template.find((item) => item.label === 'Traitement')
  assert.deepEqual(
    Array.from(menu.submenu, (item) => item.label),
    ['Documents des ventes', 'Documents des achats']
  )
  menu.submenu[0].click()
  menu.submenu[1].click()
  assert.deepEqual(routes, ['/documents-vente', '/documents-achat'])
})
