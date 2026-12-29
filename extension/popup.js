import { cleanTitle, DEFAULT_PREFS, isActive, QUALITIES, statusText, videoIdFromUrl } from './lib.js'

const $ = (id) => document.getElementById(id)
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
const videoId = videoIdFromUrl(tab?.url)
const title = cleanTitle(tab?.title)
const prefs = { ...DEFAULT_PREFS, ...(await chrome.storage.local.get('prefs')).prefs }

$('title').textContent = videoId ? title || videoId : '請先打開 YouTube 影片'

// ── 格式與音質 ─────────────────────────────────────────────────────────────
function renderPrefs() {
  $('format').value = prefs.format
  const unit = prefs.format === 'mp3' ? ' kbps' : 'p'
  $('quality').replaceChildren(
    ...QUALITIES[prefs.format].map((q) => new Option(q + unit, q, false, q === prefs[prefs.format])),
  )
}
$('format').addEventListener('change', (e) => {
  prefs.format = e.target.value
  renderPrefs()
  chrome.storage.local.set({ prefs })
})
$('quality').addEventListener('change', (e) => {
  prefs[prefs.format] = Number(e.target.value)
  chrome.storage.local.set({ prefs })
})

// ── 工作清單 ───────────────────────────────────────────────────────────────
function el(tag, className, text = '') {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

function renderJob(job) {
  const li = document.createElement('li')
  const head = el('div', 'job-head')
  const name = el('span', 'job-title', job.title || job.id)
  name.title = job.title || job.id
  head.append(name)
  li.append(head)
  if (job.status === 'error') {
    const close = el('button', 'icon', '✕')
    close.title = '移除'
    close.addEventListener('click', () => send({ type: 'dismiss', id: job.id }))
    head.append(close)
    li.append(el('p', 'error', statusText(job)))
  } else {
    head.append(el('span', 'status', statusText(job)))
    if (job.status === 'downloading') {
      const bar = document.createElement('progress')
      bar.max = 100
      bar.value = job.percent
      li.append(bar)
    }
  }
  return li
}

// 進度每 0.5 秒更新一次；沒變的列沿用原節點，否則正在按的「移除」會被換掉。
let rows = new Map()
function renderJobs(jobs = []) {
  const next = new Map()
  for (const job of jobs) {
    const key = JSON.stringify({ ...job, seen: undefined })
    const old = rows.get(job.id)
    next.set(job.id, old?.key === key ? old : { key, li: renderJob(job) })
  }
  const nodes = [...next.values()].map((r) => r.li)
  const list = $('jobs')
  if (nodes.length !== list.children.length) list.replaceChildren(...nodes)
  else nodes.forEach((n, i) => n !== list.children[i] && list.children[i].replaceWith(n))
  rows = next
  $('download').disabled = !videoId || jobs.some((j) => j.id === videoId && isActive(j))
  if (jobs.some((j) => j.status === 'error' && !j.seen)) send({ type: 'seen' })
}

const send = (message) => chrome.runtime.sendMessage(message)

/** 使用者按的動作：失敗要看得到原因。 */
async function act(message) {
  $('message').hidden = true
  const reply = await send(message)
  $('message').textContent = reply?.error ?? ''
  $('message').hidden = !reply?.error
}

$('download').addEventListener('click', () => {
  $('download').disabled = true
  act({
    type: 'enqueue',
    job: {
      id: videoId,
      title,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      format: prefs.format,
      quality: prefs[prefs.format],
    },
  })
})
$('open-lite').addEventListener('click', async (e) => {
  const button = e.currentTarget
  button.disabled = true
  await act({ type: 'openLite' })
  button.disabled = false
})

renderPrefs()
chrome.storage.session.onChanged.addListener((c) => c.jobs && renderJobs(c.jobs.newValue))
renderJobs((await chrome.storage.session.get('jobs')).jobs)
send({ type: 'seen' }) // 順便喚醒背景程式，接回中斷的進度
