const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { execFileSync } = require('node:child_process')

const clientPath = path.resolve(__dirname, '..', 'client.js')
const prefix = 'data-fold-'
// Baseline reproduction is opt-in so normal regression runs also work after
// committing the fix, and in source archives without Git history.
const baselineRef = process.argv.find(arg => arg.startsWith('--baseline='))?.slice('--baseline='.length)

class Element {
  constructor(tagName = 'DIV', attrs = {}) {
    this.tagName = tagName.toUpperCase()
    this.attrs = new Map(Object.entries(attrs))
    this.style = {}
    this.children = []
    this.parentElement = null
    this.textContent = ''
    this.scrollTop = 0
    this.isConnected = true
  }
  setAttribute(key, value) { this.attrs.set(key, String(value)) }
  getAttribute(key) { return this.attrs.get(key) ?? null }
  hasAttribute(key) { return this.attrs.has(key) }
  removeAttribute(key) { this.attrs.delete(key) }
  appendChild(child) {
    if (child.parentElement) child.remove()
    this.children.push(child)
    child.parentElement = this
    return child
  }
  append(...children) { for (const child of children) this.appendChild(child) }
  remove() {
    if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(child => child !== this)
    this.parentElement = null
    this.isConnected = false
  }
  cloneNode(deep = false) {
    const clone = new Element(this.tagName, Object.fromEntries(this.attrs))
    clone.textContent = this.textContent
    if (deep) for (const child of this.children) clone.appendChild(child.cloneNode(true))
    return clone
  }
  querySelectorAll(selector) {
    const descendants = []
    const visit = node => { for (const child of node.children) { descendants.push(child); visit(child) } }
    visit(this)
    if (selector.includes('section[') && selector.includes('data-fold-magpie-group')) {
      return descendants.filter(node => node.tagName === 'SECTION' && node.hasAttribute(prefix + 'magpie-group'))
    }
    if (selector.includes('button[role="menuitemradio"]')) return descendants.filter(node => node.tagName === 'BUTTON' && node.getAttribute('role') === 'menuitemradio')
    if (selector === ':scope > [data-menu-group]') return this.children.filter(node => node.hasAttribute('data-menu-group'))
    if (selector === ':scope > [data-menu-group-heading]') return this.children.filter(node => node.hasAttribute('data-menu-group-heading'))
    if (selector === '[data-provider-id]' || selector === '[data-provider-id][data-model-id]') return descendants.filter(node => node.hasAttribute('data-provider-id') && (selector === '[data-provider-id]' || node.hasAttribute('data-model-id')))
    return []
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null }
  closest(selector) {
    let node = this
    while (node) {
      if (selector === '[data-menu-group]' && node.hasAttribute('data-menu-group')) return node
      if (selector.startsWith('section[') && node.tagName === 'SECTION') return node
      node = node.parentElement
    }
    return null
  }
  getClientRects() { return this.hasAttribute(prefix + 'magpie-hidden') || this.hasAttribute(prefix + 'collapsed') ? [] : [{}] }
  getBoundingClientRect() { return { top: 0, bottom: 40, left: 0, right: 280, height: 40, width: 280 } }
  scrollIntoView() { this.scrolledIntoView = true }
  get firstElementChild() { return this.children[0] ?? null }
}

function load(source) {
  const timers = new Map()
  const frames = new Map()
  let nextId = 0
  const noop = () => {}
  const document = {
    querySelectorAll: () => [], querySelector: () => null,
    createElement: tag => new Element(tag), createElementNS: (_ns, tag) => new Element(tag),
    head: { appendChild: noop }, body: { appendChild: noop },
    addEventListener: noop, removeEventListener: noop,
  }
  const window = {
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    setTimeout: (fn, ms) => { const id = ++nextId; timers.set(id, { fn, ms }); return id },
    clearTimeout: id => timers.delete(id),
    requestAnimationFrame: fn => { const id = ++nextId; frames.set(id, fn); return id },
    cancelAnimationFrame: id => frames.delete(id), addEventListener: noop, removeEventListener: noop,
    matchMedia: () => ({ matches: false, addEventListener: noop }),
  }
  window.__ModuleLoader__ = { load: ({ factory }) => factory(() => ({})) }
  const sandbox = { window, document, Element, HTMLElement: Element,
    requestAnimationFrame: window.requestAnimationFrame, cancelAnimationFrame: window.cancelAnimationFrame,
    MutationObserver: class { observe() {} disconnect() {} }, Node: { ELEMENT_NODE: 1 } }
  const marker = '    const mount = () => {'
  assert.equal(source.split(marker).length, 2, 'production mount anchor exists once')
  const instrumented = source.replace(marker,
    '    globalThis.magpieLocateTest = { installMagpieGroups, checkedRowOf, locateCurrent, originalRowFor, setMode: value => { magpieMode = value } };\n' + marker)
  vm.runInNewContext(instrumented, sandbox, { filename: clientPath })
  return { api: sandbox.magpieLocateTest, timers, frames }
}

function modelRow(label, selected = false) {
  const row = new Element('BUTTON', { role: 'menuitemradio', 'aria-checked': String(selected) })
  row.textContent = label
  row.modelLabel = label
  row.querySelector = selector => selector === '[data-provider-id]' || selector === '[data-provider-id][data-model-id]' ? row.providerLabel : null
  const labelNode = new Element('SPAN', { 'data-provider-id': 'magpie', 'data-model-id': label })
  labelNode.textContent = label
  row.providerLabel = labelNode
  row.appendChild(labelNode)
  return row
}

function setup(source) {
  const instance = load(source)
  instance.api.setMode(true)
  const container = new Element('DIV', { id: 'chat-models', role: 'menu' })
  const sourceSection = new Element('SECTION', { 'data-menu-group': '' })
  const heading = new Element('DIV', { 'data-menu-group-heading': '' })
  heading.textContent = 'Magpie'
  sourceSection.appendChild(heading)
  let selected = modelRow('Model One · alpha', true)
  sourceSection.appendChild(selected)
  sourceSection.appendChild(modelRow('Model Two · alpha'))
  container.appendChild(sourceSection)
  container.clientHeight = 200
  container.scrollHeight = 600
  container.getBoundingClientRect = () => ({ top: 0, bottom: 200, left: 0, right: 280, height: 200, width: 280 })
  container.querySelectorAll = function(selector) {
    if (selector === ':scope > [data-menu-group]') return this.children.filter(item => item.hasAttribute('data-menu-group'))
    if (selector.includes('section[') && selector.includes(prefix + 'magpie-group')) return this.children.filter(item => item.hasAttribute(prefix + 'magpie-group'))
    if (selector.includes('button[role="menuitemradio"]')) return this.children.flatMap(section => section.querySelectorAll(selector))
    return []
  }
  return { ...instance, container, sourceSection, selected, sections: [sourceSection], refreshSelection(row) {
    selected.removeAttribute('aria-checked')
    selected = row
    this.selected = row
    row.setAttribute('aria-checked', 'true')
  }, pass() { this.api.installMagpieGroups(container, this.sections) } }
}

function baselineRegressionFails(ref) {
  const baseline = execFileSync('git', ['show', `${ref}:client.js`], { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' })
  const test = setup(baseline)
  test.pass()
  const first = test.api.checkedRowOf(test.container)
  test.pass()
  const afterReuse = test.api.checkedRowOf(test.container)
  assert.ok(first.copy.hasAttribute(prefix + 'magpie-source'), 'initial build yields a synthetic copy')
  assert.equal(afterReuse.copy, afterReuse.origin, 'baseline reproduction: reuse loses copy map and falls back to hidden origin')
}

let passed = 0
function test(name, run) { run(); passed++; console.log(`PASS ${name}`) }

if (baselineRef) test('baseline reproduces copy-map loss after one group reuse', () => baselineRegressionFails(baselineRef))
test('new and repeatedly reused groups resolve selection to visible synthetic row', () => {
  const plugin = setup(fs.readFileSync(clientPath, 'utf8'))
  plugin.pass()
  const first = plugin.api.checkedRowOf(plugin.container)
  assert.notEqual(first.copy, first.origin)
  assert.equal(first.copy.closest('[data-menu-group]').hasAttribute(prefix + 'magpie-group'), true)
  for (let i = 0; i < 4; i++) {
    plugin.pass()
    const current = plugin.api.checkedRowOf(plugin.container)
    assert.equal(current.copy, first.copy, 'the existing group and row are reused')
    assert.notEqual(current.copy, current.origin)
    assert.equal(current.copy.getAttribute('aria-checked'), 'true')
  }
})
test('selection changes sync aria-checked on a signature-reused copy', () => {
  const plugin = setup(fs.readFileSync(clientPath, 'utf8'))
  plugin.pass()
  const prior = plugin.api.checkedRowOf(plugin.container).copy
  plugin.selected.setAttribute(prefix + 'current', '')
  const second = plugin.sourceSection.children[2]
  plugin.refreshSelection(second)
  plugin.pass()
  const found = plugin.api.checkedRowOf(plugin.container)
  assert.equal(found.origin, second)
  assert.equal(found.copy.getAttribute('aria-checked'), 'true')
  assert.equal(prior.getAttribute('aria-checked'), 'false')
})
test('locate expands the visible Magpie group and scrolls it into view', () => {
  const plugin = setup(fs.readFileSync(clientPath, 'utf8'))
  plugin.pass()
  plugin.pass()
  const found = plugin.api.checkedRowOf(plugin.container)
  const group = found.copy.closest('[data-menu-group]')
  assert.notEqual(group, plugin.sourceSection, 'locate targets the displayed group after reuse')
  group.setAttribute(prefix + 'collapsed', '1')
  group.getBoundingClientRect = () => ({ top: 80, bottom: 120, left: 0, right: 280, height: 40, width: 280 })
  plugin.api.locateCurrent(plugin.container)
  assert.equal(group.hasAttribute(prefix + 'collapsed'), false)
  assert.equal(group.querySelector(':scope > [data-menu-group-heading]')?.getAttribute('aria-expanded'), 'true')
  for (let i = 0; i < 3; i++) {
    const callbacks = [...plugin.frames.values()]
    plugin.frames.clear()
    for (const callback of callbacks) callback(i * 16)
  }
  assert.ok(plugin.container.scrollTop > 0, 'locate scrolls the list toward the selected group')
})
test('React source replacement refreshes mapping to the new origin row', () => {
  const plugin = setup(fs.readFileSync(clientPath, 'utf8'))
  plugin.pass()
  const previousCopy = plugin.api.checkedRowOf(plugin.container).copy
  const replacement = modelRow('Model One · alpha', true)
  const previous = plugin.selected
  const index = plugin.sourceSection.children.indexOf(previous)
  plugin.sourceSection.children[index] = replacement
  replacement.parentElement = plugin.sourceSection
  previous.parentElement = null
  previous.isConnected = false
  plugin.refreshSelection(replacement)
  plugin.pass()
  const found = plugin.api.checkedRowOf(plugin.container)
  assert.equal(found.copy, previousCopy, 'unchanged row count, identity and labels keep the signature and copy')
  assert.equal(found.origin, replacement)
  assert.notEqual(found.copy, replacement)
  assert.equal(plugin.api.originalRowFor(found.copy, plugin.container), replacement,
    'the click forwarding lookup targets the current React row')
})
test('no selection never resolves from a stale synthetic copy', () => {
  const plugin = setup(fs.readFileSync(clientPath, 'utf8'))
  plugin.pass()
  plugin.selected.removeAttribute('aria-checked')
  plugin.selected.removeAttribute(prefix + 'current')
  assert.equal(plugin.api.checkedRowOf(plugin.container), null)
})
test('native mode resolves the original checked row', () => {
  const plugin = setup(fs.readFileSync(clientPath, 'utf8'))
  plugin.api.setMode(false)
  const found = plugin.api.checkedRowOf(plugin.container)
  assert.equal(found.origin, plugin.selected)
  assert.equal(found.copy, plugin.selected)
  plugin.sourceSection.setAttribute(prefix + 'collapsed', '1')
  plugin.sourceSection.getBoundingClientRect = () => ({ top: 80, bottom: 120, left: 0, right: 280, height: 40, width: 280 })
  plugin.api.locateCurrent(plugin.container)
  assert.equal(plugin.sourceSection.hasAttribute(prefix + 'collapsed'), false)
  for (let i = 0; i < 3; i++) {
    const callbacks = [...plugin.frames.values()]
    plugin.frames.clear()
    for (const callback of callbacks) callback(i * 16)
  }
  assert.ok(plugin.container.scrollTop > 0, 'native locate also expands and scrolls the selected group')
})

console.log(`${passed}/${passed} passed`)
