const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const client = path.resolve(__dirname, '..', 'client.js')
const prefix = 'data-fold-'
const manualKey = 'dsh-model-group-fold:manual-order'

class Element {
  constructor(attrs = {}) {
    this.attrs = new Map(Object.entries(attrs))
    this.style = {}
    this.children = []
  }
  setAttribute(key, value) { this.attrs.set(key, String(value)) }
  getAttribute(key) { return this.attrs.get(key) ?? null }
  hasAttribute(key) { return this.attrs.has(key) }
  removeAttribute(key) { this.attrs.delete(key) }
  remove() {}
}

function load(storage = new Map()) {
  const timers = new Map()
  const frames = new Map()
  const listeners = new Map()
  let timerId = 0
  const noop = () => {}
  const document = {
    querySelectorAll: () => [], querySelector: () => null,
    createElement: () => new Element(),
    head: { appendChild: noop }, body: {},
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: noop,
  }
  const window = {
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
    setTimeout: (fn, ms) => { const id = ++timerId; timers.set(id, { fn, ms }); return id },
    clearTimeout: id => timers.delete(id),
    requestAnimationFrame: fn => { const id = ++timerId; frames.set(id, fn); return id },
    cancelAnimationFrame: id => frames.delete(id),
    addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: noop,
    matchMedia: () => ({ matches: false, addEventListener: noop }),
  }
  window.__ModuleLoader__ = { load: ({ factory }) => factory(() => ({})) }
  const sandbox = {
    window, document, Element, HTMLElement: Element,
    requestAnimationFrame: window.requestAnimationFrame,
    cancelAnimationFrame: window.cancelAnimationFrame,
    MutationObserver: class { observe() {} disconnect() {} },
    Node: { ELEMENT_NODE: 1 },
  }
  // Expose the actual implementation inside this test's VM only.
  const marker = '    const mount = () => {'
  const source = fs.readFileSync(client, 'utf8')
  assert.equal(source.split(marker).length, 2)
  const instrumented = source.replace(marker,
    '    globalThis.dragTest = { drawnProviderSections, applyMagpieArrangement, applyArrangement, rankMap, readManual, writeManual, writeTop, resetAll, setMode: value => { magpieMode = value }, mount: () => mount() };\n' + marker)
  vm.runInNewContext(instrumented, sandbox, { filename: client })
  const dispose = sandbox.dragTest.mount()
  return { api: sandbox.dragTest, timers, frames, listeners, storage, dispose,
    frame(time) {
      const callbacks = [...frames.values()]
      frames.clear()
      for (const fn of callbacks) fn(time)
    } }
}

function makeContainer(entries) {
  const container = new Element()
  container.isConnected = true
  container.clientTop = 0
  container.clientHeight = 200
  container.scrollTop = 0
  container.getBoundingClientRect = () => ({ top: 0, bottom: 200, left: 0, right: 280 })
  Object.defineProperty(container, 'scrollHeight', { get: () => container.children.length * 50 })
  container.parentElement = null
  container.querySelector = () => null
  container.querySelectorAll = () => container.children
  const cards = entries.map(([key, rank, extra = {}]) => {
    const synthetic = key.startsWith('Magpie-')
    const card = new Element({
      [`${prefix}rank`]: String(rank), [`${prefix}collapsible`]: '1',
      ...(synthetic ? { [`${prefix}magpie-key`]: key, [`${prefix}magpie-group`]: '' } : {}),
      ...extra,
    })
    card.key = key
    card.style.order = String(rank)
    const label = { getAttribute: name => name === 'data-provider-id' ? key : null }
    const row = { tagName: 'BUTTON', querySelector: () => label }
    card.children = [row]
    card.closest = () => container
    card.getClientRects = () => card.hasAttribute(`${prefix}magpie-hidden`) || card.hasAttribute(`${prefix}archived`) ? [] : [{}]
    card.getBoundingClientRect = () => {
      const visible = container.children.filter(item => item.getClientRects().length > 0)
        .sort((left, right) => Number(left.style.order) - Number(right.style.order))
      return { top: visible.indexOf(card) * 50 - container.scrollTop, left: 0, height: 44, width: 280 }
    }
    card.heading = new Element()
    card.heading.parentElement = card
    card.heading.closest = selector => selector === '[data-menu-group-heading]' ? card.heading : null
    card.heading.getBoundingClientRect = card.getBoundingClientRect
    return card
  })
  container.children = cards
  return container
}

function order(api, container) {
  return Array.from(api.drawnProviderSections(container))
    .sort((left, right) => Number(left.style.order) - Number(right.style.order))
    .map(card => card.key)
}

function startDrag(plugin, container, key) {
  const card = container.children.find(item => item.key === key)
  const event = y => ({ target: card.heading, button: 0, clientX: 30, clientY: y,
    preventDefault() {}, stopPropagation() {} })
  plugin.listeners.get('mousedown')(event(card.getBoundingClientRect().top + 15))
  const pending = [...plugin.timers].find(([, value]) => value.ms === 420)
    ?? [...plugin.timers].find(([, value]) => value.ms > 250)
  assert.ok(pending, 'a long press starts the production drag handler')
  plugin.timers.delete(pending[0])
  pending[1].fn()
  assert.ok(container.hasAttribute(`${prefix}drag-active`))
  return event
}

function drag(plugin, container, key, destination) {
  const event = startDrag(plugin, container, key)
  plugin.listeners.get('mousemove')(event(destination))
  const preview = order(plugin.api, container)
  plugin.listeners.get('mouseup')(event(destination))
  assert.equal(container.hasAttribute(`${prefix}drag-active`), false)
  return preview
}

let passed = 0
function test(name, fn) { fn(); passed++; console.log(`PASS ${name}`) }

test('Magpie drop targets include ordinary providers and exclude hidden origins and archive', () => {
  const { api } = load()
  api.setMode(true)
  const container = makeContainer([
    ['Magpie-A', 0], ['workbuddy', 1],
    ['magpie-origin', 2, { 'data-fold-magpie-hidden': '' }],
    ['archived', 3, { 'data-fold-archived': '' }],
    ['archive', 4, { 'data-fold-archive-header': '' }],
  ])
  assert.deepEqual(order(api, container), ['Magpie-A', 'workbuddy'])
})

test('long press and drop preserve an interleaved Magpie/native preview after reranking and reload', () => {
  const plugin = load()
  plugin.api.setMode(true)
  const container = makeContainer([['Magpie-A', 0], ['workbuddy', 1], ['Magpie-B', 2], ['ordinary', 3]])
  assert.deepEqual(drag(plugin, container, 'Magpie-A', 130), ['workbuddy', 'Magpie-B', 'Magpie-A', 'ordinary'])
  assert.deepEqual(JSON.parse(plugin.storage.get(manualKey + ':magpie')), ['workbuddy', 'Magpie-B', 'Magpie-A', 'ordinary'])
  const reopened = load(plugin.storage)
  reopened.api.setMode(true)
  const fresh = makeContainer([['Magpie-A', 0], ['workbuddy', 1], ['Magpie-B', 2], ['ordinary', 3]])
  reopened.api.applyMagpieArrangement(fresh)
  assert.deepEqual(order(reopened.api, fresh), ['workbuddy', 'Magpie-B', 'Magpie-A', 'ordinary'])
})

test('dragging an ordinary provider upward in Magpie view uses the same targets', () => {
  const plugin = load()
  plugin.api.setMode(true)
  const container = makeContainer([['Magpie-A', 0], ['workbuddy', 1], ['Magpie-B', 2]])
  assert.deepEqual(drag(plugin, container, 'workbuddy', -10), ['workbuddy', 'Magpie-A', 'Magpie-B'])
  plugin.api.applyMagpieArrangement(container)
  assert.deepEqual(order(plugin.api, container), ['workbuddy', 'Magpie-A', 'Magpie-B'])
})

test('Magpie drops keep native manual order intact and native drops keep Magpie order intact', () => {
  const plugin = load(new Map([[manualKey, JSON.stringify(['native-b', 'native-a'])]]))
  plugin.api.setMode(true)
  const magpie = makeContainer([['Magpie-A', 0], ['workbuddy', 1]])
  drag(plugin, magpie, 'workbuddy', -10)
  assert.deepEqual(JSON.parse(plugin.storage.get(manualKey)), ['native-b', 'native-a'])
  const saved = plugin.storage.get(manualKey + ':magpie')
  plugin.api.setMode(false)
  drag(plugin, makeContainer([['native-a', 0], ['native-b', 1]]), 'native-b', -10)
  assert.equal(plugin.storage.get(manualKey + ':magpie'), saved)
})

test('pinned groups stay first during preview and after drop, without colliding ranks', () => {
  const plugin = load()
  plugin.api.setMode(true)
  plugin.api.writeTop(['Magpie-pin'])
  const container = makeContainer([['Magpie-pin', -1000], ['workbuddy', 4], ['Magpie-A', 4.001]])
  assert.deepEqual(drag(plugin, container, 'Magpie-A', -10), ['Magpie-pin', 'Magpie-A', 'workbuddy'])
  plugin.api.applyMagpieArrangement(container)
  assert.deepEqual(order(plugin.api, container), ['Magpie-pin', 'Magpie-A', 'workbuddy'])
  assert.equal(new Set(container.children.map(card => card.style.order)).size, 3)
})

test('legacy mixed arrangements migrate and reset clears both view arrangements', () => {
  const plugin = load(new Map([[manualKey, JSON.stringify(['workbuddy', 'Magpie-A'])]]))
  plugin.api.setMode(true)
  const container = makeContainer([['Magpie-A', 0], ['workbuddy', 1]])
  plugin.api.applyMagpieArrangement(container)
  assert.deepEqual(order(plugin.api, container), ['workbuddy', 'Magpie-A'])
  plugin.api.writeManual(['Magpie-A', 'workbuddy'], true)
  plugin.api.resetAll()
  assert.equal(plugin.storage.get(manualKey), '[]')
  assert.equal(plugin.storage.get(manualKey + ':magpie'), '[]')
})

function scrollingList() {
  return makeContainer(Array.from({ length: 14 }, (_, index) => [`Magpie-${index}`, index]))
}

test('holding a stationary pointer at the top scrolls to hidden targets and keeps the card under it', () => {
  const plugin = load()
  plugin.api.setMode(true)
  const container = scrollingList()
  container.scrollTop = 300
  const event = startDrag(plugin, container, 'Magpie-8')
  plugin.listeners.get('mousemove')(event(5))
  plugin.frame(0)
  const first = container.scrollTop
  plugin.frame(16)
  assert.ok(container.scrollTop < first && first < 300, 'scroll continues without another mousemove')
  for (let time = 32; time <= 1200; time += 16) plugin.frame(time)
  assert.equal(container.scrollTop, 0)
  assert.equal(order(plugin.api, container)[0], 'Magpie-8', 'offscreen first provider becomes a drop target')
  const card = container.children[8]
  const offset = Number(card.style.transform.match(/translate\([^,]+, ([-\d]+)px\)/)[1])
  assert.ok(Math.abs(card.getBoundingClientRect().top + offset + 15 - 5) <= 1)
  assert.equal(container.hasAttribute(`${prefix}drag-measure`), false)
  plugin.listeners.get('mouseup')(event(5))
  assert.equal(JSON.parse(plugin.storage.get(manualKey + ':magpie'))[0], 'Magpie-8')
})

test('bottom edge reveals later providers and leaving the edge stops scrolling in native view', () => {
  const plugin = load()
  const container = scrollingList()
  const event = startDrag(plugin, container, 'Magpie-1')
  plugin.listeners.get('mousemove')(event(195))
  plugin.frame(0)
  assert.ok(container.scrollTop > 0)
  plugin.listeners.get('mousemove')(event(100))
  const paused = container.scrollTop
  plugin.frame(16)
  assert.equal(container.scrollTop, paused)
  plugin.listeners.get('mousemove')(event(205))
  for (let time = 32; time <= 1600; time += 16) plugin.frame(time)
  assert.equal(container.scrollTop, 500)
  assert.equal(order(plugin.api, container).at(-1), 'Magpie-1')
  plugin.listeners.get('mouseup')(event(205))
  assert.equal(JSON.parse(plugin.storage.get(manualKey)).at(-1), 'Magpie-1')
})

test('drop, blur, removal and disposal stop queued scrolling without saving cancelled drags', () => {
  for (const finish of ['mouseup', 'blur', 'remove', 'dispose']) {
    const plugin = load()
    const container = scrollingList()
    const event = startDrag(plugin, container, 'Magpie-1')
    plugin.listeners.get('mousemove')(event(195))
    plugin.frame(0)
    if (finish === 'dispose') plugin.dispose()
    else if (finish === 'remove') { container.isConnected = false; plugin.frame(16) }
    else plugin.listeners.get(finish)(event(195))
    const stopped = container.scrollTop
    plugin.frame(32)
    plugin.frame(48)
    assert.equal(container.scrollTop, stopped, finish)
    assert.equal(container.hasAttribute(`${prefix}drag-active`), false)
    if (finish !== 'mouseup') assert.equal(plugin.storage.has(manualKey), false, finish)
  }
})

test('a list without overflow never auto-scrolls', () => {
  const plugin = load()
  const container = makeContainer([['a', 0], ['b', 1]])
  const event = startDrag(plugin, container, 'b')
  plugin.listeners.get('mousemove')(event(195))
  plugin.frame(0)
  assert.equal(container.scrollTop, 0)
  plugin.listeners.get('mouseup')(event(195))
})

console.log(`${passed}/${passed} passed`)
