import { afterEach, expect, test } from 'vitest'
import { enablePush, pushState, resyncPush, urlBase64ToUint8Array } from '../../src/lib/push.ts'
import { createFakeBackend } from '../../src/data/fakeApi.ts'
import { stubPush, unstubPush } from './pushStubs.ts'

afterEach(unstubPush)

test('urlBase64ToUint8Array decodes URL-safe base64 without padding', () => {
  expect([...urlBase64ToUint8Array('AQID')]).toEqual([1, 2, 3])
  expect([...urlBase64ToUint8Array('-_8')]).toEqual([251, 255])
})

test('pushState reflects support, permission and subscription', async () => {
  expect(await pushState()).toBe('unsupported')
  stubPush({ permission: 'denied' })
  expect(await pushState()).toBe('denied')
  stubPush({ permission: 'default' })
  expect(await pushState()).toBe('off')
  stubPush({ permission: 'granted' })
  expect(await pushState()).toBe('off')
  stubPush({ permission: 'granted', subscribed: true })
  expect(await pushState()).toBe('on')
})

test('enablePush asks for permission, subscribes with userVisibleOnly and saves the subscription', async () => {
  const backend = createFakeBackend({ now: () => new Date('2026-12-18T12:00:00Z') })
  const api = backend.client()
  await api.sendCode('a@example.com')
  await api.verifyCode('a@example.com', '123456')
  await api.createFamily('Mama')
  const { subscribe } = stubPush({ permission: 'default', grantOnRequest: 'granted' })
  expect(await enablePush(api, 'AQID')).toBe('on')
  expect(subscribe).toHaveBeenCalledTimes(1)
  expect(subscribe.mock.calls[0][0].userVisibleOnly).toBe(true)
  expect(backend.store.subscriptions).toHaveLength(1)
})

test('enablePush reports a refused permission and does not subscribe', async () => {
  const backend = createFakeBackend({ now: () => new Date() })
  const { subscribe } = stubPush({ permission: 'default', grantOnRequest: 'denied' })
  expect(await enablePush(backend.client(), 'AQID')).toBe('denied')
  expect(subscribe).not.toHaveBeenCalled()
})

test('resyncPush re-saves an existing subscription (the server may have lost it) and does nothing otherwise', async () => {
  const backend = createFakeBackend({ now: () => new Date('2026-12-18T12:00:00Z') })
  const api = backend.client()
  await api.sendCode('a@example.com')
  await api.verifyCode('a@example.com', '123456')
  await api.createFamily('Mama')
  stubPush({ permission: 'default' })
  await resyncPush(api)
  expect(backend.store.subscriptions).toHaveLength(0)
  unstubPush()
  stubPush({ permission: 'granted', subscribed: true })
  await resyncPush(api)
  expect(backend.store.subscriptions).toHaveLength(1)
})
