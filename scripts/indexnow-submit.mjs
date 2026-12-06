#!/usr/bin/env node
// Использование:
//   node scripts/indexnow-submit.mjs diff --new client/dist/sitemap.xml --old-url https://vozmimenya.ru/sitemap.xml --out indexnow-urls.txt
//     — до публикации: какие URL изменились относительно живого sitemap.
//   node scripts/indexnow-submit.mjs submit --file indexnow-urls.txt --key-file client/public/<key>.txt
//     — после публикации: отправить их в IndexNow.
import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { buildPayload, changedUrls, INDEXNOW_ENDPOINTS, parseSitemap } from './indexnow.mjs'

const SITE_ORIGIN = 'https://vozmimenya.ru'

function arg(name) {
  const index = process.argv.indexOf(`--${name}`)
  return index > 0 ? process.argv[index + 1] : undefined
}

async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw new Error(`${url} returned ${response.status}`)
  return response.text()
}

async function diff() {
  const newXml = await fs.readFile(arg('new'), 'utf8')
  let oldXml = ''
  try {
    oldXml = await fetchText(arg('old-url'))
  } catch (error) {
    // Без старого sitemap отправляем всё: это безопасно, лимит IndexNow — 10 000 URL.
    console.warn(`IndexNow: live sitemap unavailable, submitting all URLs (${error.message})`)
  }
  const urls = changedUrls(parseSitemap(oldXml), parseSitemap(newXml))
  await fs.writeFile(arg('out'), urls.join('\n') + (urls.length ? '\n' : ''), 'utf8')
  console.log(`IndexNow: ${urls.length} changed URLs`)
}

// В Cloud.ru оба sitemap и HTML доступны на диске до замены публичного каталога.
async function readOptional(file) {
  try {
    return await fs.readFile(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

async function builtSitemap(dir) {
  const file = path.join(dir, 'sitemap.xml')
  const entries = parseSitemap(await fs.readFile(file, 'utf8'))
  if (!entries.size) throw new Error(`Invalid sitemap: ${file}`)
  return entries
}

async function entryContent(dir, url) {
  const { origin, pathname, search, hash } = new URL(url)
  if (origin !== SITE_ORIGIN || search || hash || !/^\/[a-z0-9/_-]*$/i.test(pathname)) return null
  const html = await readOptional(path.join(dir, '.' + pathname, 'index.html'))
  if (html === null) return null

  // Хеши ассетов меняются при пересборке. Данные для гидрации содержат счётчики просмотров.
  return html
    .replace(/<(?:script|link)\b[^>]*(?:src|href)="\/assets\/[^"]+"[^>]*>(?:<\/script>)?/gi, '')
    .replace(/<script\b[^>]*id="__STATIC_DATA__"[^>]*>[\s\S]*?<\/script>/gi, '')
}

async function diffBuilt() {
  const before = arg('before')
  const after = arg('after')
  const pending = arg('out')
  const newEntries = await builtSitemap(after)
  const beforeExists = await fs.stat(before).then(() => true, (error) => {
    if (error.code === 'ENOENT') return false
    throw error
  })
  const oldEntries = beforeExists ? await builtSitemap(before) : new Map()
  const changed = new Set(changedUrls(oldEntries, newEntries))

  for (const url of newEntries.keys()) {
    if (!oldEntries.has(url) || changed.has(url)) continue
    const [oldHtml, newHtml] = await Promise.all([entryContent(before, url), entryContent(after, url)])
    if (oldHtml !== null && newHtml !== null && oldHtml !== newHtml) changed.add(url)
  }

  // Сохраняем предыдущую очередь, если тот релиз не прошёл проверки или отправка не удалась.
  const previous = (await readOptional(pending) || '').split('\n').filter(Boolean)
  const urls = buildPayload({ siteOrigin: SITE_ORIGIN, key: '', urls: [...previous, ...changed] }).urlList
  const temp = `${pending}.${randomUUID()}.tmp`
  await fs.writeFile(temp, urls.length ? urls.join('\n') + '\n' : '', { mode: 0o600 })
  await fs.rename(temp, pending)
  console.log(`IndexNow Cloud.ru: ${changed.size} changed URLs, ${urls.length} queued`)
}

async function findKeyFile(dir) {
  const candidates = (await fs.readdir(dir)).filter((name) => /^[a-z0-9-]{8,128}\.txt$/i.test(name))
  const keys = []
  for (const name of candidates) {
    const file = path.join(dir, name)
    const content = await fs.readFile(file, 'utf8')
    if (content.trim() === path.basename(name, '.txt')) keys.push(file)
  }
  if (keys.length !== 1) throw new Error(`Expected one IndexNow key file in ${dir}`)
  return keys[0]
}

async function submit() {
  const urls = (await fs.readFile(arg('file'), 'utf8')).split('\n').map((line) => line.trim()).filter(Boolean)
  if (!urls.length) {
    console.log('IndexNow: nothing to submit')
    return
  }
  const expectedSitemap = arg('verify-sitemap')
  if (expectedSitemap) {
    const [expected, published] = await Promise.all([
      fs.readFile(expectedSitemap, 'utf8'),
      fetchText(`${SITE_ORIGIN}/sitemap.xml`),
    ])
    if (expected.trim() !== published.trim()) throw new Error('Published sitemap differs from the release sitemap')
  }

  const keyFile = arg('key-file') || await findKeyFile(arg('key-dir'))
  const key = path.basename(keyFile, '.txt')
  const keyContent = (await fs.readFile(keyFile, 'utf8')).trim()
  if (keyContent !== key) throw new Error(`IndexNow key file ${keyFile} must contain its own name`)

  const payload = buildPayload({ siteOrigin: SITE_ORIGIN, key, urls })
  const accepted = await Promise.all(INDEXNOW_ENDPOINTS.map(async (endpoint) => {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000),
      })
      // 200 — принято, 202 — принято, ключ проверяется позже.
      console.log(`IndexNow ${endpoint}: HTTP ${response.status}, ${payload.urlList.length} URLs`)
      return response.status === 200 || response.status === 202
    } catch (error) {
      console.warn(`IndexNow ${endpoint}: ${error.message}`)
      return false
    }
  }))
  if (!accepted.some(Boolean)) process.exitCode = 1
}

const command = process.argv[2]
if (command === 'diff') await diff()
else if (command === 'diff-built') await diffBuilt()
else if (command === 'submit') await submit()
else {
  console.error('Usage: indexnow-submit.mjs diff|diff-built|submit ...')
  process.exitCode = 2
}
