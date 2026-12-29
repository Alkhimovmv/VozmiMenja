import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const analyticsScript = Array.from(html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))
  .find(([, script]) => script.includes('window.__vmLoadMetrika'))?.[1]
assert.ok(analyticsScript)

const newStorage = () => {
  const values = new Map()
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
}

function openPage(search, sessionStorage = newStorage(), opts = {}) {
  const events = new Map()
  const loadedScripts = []
  const goals = []
  const document = {
    scripts: [],
    createElement() { return {} },
    getElementsByTagName() {
      return [{ parentNode: { insertBefore: (script) => loadedScripts.push(script.src) } }]
    },
  }
  const localStorage = { getItem: () => opts.consent === false ? null : 'accepted' }
  const window = {
    location: { search },
    sessionStorage,
    ym: (...args) => goals.push(args),
    addEventListener: (event, handler) => events.set(event, handler),
  }
  runInNewContext(analyticsScript, { window, document, localStorage, URLSearchParams, setTimeout: (callback) => callback() })
  return { window, loadedScripts, goals, fire: (event) => events.get(event)() }
}

const debugTab = newStorage()
const debugPage = openPage('?source=test&_ym_debug=2', debugTab)
debugPage.window.location.search = ''
debugPage.fire('load')
debugPage.fire('cookie-consent-accepted')
assert.deepEqual(debugPage.loadedScripts, [])
assert.deepEqual(debugPage.goals, [])
assert.equal(debugPage.window.__vmIsMetrikaDebugSession(), true)

const debugReload = openPage('', debugTab)
debugReload.fire('load')
assert.deepEqual(debugReload.loadedScripts, [])

const freshTab = openPage('?utm_source=normal')
freshTab.fire('load')
assert.equal(freshTab.loadedScripts.length, 1)
assert.equal(freshTab.goals[0][1], 'init')
assert.equal(freshTab.window.__vmIsMetrikaDebugSession(), false)

const nonConsenting = openPage('', newStorage(), { consent: false })
nonConsenting.fire('load')
assert.deepEqual(nonConsenting.loadedScripts, [])

const lateDebug = openPage('')
lateDebug.window.location.search = '?_ym_debug=1'
lateDebug.fire('load')
assert.deepEqual(lateDebug.loadedScripts, [])

const deniedStorage = openPage('?_ym_debug=2', {
  getItem() { throw Error('Storage unavailable') },
  setItem() { throw Error('Storage unavailable') },
})
deniedStorage.fire('load')
assert.deepEqual(deniedStorage.loadedScripts, [])
assert.equal(deniedStorage.window.__vmIsMetrikaDebugSession(), true)

console.log('Metrika debug-session bootstrap checks passed')
