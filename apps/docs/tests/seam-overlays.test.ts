import { describe, expect, it, vi, afterEach } from 'vitest'
import { syncSeamOverlays } from '../src/renderer/editor/pagination-gaps'

/** wrap holding one table row whose cell text the cut anchor points into */
function pageWrap(): { wrap: HTMLElement; text: Text; table: HTMLElement; cell: HTMLElement } {
  const wrap = document.createElement('div')
  wrap.className = 'page-wrap'
  wrap.innerHTML =
    '<div class="doc-page"><table><tbody><tr><td>cell</td><td>next</td></tr></tbody></table></div>'
  document.body.appendChild(wrap)
  const table = wrap.querySelector('table') as HTMLElement
  const cell = wrap.querySelector('td') as HTMLElement
  return { wrap, text: cell.firstChild as Text, table, cell }
}

const rect = (left: number, top: number, width: number, height = 0): DOMRect =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
  }) as DOMRect

afterEach(() => {
  document.body.textContent = ''
  vi.unstubAllGlobals()
})

describe('syncSeamOverlays', () => {
  it('draws one rule on the cut, spanning the table, centred on the boundary', () => {
    const { wrap, text, table, cell } = pageWrap()
    wrap.getBoundingClientRect = () => rect(0, 100, 800, 2000)
    table.getBoundingClientRect = () => rect(40, 0, 600, 120)
    // the anchor line's rect comes from the text's parent box (jsdom ranges are empty)
    cell.getBoundingClientRect = () => rect(40, 500, 300, 20)
    vi.stubGlobal('getComputedStyle', () => ({
      getPropertyValue: (name: string) =>
        name === 'border-bottom-width'
          ? '2px'
          : name === 'border-bottom-style'
            ? 'solid'
            : name === 'border-bottom-color'
              ? 'rgb(1, 2, 3)'
              : '',
    }))

    syncSeamOverlays(wrap, [{ node: text, charOffset: 0 }], 2)

    const layer = wrap.querySelector(':scope > .page-seam-overlays') as HTMLElement
    expect(layer).not.toBeNull()
    const seams = layer.querySelectorAll('.page-seam')
    expect(seams).toHaveLength(1)
    // (anchor top 500 - wrap top 100) / zoom 2
    expect((seams[0] as HTMLElement).style.top).toBe('200px')
    const rule = seams[0].querySelector('.page-seam-rule') as HTMLElement
    expect(rule.style.top).toBe('-1px')
    expect(rule.style.left).toBe('20px')
    expect(rule.style.width).toBe('300px')
    expect(rule.style.height).toBe('2px')
    expect(rule.style.background).toBe('rgb(1, 2, 3)')
  })

  it('draws nothing for a borderless table', () => {
    const { wrap, text, table } = pageWrap()
    wrap.getBoundingClientRect = () => rect(0, 0, 800, 1000)
    table.getBoundingClientRect = () => rect(40, 0, 600, 120)
    vi.stubGlobal('getComputedStyle', () => ({
      getPropertyValue: (name: string) => (name.endsWith('-width') ? '0px' : ''),
    }))

    syncSeamOverlays(wrap, [{ node: text, charOffset: 0 }], 1)

    expect(wrap.querySelectorAll('.page-seam-rule')).toHaveLength(0)
  })

  it('skips a border whose style is none', () => {
    const { wrap, text, table } = pageWrap()
    wrap.getBoundingClientRect = () => rect(0, 0, 800, 1000)
    table.getBoundingClientRect = () => rect(40, 0, 600, 120)
    vi.stubGlobal('getComputedStyle', () => ({
      getPropertyValue: (name: string) =>
        name.endsWith('-width') ? '2px' : name.endsWith('-style') ? 'none' : 'rgb(0, 0, 0)',
    }))

    syncSeamOverlays(wrap, [{ node: text, charOffset: 0 }], 1)

    expect(wrap.querySelectorAll('.page-seam-rule')).toHaveLength(0)
  })

  it('removes the layer when no cut is left', () => {
    const { wrap, text } = pageWrap()
    wrap.getBoundingClientRect = () => rect(0, 0, 800, 1000)
    const layer = document.createElement('div')
    layer.className = 'page-seam-overlays'
    wrap.appendChild(layer)

    syncSeamOverlays(wrap, [{ node: text, charOffset: 0 }], 1)
    syncSeamOverlays(wrap, [], 1)

    expect(wrap.querySelector('.page-seam-overlays')).toBeNull()
  })
})
