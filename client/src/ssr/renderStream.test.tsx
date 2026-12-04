import assert from 'node:assert/strict'
import test from 'node:test'
import React, { lazy, Suspense } from 'react'
import { renderBufferedStream } from './renderStream'

test('waits for lazy content before returning HTML', async () => {
  const LazyHeading = lazy(async () => ({ default: () => <h1>SSR готов</h1> }))
  const result = await renderBufferedStream(
    <Suspense fallback={<p>Загрузка</p>}><LazyHeading /></Suspense>,
  )
  assert.match(result.html, /SSR готов/)
  assert.doesNotMatch(result.html, /Загрузка/)
  assert.deepEqual(result.errors, [])
})

test('preserves Cyrillic text across React production buffer boundaries', async () => {
  const text = 'Комплект для аренды. '.repeat(24)
  const blocks = Array.from({ length: 28 }, (_, index) => text + 'ы'.repeat(index))
  const result = await renderBufferedStream(<main>{blocks.map((block, index) => <p key={index}>{block}</p>)}</main>)

  assert.equal(result.html, `<main>${blocks.map((block) => `<p>${block}</p>`).join('')}</main>`)
})
