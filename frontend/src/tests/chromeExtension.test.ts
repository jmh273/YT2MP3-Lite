// extension/ 的純函式（沒有自己的測試環境，借用前端的 vitest）。
import { describe, it, expect } from 'vitest'
import { badgeFor, cleanTitle, friendlyError, parseSse, statusText, videoIdFromUrl } from '../../../extension/lib.js'

const ID = 'jNQXAC9IVRw'

describe('videoIdFromUrl', () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?list=PL123&v=${ID}&t=5s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}&list=RD`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}?feature=share`,
    `https://youtu.be/${ID}?si=x`,
  ])('認得 %s', (url) => expect(videoIdFromUrl(url)).toBe(ID))

  it.each([
    undefined,
    'chrome://newtab/',
    'https://www.youtube.com/',
    'https://www.youtube.com/playlist?list=PL123',
    'https://www.youtube.com/watch?v=short',
    `https://notyoutube.com/watch?v=${ID}`,
    `https://youtube.com.evil.test/watch?v=${ID}`,
  ])('不接受 %s', (url) => expect(videoIdFromUrl(url)).toBeNull())
})

it.each([
  ['(3) 我的歌 - YouTube', '我的歌'],
  ['A - B - YouTube', 'A - B'],
  ['Song | YouTube Music', 'Song'],
  ['YouTube', ''],
  ['YouTube Music', ''],
  ['www.youtube.com/watch?v=x', ''],
  ['How YouTube works', 'How YouTube works'],
  [undefined, ''],
])('cleanTitle(%s)', (raw, want) => expect(cleanTitle(raw)).toBe(want))

it('parseSse 保留沒收完的尾巴，接上後能解出', () => {
  const first = parseSse('data: {"a":1}\n\ndata: {"a"')
  expect(first.events).toEqual([{ a: 1 }])
  expect(parseSse(first.rest + ':2}\n\n').events).toEqual([{ a: 2 }])
})

it.each([
  ["Sign in to confirm you're not a bot", '暫時限制'],
  ['Unable to download webpage: [Errno 11001] getaddrinfo failed', '檢查網路'],
  ['Sign in to confirm your age', '登入'],
  ['[youtube] x: Video unavailable', '無法觀看'],
  ['Private video. Sign in if you have been granted access', '登入'],
  ['Requested format is not available', '更新下載元件'],
  ['Unable to download webpage: HTTP Error 403: Forbidden', '更新下載元件'],
  ['Postprocessing: ffprobe and ffmpeg not found', 'update.bat'],
])('friendlyError(%s) → %s', (raw, want) => expect(friendlyError(raw)).toContain(want))

it('badgeFor：未看過的錯誤優先，看過就回到剩餘數量', () => {
  const run = { status: 'downloading' }
  expect(badgeFor([run, { status: 'error' }]).text).toBe('!')
  expect(badgeFor([run, { status: 'error', seen: true }]).text).toBe('1')
  expect(badgeFor([{ status: 'done' }]).text).toBe('')
})

it('MP4 降畫質要標示', () => {
  expect(statusText({ status: 'done', downgraded: true, actualHeight: 360 })).toContain('360p')
  expect(statusText({ status: 'done' })).toBe('完成')
})
