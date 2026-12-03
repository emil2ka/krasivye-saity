// Оболочка: шапка с главами, левая панель, нижняя строка и выноски к деталям.
const $ = (s) => document.querySelector(s)

export function createUI(actions) {
  const panel = $('#panel'), nav = $('#nav'), readout = $('#readout'), tags = $('#tags'), svg = $('#leaders')
  const root = document.documentElement

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    b.blur()
    if (b.dataset.go) actions.go(b.dataset.go)
    else if (b.dataset.act) actions.act(b.dataset.act, b)
  })

  function setNav(chapters) {
    nav.innerHTML = chapters.map((c) => `<button data-go="${c.views[0].id}" data-ch="${c.id}" title="${c.title}">${c.nav}<span> ${c.short}</span></button>`).join('')
  }

  let last = ''
  function setReadout(big = '', eq = '', pop = false) {
    const key = `${big}|${eq}`
    if (key === last && !pop) return
    last = key
    readout.innerHTML = `${big ? `<div class="big">${big}</div>` : ''}${eq ? `<div class="eq">${eq}</div>` : ''}`
    readout.classList.remove('pop')
    if (pop) { void readout.offsetWidth; readout.classList.add('pop') }
  }

  // на узком экране меню и вкладки прокручиваются сами к открытому пункту
  function centerCurrent() {
    for (const strip of [nav, panel.querySelector('.tabs')]) {
      const b = strip?.querySelector('[aria-current="true"]')
      if (!b) continue
      const s = strip.getBoundingClientRect(), r = b.getBoundingClientRect()
      strip.scrollLeft += r.left + r.width / 2 - (s.left + s.width / 2)
    }
  }
  addEventListener('resize', centerCurrent)
  document.fonts?.ready.then(centerCurrent)

  function setView(view, ch) {
    root.dataset.view = view.id
    root.dataset.zoom = ''
    root.dataset.ch = ch.id
    for (const b of nav.children) b.setAttribute('aria-current', b.dataset.ch === ch.id)
    setReadout()
    if (view.id !== 'cover') {
      const tabs = ch.views.length > 1 ? `<div class="tabs">${ch.views.map((v) => `<button data-go="${v.id}" aria-current="${v === view}">${v.tab}</button>`).join('')}</div>` : ''
      panel.innerHTML = `<div class="num">${ch.num}</div>${tabs}${view.html}`
      panel.scrollTop = 0
    }
    centerCurrent()
  }

  const q = (sel) => panel.querySelector(sel)

  // ── выноски ──
  const pool = new Map()
  function label(id, cls, html) {
    let n = pool.get(id)
    if (!n) {
      const el = document.createElement('div')
      tags.append(el)
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      svg.prepend(path)
      n = { el, path, dots: [], html: null }
      pool.set(id, n)
    }
    if (n.html !== html || n.cls !== cls) { n.el.innerHTML = html; n.html = html; n.cls = cls; n.el.className = `tag ${cls}` }
    return n
  }
  // list: {id, cls, html, points:[[x,y]...], at:[x,y]}
  function drawTags(list) {
    const used = new Set()
    for (const t of list) {
      used.add(t.id)
      const n = label(t.id, t.cls, t.html)
      n.el.style.display = ''
      n.el.style.left = `${t.at[0]}px`
      n.el.style.top = `${t.at[1]}px`
      n.path.setAttribute('d', t.points.map((p) => `M${p[0]} ${p[1]}L${t.at[0]} ${t.at[1]}`).join(''))
      while (n.dots.length < t.points.length) { const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', 3.6); svg.append(c); n.dots.push(c) }
      n.dots.forEach((d, i) => { const p = t.points[i]; d.style.display = p ? '' : 'none'; if (p) { d.setAttribute('cx', p[0]); d.setAttribute('cy', p[1]) } })
    }
    for (const [id, n] of pool) if (!used.has(id)) { n.el.style.display = 'none'; n.path.setAttribute('d', ''); n.dots.forEach((d) => (d.style.display = 'none')) }
  }

  return {
    setNav, setView, drawTags, q,
    readout: setReadout,
    zoom(on) { root.dataset.zoom = on ? '1' : '' },
    text(sel, v) { const n = q(sel); if (n && n.textContent !== String(v)) n.textContent = v },
    html(sel, v) { const n = q(sel); if (n && n.dataset.h !== v) { n.innerHTML = v; n.dataset.h = v } },
    press(sel, on) { q(sel)?.setAttribute('aria-pressed', on) },
    enable(sel, on) { const n = q(sel); if (n && n.disabled === on) n.disabled = !on },
  }
}
