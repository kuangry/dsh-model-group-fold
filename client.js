/**
 * Browser half of the model-group folding bundle: every provider group of the
 * composer's model menu becomes foldable.
 *
 * The shipped picker draws one `[data-menu-group]` section per provider. A
 * section's children are the pinned heading, then one `role="menuitemradio"`
 * button per model. There is no slot between a heading and its rows, and
 * replacing the seat would redraw the picker, so this bundle decorates the
 * existing sections instead: a section is marked collapsible, and a collapsed
 * section hides its rows through one stylesheet rule. No node is replaced,
 * wrapped, or re-parented, and no text node is rewritten, so the shipped
 * component keeps ownership of everything it renders.
 *
 * Two shipped behaviours need handling. A heading is a plain `div`, so the
 * mousedown that precedes a click would blur the menu's focused row and close
 * the menu; the capture listener keeps focus where it is. And hiding rows
 * leaves them in the DOM, so the shipped keyboard handler still finds them in
 * its `menuitemradio` query and would move the highlight onto an invisible
 * row; the keydown listener therefore owns ArrowUp/ArrowDown while the model
 * pane is open and walks only the rows that are actually rendered. Focus is
 * what sets the shipped highlight state, so focusing a rendered row keeps the
 * picker's highlight, scroll-into-view, and `aria-activedescendant` in step.
 *
 * Folding is operated with the mouse on a group heading. A search query expands
 * every group, which also keeps every model reachable from the keyboard: the
 * model pane focuses its search field on open.
 */
window.__ModuleLoader__.load({
  id: 'dsh-model-group-fold',
  factory(require) {
    /** Package id, used as the stylesheet's plugin tag. */
    const PACKAGE_ID = 'dsh-model-group-fold'
    /** Stylesheet identity, so a second mount never stacks a second copy. */
    const STYLE_ID = 'model-group-fold'
    /**
     * The model picker card is sized by content in the shipped UI; pin it so
     * folding, searching, or choosing a model can never resize the window.
     * The rows are then hidden without a scrollbar: only the groups that fit
     * are drawn, and the rest stay reachable by typing in the search field.
     *
     * Every provider group is highlighted so headings read as a separate tier
     * from model rows, and a fresh open starts with only the current provider
     * expanded (the rest collapsed) regardless of the previous toggles.
     */
    const MENU_WIDTH_PX = 300
    const MENU_HEIGHT_PX = 400
    /** Marks a section whose rows can be hidden. */
    const ATTR_COLLAPSIBLE = 'data-fold-collapsible'
    /** Marks a section whose rows are hidden right now. */
    const ATTR_COLLAPSED = 'data-fold-collapsed'
    /** Marks the model-picker surface so the fixed-geometry CSS can find it. */
    const ATTR_SURFACE = 'data-dsh-model-menu'
    /** Marks a provider group so every heading reads as a tier above model rows. */
    const ATTR_PROVIDER = 'data-fold-provider'
    /** Marks a group initialized this time the menu was open; its fold is now
     *  owned by the user until the menu closes and new sections mount. */
    const ATTR_INIT = 'data-fold-init'
    /** On the group container: a query is currently expanding every group. */
    const ATTR_SEARCHING = 'data-fold-searching'
    /** Remembers a group's fold state while a search temporarily opens it. */
    const ATTR_PRESEARCH = 'data-fold-pre-search'
    /** On the group container: a fresh open should scroll the list to the top,
     *  overriding the shipped picker's scroll-to-current-model on open. */
    const ATTR_SCROLL_TOP = 'data-fold-scroll-top'
    /** The locate-current-model control inserted above the group list. */
    const ATTR_LOCATE = 'data-fold-locate'
    /** Brief pulse on the row that was just located. */
    const ATTR_FLASH = 'data-fold-locate-flash'
    /** Set by right-click: a provider group is parked at the bottom of the list. */
    const ATTR_BOTTOM = 'data-fold-bottom'

    /**
     * The only visual change: a disclosure triangle on a foldable heading, and
     * hidden rows for a folded one. Row hiding targets direct `button`
     * children, which is exactly the model rows, so the heading and its sticky
     * sentinel stay untouched.
     */
    const CSS = `
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group] > [data-menu-group-heading] {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  margin: 3px 4px;
  padding: 5px 8px;
  border-radius: var(--dsw-radius-md, 6px);
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;
}
/* A single accent rail marks the provider group; the other edges stay quiet. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] {
  --dsh-fold-group-radius: var(--dsw-radius-md, 12px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 0 !important;
  padding: 0 !important;
  margin: 5px 4px 9px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-left: 3px solid var(--dsw-alias-state-business-primary);
  border-radius: var(--dsh-fold-group-radius);
  background: color-mix(in srgb, var(--dsw-alias-bg-module-platform) 88%, var(--dsw-alias-state-business-primary) 12%);
  /* Clip scrolling/hovering children to the rounded frame. Unlike overflow:
     hidden, overflow: clip creates no scroll container, so the native sticky
     heading keeps working and no covered corner turns square. */
  overflow: clip;
  background-clip: padding-box;
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent),
    0 3px 14px color-mix(in srgb, var(--dsw-alias-state-business-primary) 6%, transparent);
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > [data-menu-group-heading] {
  min-height: 40px;
  margin: 0;
  padding: 8px 10px;
  border: 0;
  border-radius: calc(var(--dsh-fold-group-radius) - 1px) calc(var(--dsh-fold-group-radius) - 1px) 0 0;
  background: var(--dsw-alias-menu-group-header-fill);
  color: var(--dsw-alias-label-primary);
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}][${ATTR_COLLAPSED}="1"] > [data-menu-group-heading] {
  border-bottom-left-radius: calc(var(--dsh-fold-group-radius) - 1px);
  border-bottom-right-radius: calc(var(--dsh-fold-group-radius) - 1px);
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > [data-menu-group-heading]::before {
  content: "供应商";
  flex: none;
  padding: 2px 6px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 24%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent);
  color: var(--dsw-alias-state-business-primary);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.02em;
  line-height: 14px;
}
:lang(en) [${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > [data-menu-group-heading]::before {
  content: "PROVIDER";
  letter-spacing: 0.05em;
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > [data-menu-group-heading]:hover {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
}
section[data-menu-group][data-fold-collapsible="1"] > [data-menu-group-heading] {
  cursor: pointer;
  user-select: none;
  transition: background-color 120ms ease;
}
section[data-menu-group][data-fold-collapsible="1"] > [data-menu-group-heading]::after {
  content: "";
  flex: none;
  margin-left: auto;
  width: 0;
  height: 0;
  border-top: 5px solid currentColor;
  border-left: 4px solid transparent;
  border-right: 4px solid transparent;
  opacity: 0.55;
  transition: opacity 120ms ease, transform 120ms ease;
}
section[data-menu-group][data-fold-collapsible="1"] > [data-menu-group-heading]:hover::after {
  opacity: 0.9;
}
section[data-menu-group][data-fold-collapsible="1"][data-fold-collapsed="1"] > [data-menu-group-heading]::after {
  transform: rotate(-90deg);
}
section[data-menu-group][data-fold-collapsed="1"] > button {
  display: none;
}
/* Fixed model-picker geometry: only the model-picker surface, tagged by the
   plugin when its model list mounts, is pinned; other dropdowns are untouched. */
[${ATTR_SURFACE}] {
  width: ${MENU_WIDTH_PX}px !important;
  min-width: ${MENU_WIDTH_PX}px !important;
  max-width: ${MENU_WIDTH_PX}px !important;
  height: ${MENU_HEIGHT_PX}px !important;
  min-height: ${MENU_HEIGHT_PX}px !important;
  max-height: ${MENU_HEIGHT_PX}px !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}
[${ATTR_SURFACE}] [id$="-models"] {
  flex: 1 1 auto !important;
  display: flex !important;
  flex-direction: column !important;
  min-height: 0 !important;
  max-height: none !important;
  overflow-x: hidden !important;
  overflow-y: auto !important;
  scrollbar-width: none !important;
  -ms-overflow-style: none !important;
}
/* Right-clicked providers park below the others without changing DOM order,
   so the shipped picker keeps ownership of the sections it rendered. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_BOTTOM}] {
  order: 1;
}
[${ATTR_SURFACE}] [id$="-models"]::-webkit-scrollbar {
  display: none !important;
}
/* A quiet utility row above the model list, matching the picker's menu rows. */
[${ATTR_SURFACE}] [${ATTR_LOCATE}] {
  box-sizing: border-box;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  width: 100%;
  min-height: 32px;
  margin: 2px 0 4px;
  padding: 5px 8px;
  border: 0;
  border-radius: var(--dsw-radius-md, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, inherit);
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
[${ATTR_SURFACE}] [${ATTR_LOCATE}] [data-fold-locate-icon] {
  display: block;
  flex: none;
  width: 16px;
  height: 16px;
  color: var(--dsw-alias-label-tertiary, currentColor);
}
[${ATTR_SURFACE}] [${ATTR_LOCATE}]:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary, inherit);
}
[${ATTR_SURFACE}] [${ATTR_LOCATE}]:hover [data-fold-locate-icon] {
  color: var(--dsw-alias-label-secondary, currentColor);
}
[${ATTR_SURFACE}] [${ATTR_LOCATE}]:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 1px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
}
[${ATTR_SURFACE}] [${ATTR_LOCATE}]:active {
  background: var(--dsw-alias-interactive-bg-active, var(--dsw-alias-interactive-bg-hover));
}
[${ATTR_SURFACE}] [${ATTR_LOCATE}]:disabled {
  opacity: 0.45;
  cursor: default;
}
[${ATTR_SURFACE}] [${ATTR_FLASH}] > [data-menu-group-heading] {
  animation: dsh-fold-locate-flash 900ms ease-out;
}
@keyframes dsh-fold-locate-flash {
  0%, 100% { background: transparent; }
  15%, 55% { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,0.14)) !important; }
}
@media (prefers-reduced-motion: reduce) {
  [${ATTR_SURFACE}] [${ATTR_LOCATE}],
  section[data-menu-group][data-fold-collapsible="1"] > [data-menu-group-heading],
  section[data-menu-group][data-fold-collapsible="1"] > [data-menu-group-heading]::after {
    transition: none;
  }
  [${ATTR_SURFACE}] [${ATTR_FLASH}] > [data-menu-group-heading] {
    animation: none;
  }
}
/* Model rows have no persistent highlight: the shipped picker keeps a
   data-highlighted row painted even after the mouse leaves, which reads as a
   leftover selection. Only hover or real keyboard focus may paint a row.
   NOTE: rows live under section[data-menu-group], so this must be a descendant
   selector, not a direct-child one. */
[${ATTR_SURFACE}] [id$="-models"] button[role="menuitemradio"] {
  background: transparent !important;
  box-shadow: none !important;
}
[${ATTR_SURFACE}] [id$="-models"] button[role="menuitemradio"]:hover,
[${ATTR_SURFACE}] [id$="-models"] button[role="menuitemradio"]:focus-visible {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.08)) !important;
}
/* The provider heading and its model rows share the section's single frame.
   The first model touches the heading; only model-to-model separators remain. */
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > button[role="menuitemradio"] {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  margin: 0;
  padding-inline: 12px;
  border: 0;
  border-radius: 0;
  background: transparent !important;
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > button[role="menuitemradio"] + button[role="menuitemradio"] {
  border-top: 1px solid var(--dsw-alias-border-l1);
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > button[role="menuitemradio"]:last-of-type {
  border-bottom-left-radius: var(--dsw-radius-md, 6px);
  border-bottom-right-radius: var(--dsw-radius-md, 6px);
}
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > button[role="menuitemradio"]:hover,
[${ATTR_SURFACE}] [id$="-models"] section[data-menu-group][${ATTR_PROVIDER}] > button[role="menuitemradio"]:focus-visible {
  background: var(--dsw-alias-interactive-bg-hover) !important;
}
`

    /** Write an attribute only when it differs, so a pass can stay a no-op. */
    const setAttribute = (element, name, value) => {
      if (value === null) {
        if (element.hasAttribute(name)) element.removeAttribute(name)
        return
      }
      if (element.getAttribute(name) !== value) element.setAttribute(name, value)
    }

    /** Whether the element occupies layout; false for a hidden model row. */
    const isRendered = (element) => element.getClientRects().length > 0

    /** The model rows of one group, in catalog order. */
    const rowsOf = (section) => [...section.children].filter(child => child.tagName === 'BUTTON')

    /**
     * Whether a section is a provider group of the model menu. Every model row
     * wraps its label in a `data-provider-id` span, so a `MenuGroup` used by any
     * other menu is left alone instead of growing a disclosure triangle.
     */
    const isProviderGroup = (rows) => rows.some(row => row.querySelector('[data-provider-id]') !== null)

    /** The provider id of a group, read from a row's label wrapper. */
    const providerKeyOf = (section, rows) => {
      for (const row of rows) {
        const label = row.querySelector('[data-provider-id]')
        if (label !== null) {
          const id = label.getAttribute('data-provider-id')
          if (id !== null && id !== '') return id
        }
      }
      const heading = section.querySelector(':scope > [data-menu-group-heading]')
      return heading === null ? '' : (heading.textContent ?? '').trim()
    }

    /**
     * Restore the park-at-bottom state recorded for this surface in memory.
     * It is intentionally not written to localStorage: fold state is
     * per-session, and the shipped picker recreates the sections on every open.
     * The WeakMap key survives those DOM swaps without leaking closed menus.
     */
    const bottomBySurface = new WeakMap()
    const bottomKeysOf = (surface) => {
      const existing = bottomBySurface.get(surface)
      if (existing !== undefined) return existing
      const created = new Set()
      bottomBySurface.set(surface, created)
      return created
    }

    /** The provider id of the model in use, which starts every group expanded. */
    const currentProviderKey = (container) => {
      const checked = container.querySelector('button[role="menuitemradio"][aria-checked="true"]')
      if (checked === null) return ''
      const label = checked.querySelector('[data-provider-id]')
      if (label === null) return ''
      return label.getAttribute('data-provider-id') ?? ''
    }

    /** The menu card that owns a group container. */
    const surfaceOf = (container) => container.parentElement

    /** The search field of the menu that owns a group container. */
    const searchOf = (container) => {
      const surface = surfaceOf(container)
      if (surface === null) return null
      return surface.querySelector('input[role="searchbox"]') ?? surface.querySelector('input')
    }

    /** Whether a query is typed, which opens every group. */
    const isForced = (container) => {
      const search = searchOf(container)
      return search !== null && search.value.trim() !== ''
    }

    /**
     * Bring one open model menu in line with the fold policy: all provider
     * groups highlighted, only the active provider expanded, every other one
     * collapsed. A query temporarily opens everything so search still works.
     * @param container - the `role="menu"` element holding the group sections.
     */
    const decorate = (container) => {
      const forced = isForced(container)
      const current = currentProviderKey(container)
      const wasSearching = container.hasAttribute(ATTR_SEARCHING)
      const surface = surfaceOf(container)
      const bottomKeys = surface === null ? null : bottomKeysOf(surface)
      setAttribute(container, ATTR_SEARCHING, forced ? '' : null)
      for (const section of container.querySelectorAll(':scope > [data-menu-group]')) {
        const rows = rowsOf(section)
        const collapsible = isProviderGroup(rows)
        const key = collapsible ? providerKeyOf(section, rows) : ''
        setAttribute(section, ATTR_COLLAPSIBLE, collapsible ? '1' : null)
        setAttribute(section, ATTR_PROVIDER, collapsible ? '' : null)
        setAttribute(section, ATTR_BOTTOM, bottomKeys !== null && bottomKeys.has(key) ? '' : null)
        // A newly mounted section is initialized once: only the active provider
        // opens, every other one is folded. New sections mount every time the
        // menu is opened, so this also gives the "reset on open" behaviour.
        if (!section.hasAttribute(ATTR_INIT)) {
          setAttribute(section, ATTR_INIT, '')
          setAttribute(section, ATTR_COLLAPSED, collapsible && key !== current ? '1' : null)
          // First pass of a fresh open: the shipped picker scrolls the checked
          // row into view, which would show the bottom of the list. Queue a
          // scroll back to the top after layout, once for the whole container.
          if (container.getAttribute(ATTR_SCROLL_TOP) === null) {
            setAttribute(container, ATTR_SCROLL_TOP, '')
            window.setTimeout(() => {
              container.scrollTop = 0
            }, 0)
          }
          continue
        }
        if (forced) {
          // Search temporarily opens everything; remember the state just before
          // it started so it can be restored when the query is cleared.
          if (!wasSearching) setAttribute(section, ATTR_PRESEARCH, section.hasAttribute(ATTR_COLLAPSED) ? '1' : null)
          setAttribute(section, ATTR_COLLAPSED, null)
        } else if (wasSearching) {
          setAttribute(section, ATTR_COLLAPSED, section.hasAttribute(ATTR_PRESEARCH) ? '1' : null)
          setAttribute(section, ATTR_PRESEARCH, null)
        }
        // Otherwise leave the fold alone: it is the user's own toggle.
      }
    }

    /**
     Insert a "locate current model" button just above the group list. Since
     folding hides the active model in its own group, this expands that group,
     reveals the checked row, scrolls it into view and pulses it briefly.
     */
    const installLocateButton = (surface, container, locate) => {
      if (locate !== null && locate.parentElement === container.parentElement) return locate
      if (locate !== null) locate.remove()
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute(ATTR_LOCATE, '')
      button.setAttribute('aria-label', '定位当前模型')
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      icon.setAttribute('viewBox', '0 0 24 24')
      icon.setAttribute('aria-hidden', 'true')
      icon.setAttribute('focusable', 'false')
      icon.setAttribute('data-fold-locate-icon', '')
      const mark = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      mark.setAttribute('d', 'M12 4v3m0 10v3M4 12h3m10 0h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z')
      mark.setAttribute('fill', 'none')
      mark.setAttribute('stroke', 'currentColor')
      mark.setAttribute('stroke-width', '1.7')
      mark.setAttribute('stroke-linecap', 'round')
      icon.appendChild(mark)
      const label = document.createElement('span')
      label.textContent = '定位当前模型'
      button.append(icon, label)
      container.parentElement.insertBefore(button, container)
      return button
    }

    /** Expand the active provider, reveal the checked row and pulse it. */
    const locateCurrent = (container) => {
      const checked = container.querySelector('button[role="menuitemradio"][aria-checked="true"]')
      if (checked === null) return
      const section = checked.closest('[data-menu-group]')
      if (section === null) return
      setAttribute(section, ATTR_COLLAPSED, null)
      setAttribute(section, ATTR_FLASH, '')
      window.setTimeout(() => section.removeAttribute(ATTR_FLASH), 950)
      // Two frames: one to apply the expansion, one to scroll after layout.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        checked.scrollIntoView({ block: 'nearest' })
      }))
    }

    /** Mount the stylesheet, the observer and the four delegated listeners. */
    const mount = () => {
      if (typeof document === 'undefined') return () => {}
      const style = document.createElement('style')
      style.setAttribute('data-plugin', PACKAGE_ID)
      style.setAttribute('data-plugin-css', STYLE_ID)
      style.textContent = CSS
      document.head.appendChild(style)

      const state = { disposed: false, timer: null }

      /** One pass over every mounted model-menu container, including empty results. */
      const run = () => {
        if (state.disposed) return
        const containers = document.querySelectorAll('[id$="-models"][role="menu"]')
        for (const container of containers) {
          const surface = surfaceOf(container)
          if (surface !== null) setAttribute(surface, ATTR_SURFACE, '')
          decorate(container)
          if (surface === null) continue
          if (container.querySelector(':scope > [data-menu-group]') !== null) {
            installLocateButton(surface, container, surface.querySelector(`[${ATTR_LOCATE}]`))
          } else {
            surface.querySelector(`[${ATTR_LOCATE}]`)?.remove()
          }
        }
      }

      const schedule = () => {
        if (state.disposed || state.timer !== null) return
        state.timer = window.setTimeout(() => {
          state.timer = null
          run()
        }, 24)
      }

      /** The group a foldable heading belongs to, or null. */
      const foldableOf = (element) => {
        const heading = element.closest('[data-menu-group-heading]')
        if (heading === null) return null
        const section = heading.parentElement
        if (section === null || !section.hasAttribute(ATTR_COLLAPSIBLE)) return null
        const container = section.parentElement
        if (container === null || container.getAttribute('role') !== 'menu') return null
        return { section, container }
      }

      /** Keep the row the keyboard is on: a heading is not a focusable node. */
      const onMouseDown = (event) => {
        const target = event.target
        if (!(target instanceof Element)) return
        if (foldableOf(target) === null) return
        event.preventDefault()
      }

      /** Right-click a provider heading to park or unpark it at the bottom. */
      const onContextMenu = (event) => {
        const target = event.target
        if (!(target instanceof Element)) return
        const foldable = foldableOf(target)
        if (foldable === null) return
        const { section, container } = foldable
        const rows = rowsOf(section)
        const key = providerKeyOf(section, rows)
        if (key === '') return
        if (isForced(container)) return
        const surface = surfaceOf(container)
        if (surface === null) return
        const bottomKeys = bottomKeysOf(surface)
        if (bottomKeys.has(key)) {
          // Restore its original place; leave the fold as the user left it.
          bottomKeys.delete(key)
          setAttribute(section, ATTR_BOTTOM, null)
        } else {
          // Park it: fold the group and move it below the unparked ones.
          bottomKeys.add(key)
          setAttribute(section, ATTR_BOTTOM, '')
          setAttribute(section, ATTR_COLLAPSED, '1')
          const search = searchOf(container)
          if (search !== null) search.focus({ preventScroll: true })
        }
        event.preventDefault()
        event.stopPropagation()
      }

      /** Fold or unfold the group whose heading was clicked. */
      const onClick = (event) => {
        const target = event.target
        if (!(target instanceof Element)) return
        if (target.closest(`[${ATTR_LOCATE}]`) !== null) {
          const surface = target.closest('[id$="-menu"]')
          const container = surface?.querySelector('[role="menu"][id$="-models"]')
          if (container instanceof Element) locateCurrent(container)
          event.preventDefault()
          event.stopPropagation()
          return
        }
        const foldable = foldableOf(target)
        if (foldable === null) return
        // While a query is typed every group is open; a toggle would be undone
        // by the next pass, so it is ignored instead of flickering.
        if (isForced(foldable.container)) return
        const { section, container } = foldable
        const collapsed = !section.hasAttribute(ATTR_COLLAPSED)
        setAttribute(section, ATTR_COLLAPSED, collapsed ? '1' : null)
        event.preventDefault()
        event.stopPropagation()
        // The row the keyboard is on may just have been hidden; hand it to a
        // row that is still drawn, or back to the search field.
        const active = document.activeElement
        if (!(active instanceof Element) || !section.contains(active) || !collapsed) return
        const search = searchOf(container)
        if (search !== null) {
          search.focus({ preventScroll: true })
          return
        }
        const next = [...container.querySelectorAll('button[role="menuitemradio"]:not([disabled])')].find(isRendered)
        if (next !== undefined) next.focus({ preventScroll: true })
      }

      /** Walk rendered model rows only, so a folded group is skipped. */
      const onKeyDown = (event) => {
        if (event.defaultPrevented || event.isComposing) return
        const key = event.key
        if (key !== 'ArrowDown' && key !== 'ArrowUp') return
        const target = event.target
        if (!(target instanceof Element)) return
        const surface = target.closest('[id$="-menu"]')
        if (surface === null) return
        const container = surface.querySelector('[role="menu"][id$="-models"]')
        if (container === null) return
        // With nothing folded the shipped handler is already correct, so the
        // keystroke is left to it.
        if (container.querySelector(`[${ATTR_COLLAPSED}]`) === null) return
        const rows = [...container.querySelectorAll('button[role="menuitemradio"]:not([disabled])')]
        const rendered = rows.filter(isRendered)
        if (rendered.length === 0) return
        let at = rendered.indexOf(document.activeElement)
        if (at < 0) {
          const highlighted = rendered.find(row => row.hasAttribute('data-highlighted'))
          const checked = rendered.find(row => row.getAttribute('aria-checked') === 'true')
          const anchor = highlighted ?? checked
          if (anchor !== undefined) at = rendered.indexOf(anchor)
        }
        const step = key === 'ArrowDown' ? 1 : -1
        const next = at < 0
          ? (step > 0 ? 0 : rendered.length - 1)
          : (at + step + rendered.length) % rendered.length
        const row = rendered[next]
        if (row === undefined) return
        event.preventDefault()
        event.stopPropagation()
        // Focusing the row is what tells the shipped picker which row is
        // highlighted; the search field takes the keystrokes back afterwards.
        row.focus({ preventScroll: true })
        const search = surface.querySelector('input[role="searchbox"]')
        if (search !== null && search !== document.activeElement) search.focus({ preventScroll: true })
      }

      /** A typed query reopens every group; clearing it restores the folds. */
      const onInput = (event) => {
        const target = event.target
        if (!(target instanceof HTMLInputElement)) return
        const surface = target.parentElement?.closest('[id$="-menu"]')
        if (surface === null || surface === undefined) return
        if (surface.querySelector('[role="menu"][id$="-models"]') === null) return
        schedule()
      }

      const observer = new MutationObserver((records) => {
        if (state.disposed) return
        let relevant = false
        let immediate = false
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (!(node instanceof Element)) continue
            if (node.matches('[data-menu-group]') || node.querySelector('[data-menu-group]') !== null) {
              immediate = true
              break
            }
          }
          if (immediate) break
          const host = record.target instanceof Element ? record.target : record.target.parentElement
          if (host !== null && host.closest('[data-menu-group]') !== null) relevant = true
        }
        if (!relevant && !immediate) return
        // The batch that opens a menu is handled before the browser paints, so
        // the list never flashes open and then collapses.
        if (immediate) run()
        else schedule()
      })
      observer.observe(document.body, { childList: true, subtree: true })

      document.addEventListener('mousedown', onMouseDown, true)
      document.addEventListener('contextmenu', onContextMenu, true)
      document.addEventListener('click', onClick, true)
      document.addEventListener('keydown', onKeyDown, true)
      document.addEventListener('input', onInput, true)
      run()

      // A handle for diagnosis from the page console; removed on disposal.
      globalThis.__dshModelGroupFold = { decorate: run, request: schedule }

      return () => {
        state.disposed = true
        if (state.timer !== null) window.clearTimeout(state.timer)
        observer.disconnect()
        document.removeEventListener('mousedown', onMouseDown, true)
        document.removeEventListener('contextmenu', onContextMenu, true)
        document.removeEventListener('click', onClick, true)
        document.removeEventListener('keydown', onKeyDown, true)
        document.removeEventListener('input', onInput, true)
        for (const section of document.querySelectorAll(`[${ATTR_COLLAPSIBLE}], [${ATTR_COLLAPSED}], [${ATTR_PROVIDER}], [${ATTR_BOTTOM}], [${ATTR_INIT}], [${ATTR_PRESEARCH}], [${ATTR_SEARCHING}], [${ATTR_SCROLL_TOP}], [${ATTR_FLASH}]`)) {
          section.removeAttribute(ATTR_COLLAPSIBLE)
          section.removeAttribute(ATTR_COLLAPSED)
          section.removeAttribute(ATTR_PROVIDER)
          section.removeAttribute(ATTR_BOTTOM)
          section.removeAttribute(ATTR_INIT)
          section.removeAttribute(ATTR_PRESEARCH)
          section.removeAttribute(ATTR_SEARCHING)
          section.removeAttribute(ATTR_SCROLL_TOP)
          section.removeAttribute(ATTR_FLASH)
        }
        for (const surface of document.querySelectorAll(`[${ATTR_SURFACE}]`)) surface.removeAttribute(ATTR_SURFACE)
        for (const locate of document.querySelectorAll(`[${ATTR_LOCATE}]`)) locate.remove()
        style.remove()
        if (globalThis.__dshModelGroupFold !== undefined) delete globalThis.__dshModelGroupFold
      }
    }

    /** Register the decoration for the lifetime of this client entry. */
    const apply = (ctx) => {
      ctx.effect(mount, 'model-group-fold: model menu folding')
    }

    return { apply }
  },
})
