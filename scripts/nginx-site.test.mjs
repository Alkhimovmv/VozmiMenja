import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const ROOT = new URL('../', import.meta.url)

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

test('every frontend redirect is a permanent Nginx redirect that preserves query parameters', async () => {
  const [config, redirectsText] = await Promise.all([
    readFile(new URL('nginx/vozmimenya-site.conf', ROOT), 'utf8'),
    readFile(new URL('client/src/content/redirects.json', ROOT), 'utf8'),
  ])
  const redirects = JSON.parse(redirectsText)

  assert.equal(redirects['/blog/kak-pochistit-divan-i-kover-doma-kogda-nuzhen-moyushchij-pylesos'],
    '/blog/kak-pochistit-divan-i-kover-moyushchim-pylesosom')
  assert.equal(redirects['/blog/kakuyu-kameru-vzyat-v-puteshestvie-gopro-dji-osmo-pocket-ili-insta360'],
    '/blog/kakuyu-kameru-vzyat-v-puteshestvie-gopro-dji-insta360')
  assert.equal(redirects['/blog/puzzi-8-1-ili-puzzi-10-1-kakoj-moyushchij-pylesos-vzyat-dlya-himchistki-divana'],
    '/blog/puzzi-8-1-ili-puzzi-10-1-kakoj-moyushchij-pylesos-vzyat')

  assert.equal(redirects['/blog/puzzi-8-1-ili-10-1-kakoj-moyushchij-pylesos-vzyat'],
    '/blog/puzzi-8-1-ili-puzzi-10-1-kakoj-moyushchij-pylesos-vzyat')

  for (const [source, target] of Object.entries(redirects)) {
    const location = config.match(
      new RegExp(`location\\s*=\\s*${escapeRegExp(source)}\\s*\\{([^}]*)\\}`),
    )
    assert.ok(location, `${source} must have an exact Nginx location`)
    assert.match(
      location[1],
      new RegExp(`return\\s+301\\s+${escapeRegExp(target)}\\$is_args\\$args;`),
      `${source} must redirect permanently to ${target}`,
    )
  }
})

test('public HTML uses SSR microcache with a static failure fallback', async () => {
  const config = await readFile(new URL('nginx/vozmimenya-site.conf', ROOT), 'utf8')

  assert.match(config, /upstream\s+vozmimenya_ssr\s*\{[\s\S]*server\s+127\.0\.0\.1:3004;/)
  assert.match(config, /proxy_cache_path[\s\S]*keys_zone=vozmimenya_ssr:/)
  assert.match(config, /proxy_cache_valid\s+200\s+60s;/)
  assert.match(config, /proxy_cache_key\s+"\$scheme\$request_method\$host\$uri";/)
  assert.doesNotMatch(config, /proxy_cache_key[^;]*(?:\$args|\$request_uri)/)
  const cacheBypass = config.match(/map\s+"\$uri:\$args"\s+\$ssr_cache_bypass\s*\{([^}]*)\}/)
  assert.ok(cacheBypass, 'cache bypass must distinguish query variants of the home route')
  assert.match(cacheBypass[1], /~\^\/booking\(\?:\/success\)\?:\s+1;/)
  assert.match(cacheBypass[1], /~\^\/:\.\+\s+1;/, 'a root query may change the rendered title and canonical')

  assert.ok(cacheBypass[1].includes('~^/arenda-karaoke-komplekta-moskva:.+ 1;'))

  const publicLocation = [...config.matchAll(/location\s+\/\s*\{([\s\S]*?)\n\s*\}/g)]
    .find((match) => match[1].includes('proxy_pass'))
  assert.ok(publicLocation, 'public location must exist')
  assert.match(publicLocation[1], /proxy_pass\s+http:\/\/vozmimenya_ssr;/)
  assert.match(publicLocation[1], /proxy_cache_bypass\s+\$ssr_cache_bypass;/)
  assert.match(publicLocation[1], /proxy_no_cache\s+\$ssr_cache_bypass;/)
  assert.match(publicLocation[1], /proxy_intercept_errors\s+on;/)
  assert.match(publicLocation[1], /error_page\s+502\s+503\s+504\s+=\s+@static_fallback;/)
  assert.match(publicLocation[1], /proxy_cache_use_stale[^;]*timeout[^;]*http_500[^;]*http_504;/)
})

test('admin and assets stay static while fallback preserves real 404 responses', async () => {
  const config = await readFile(new URL('nginx/vozmimenya-site.conf', ROOT), 'utf8')

  const adminLocation = config.match(/location\s+\^~\s+\/admin\s*\{([\s\S]*?)\n\s*\}/)
  assert.ok(adminLocation, 'admin SPA location must exist')
  assert.match(adminLocation[1], /try_files\s+\$uri\s+\$uri\.html\s+\$uri\/index\.html\s+@admin_spa;/)
  assert.doesNotMatch(adminLocation[1], /proxy_pass/)

  const adminFallback = config.match(/location\s+@admin_spa\s*\{([\s\S]*?)\n\s*\}/)
  assert.ok(adminFallback, 'admin SPA must use a named fallback')
  assert.match(adminFallback[1], /rewrite\s+\^\s+\/index\.html\s+break;/)
  assert.doesNotMatch(adminFallback[1], /return\s+301/)

  const fallback = config.match(/location\s+@static_fallback\s*\{([\s\S]*?)\n\s*\}/)
  assert.ok(fallback, 'named static fallback must exist')
  assert.match(fallback[1], /try_files\s+\$uri\s+\$uri\.html\s+\$uri\/index\.html\s+=404;/)
  assert.match(fallback[1], /X-SSR-Fallback\s+"?static"?\s+always;/)

  const assets = config.match(/location\s+\^~\s+\/assets\/\s*\{([\s\S]*?)\n\s*\}/)
  assert.ok(assets, 'static asset location must exist')
  assert.match(assets[1], /try_files\s+\$uri\s+=404;/)
  assert.match(assets[1], /max-age=31536000, immutable/)
  assert.doesNotMatch(assets[1], /proxy_pass/)

  const indexNowKey = config.match(/location\s+~\*\s+"\^\/\[a-f0-9\]\{32\}\\\.txt\$"\s*\{([\s\S]*?)\n\s*\}/)
  assert.ok(indexNowKey, 'IndexNow key must have a static location')
  assert.match(indexNowKey[1], /try_files\s+\$uri\s+=404;/)
  assert.doesNotMatch(indexNowKey[1], /proxy_pass/)
})
