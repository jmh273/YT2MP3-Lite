// 純函式：不碰 chrome API，方便單元測試。

export const QUALITIES = { mp3: [128, 192, 256, 320], mp4: [360, 480, 720, 1080] }
export const DEFAULT_PREFS = { format: 'mp3', mp3: 192, mp4: 720 }

const VIDEO_ID = /^[\w-]{11}$/

/** 從網址取出影片 ID；不是 YouTube 單支影片頁就回 null。 */
export function videoIdFromUrl(url) {
  let u
  try {
    u = new URL(url)
  } catch {
    return null
  }
  let id = null
  if (u.hostname === 'youtu.be') {
    id = u.pathname.split('/')[1]
  } else if (u.hostname === 'youtube.com' || u.hostname.endsWith('.youtube.com')) {
    if (u.pathname === '/watch') id = u.searchParams.get('v')
    else id = u.pathname.match(/^\/(?:shorts|live)\/([^/]+)/)?.[1]
  }
  return id && VIDEO_ID.test(id) ? id : null
}

/** 分頁標題去掉通知數與網站名；還沒載入標題時回空字串。 */
export function cleanTitle(tabTitle) {
  const t = (tabTitle ?? '')
    .replace(/^\(\d+\+?\)\s*/, '')
    .replace(/(^|\s+[-|]\s+)YouTube( Music)?$/, '')
    .trim()
  return /^(https?:\/\/|(www\.|music\.|m\.)?youtube\.com|youtu\.be)/.test(t) ? '' : t
}

/** 累積的 SSE 文字 → 已完整的事件，以及還沒收完的尾巴。 */
export function parseSse(buffer) {
  const parts = buffer.split('\n\n')
  const rest = parts.pop()
  const events = parts.filter((p) => p.startsWith('data: ')).map((p) => JSON.parse(p.slice(6)))
  return { events, rest }
}

const UPDATE_HINT = '請到 Lite 的「設定」按「更新下載元件」，再重開 Lite'

/** yt-dlp 的英文錯誤 → 使用者能照做的一句話。 */
export function friendlyError(raw) {
  const s = String(raw ?? '')
  if (/not a bot|429|too many requests/i.test(s)) return 'YouTube 暫時限制下載，請過一陣子再試'
  if (/getaddrinfo|timed out|connection (refused|reset|aborted)|unreachable/i.test(s)) return '連不上 YouTube，請檢查網路'
  if (/sign in|confirm your age|age-restricted|members-only|join this channel/i.test(s)) return '這支影片要登入才能看，無法下載'
  // 「Requested format is not available」是下載元件過舊，不能算進這一類
  if (/private video|video (is |has been )?(unavailable|private|removed)|not available in your country|not made this video available|account .*terminated/i.test(s))
    return '這支影片無法觀看（已移除、不公開或有地區限制）'
  if (/no space|errno 28/i.test(s)) return '磁碟空間不足'
  if (/ffmpeg|ffprobe/i.test(s)) return '轉檔失敗，請執行 update.bat 更新 Lite'
  return `下載失敗，${UPDATE_HINT}`
}

export const isActive = (job) => job.status !== 'done' && job.status !== 'error'

export function badgeFor(jobs) {
  if (jobs.some((j) => j.status === 'error' && !j.seen)) return { text: '!', color: '#c62828' }
  const n = jobs.filter(isActive).length
  return { text: n ? String(n) : '', color: '#1565c0' }
}

/** 列在標題下的狀態文字。 */
export function statusText(job) {
  switch (job.status) {
    case 'queued':
      return '等候中'
    case 'starting':
      return '準備中'
    case 'downloading':
      return `${Math.floor(job.percent ?? 0)}%`
    case 'converting':
      return '轉檔中'
    case 'retrying':
      return '重試中'
    case 'done':
      return job.downgraded ? `完成，⚠ 實際畫質 ${job.actualHeight}p` : '完成'
    default:
      return job.error
  }
}
