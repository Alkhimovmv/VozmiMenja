import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const run = promisify(execFile)
const cli = fileURLToPath(new URL('./indexnow-submit.mjs', import.meta.url))
const origin = 'https://vozmimenya.ru'
const sitemap = (paths) => `<urlset>${paths.map((route) => `<url><loc>${origin}${route}</loc><lastmod>2026-12-06</lastmod></url>`).join('')}</urlset>`

test('Cloud.ru queues same-day content changes, additions and removals, but ignores rebuilt assets', async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'indexnow-cloud-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const before = path.join(temp, 'live')
  const after = path.join(temp, 'next')
  const queue = path.join(temp, 'pending.txt')

  for (const [dir, paths, hash, text] of [
    [before, ['/same', '/changed', '/removed'], 'first', 'old'],
    [after, ['/same', '/changed', '/new'], 'next', 'new'],
  ]) {
    await mkdir(dir)
    await writeFile(path.join(dir, 'sitemap.xml'), sitemap(paths))
    for (const route of ['/same', '/changed']) {
      const entry = path.join(dir, route.slice(1))
      await mkdir(entry)
      await writeFile(path.join(entry, 'index.html'), `<title>Equipment</title><script type="module" src="/assets/app-${hash}.js"></script>
<link rel="stylesheet" href="/assets/style-${hash}.css"><main>${route === '/same' ? 'unchanged' : text}</main>
<script type="application/json" id="__STATIC_DATA__">{"views":"${hash}"}</script>`)
    }
  }

  await writeFile(queue, `${origin}/previously-pending\n`)
  await run(process.execPath, [cli, 'diff-built', '--before', before, '--after', after, '--out', queue])
  assert.deepEqual((await readFile(queue, 'utf8')).trim().split('\n').sort(), [
    `${origin}/changed`, `${origin}/new`, `${origin}/previously-pending`, `${origin}/removed`,
  ])
})

test('Cloud.ru rejects an invalid existing sitemap and preserves the pending queue', async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'indexnow-cloud-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const before = path.join(temp, 'live')
  const after = path.join(temp, 'next')
  const queue = path.join(temp, 'pending.txt')
  await mkdir(before)
  await mkdir(after)
  await writeFile(path.join(before, 'sitemap.xml'), '<html>error</html>')
  await writeFile(path.join(after, 'sitemap.xml'), sitemap(['/new']))
  await writeFile(queue, `${origin}/pending\n`)
  await assert.rejects(run(process.execPath, [cli, 'diff-built', '--before', before, '--after', after, '--out', queue]), /Invalid sitemap/)
  assert.equal(await readFile(queue, 'utf8'), `${origin}/pending\n`)
})

test('Cloud.ru prepares the queue before replacing public files and submits after application checks', async () => {
  const source = await readFile(new URL('../deploy-local.sh', import.meta.url), 'utf8')
  assert.match(source, /prepare_indexnow_release[\s\S]*?mv \/var\/www\/html\/vozmimenya\.ru\.new /)
  assert.match(source, /reload_nginx_after_health\s+submit_indexnow_release/)
  assert.match(source, /restart_services\s+submit_indexnow_release/)
})

test('verification refuses to submit to IndexNow before the expected sitemap is reachable', async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'indexnow-cloud-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const queue = path.join(temp, 'pending.txt')
  const expected = path.join(temp, 'sitemap.xml')
  const mock = path.join(temp, 'mock.mjs')
  await writeFile(queue, `${origin}/new\n`)
  await writeFile(expected, sitemap(['/new']))
  await writeFile(mock, `globalThis.fetch = async (url) => {
    if (url !== '${origin}/sitemap.xml') throw new Error('Unexpected request: ' + url)
    return new Response(${JSON.stringify(sitemap(['/old']))})
  }`)
  await assert.rejects(
    run(process.execPath, ['--import', mock, cli, 'submit', '--file', queue, '--verify-sitemap', expected]),
    /Published sitemap differs/,
  )
})

test('Cloud.ru preserves the pending URLs on rejection and clears them after acceptance', async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'indexnow-cloud-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const deploy = fileURLToPath(new URL('../deploy-local.sh', import.meta.url))
  const logs = path.join(temp, 'logs')
  const queue = path.join(logs, 'indexnow-pending.txt')
  await mkdir(logs)
  await writeFile(queue, `${origin}/new\n`)

  const command = 'source "$1"; PROJECT_DIR="$2"; node() { echo "Mock IndexNow status $MOCK_RESULT"; return "$MOCK_RESULT"; }; submit_indexnow_release'
  await run('bash', ['-c', command, 'deploy-test', deploy, temp], {
    env: { ...process.env, MOCK_RESULT: '1' },
  })
  assert.equal(await readFile(queue, 'utf8'), `${origin}/new\n`)
  await run('bash', ['-c', command, 'deploy-test', deploy, temp], {
    env: { ...process.env, MOCK_RESULT: '0' },
  })
  await assert.rejects(readFile(queue, 'utf8'), { code: 'ENOENT' })
  const log = await readFile(path.join(logs, 'indexnow.log'), 'utf8')
  assert.match(log, /Mock IndexNow status 1/)
  assert.match(log, /Mock IndexNow status 0/)
})
