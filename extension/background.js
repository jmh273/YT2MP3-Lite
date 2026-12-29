// 背景程式：持有下載佇列，一次一支交給 Lite。唯一會寫入 jobs 的地方。
import { badgeFor, friendlyError, isActive, parseSse } from './lib.js'

const LITE = 'http://127.0.0.1:8010'
const NATIVE_HOST = 'com.jmh273.yt2mp3_lite'
const START_TIMEOUT_MS = 60_000 // 第一次執行會被防毒掃描，啟動較慢

class UserError extends Error {}

let jobs = []
const loaded = chrome.storage.session.get('jobs').then((s) => {
  jobs = s.jobs ?? []
})

// 寫 storage 同時會重設背景程式的閒置計時，下載期間才不會被 Chrome 關掉。
async function save() {
  const { text, color } = badgeFor(jobs)
  await Promise.all([
    chrome.storage.session.set({ jobs }),
    chrome.action.setBadgeText({ text }),
    chrome.action.setBadgeBackgroundColor({ color }),
  ])
}

// ── 叫起 Lite ──────────────────────────────────────────────────────────────
async function liteReady() {
  try {
    const r = await fetch(`${LITE}/version`, { signal: AbortSignal.timeout(2000) })
    return r.ok && 'version' in (await r.json())
  } catch {
    return false
  }
}

async function ensureLite() {
  if (await liteReady()) return
  let reply
  try {
    reply = await chrome.runtime.sendNativeMessage(NATIVE_HOST, { type: 'start' })
  } catch (e) {
    console.error('native host', e)
    throw new UserError('叫不起 Lite，請先手動開啟一次 yt2mp3-lite.exe')
  }
  if (!reply?.ok) {
    console.error('native host', reply)
    throw new UserError('叫不起 Lite，請手動開啟 yt2mp3-lite.exe')
  }
  const deadline = Date.now() + START_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (await liteReady()) return
    await save()
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new UserError('Lite 沒有啟動成功，請手動開啟 yt2mp3-lite.exe')
}

// ── 下載 ───────────────────────────────────────────────────────────────────
async function fetchTitle(job) {
  const r = await fetch(`${LITE}/url-preview?url=${encodeURIComponent(job.url)}`)
  if (!r.ok) throw new Error(await r.text())
  return (await r.json()).videos[0]?.title || job.id
}

async function startTask(job) {
  if (!job.title) job.title = await fetchTitle(job)
  const r = await fetch(`${LITE}/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      videos: [{ video_id: job.id, title: job.title, url: job.url }],
      format: job.format,
      quality: job.quality,
    }),
  })
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`)
  job.taskId = (await r.json()).task_id
  await save()
}

async function followTask(job) {
  const lost = new UserError('Lite 被關掉了，請重新下載')
  let reader
  try {
    const r = await fetch(`${LITE}/download/progress/${job.taskId}`)
    reader = r.body.pipeThrough(new TextDecoderStream()).getReader()
  } catch {
    throw lost
  }
  let buffer = ''
  for (;;) {
    let chunk
    try {
      chunk = await reader.read()
    } catch {
      throw lost
    }
    if (chunk.done) throw lost // 正常結束時會先收到 done 或 error 而離開
    const { events, rest } = parseSse(buffer + chunk.value)
    buffer = rest
    for (const state of events) {
      if (state.error) throw lost // Lite 重開過，不認得這個工作
      const item = state.items?.[job.id]
      if (!item) continue
      if (item.status === 'error') throw new Error(item.error)
      if (item.status !== 'pending') job.status = item.status
      job.percent = item.percent
      if (item.status === 'done') {
        job.downgraded = item.downgraded ?? false
        job.actualHeight = item.actual_height
        return
      }
    }
    await save()
  }
}

let pumping = false
async function pump() {
  if (pumping) return
  pumping = true
  try {
    let job
    while ((job = jobs.find(isActive))) {
      try {
        if (!job.taskId) {
          job.status = 'starting'
          await save()
          await ensureLite()
          await startTask(job)
        }
        await followTask(job)
      } catch (e) {
        if (!(e instanceof UserError)) console.error(job.id, e)
        job.status = 'error'
        job.error = e instanceof UserError ? e.message : friendlyError(e.message)
        job.seen = false
      }
      await save()
    }
  } finally {
    pumping = false
  }
}

// ── 彈出視窗的要求 ─────────────────────────────────────────────────────────
const handlers = {
  async enqueue({ job }) {
    if (jobs.some((j) => j.id === job.id && isActive(j))) return
    jobs = jobs.filter((j) => j.status !== 'done' && j.id !== job.id)
    jobs.push({ ...job, status: 'queued', percent: 0 })
    await save()
    pump()
  },
  async dismiss({ id }) {
    jobs = jobs.filter((j) => j.id !== id || isActive(j))
    await save()
  },
  // 彈出視窗已經把錯誤顯示出來，圖示上的「!」就可以拿掉
  async seen() {
    for (const j of jobs) if (j.status === 'error') j.seen = true
    await save()
    pump()
  },
  async openLite() {
    await ensureLite()
    await chrome.tabs.create({ url: `${LITE}/` })
  },
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  loaded
    .then(() => handlers[message.type](message))
    .then(
      () => sendResponse({ ok: true }),
      (e) => sendResponse({ ok: false, error: e instanceof UserError ? e.message : '發生錯誤，請再試一次' }),
    )
  return true
})

loaded.then(pump)
