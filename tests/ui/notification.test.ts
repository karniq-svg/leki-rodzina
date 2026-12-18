import { expect, test } from 'vitest'
import { notificationOptions } from '../../src/lib/notification.ts'

test('a repeated reminder with the same tag alerts again (renotify) and carries the target URL', () => {
  const o = notificationOptions({ title: 'Przypomnienie (2/3): 08:00', body: 'Zosia · Antybiotyk 5 ml', tag: 'dose-x', url: '#/dzis', badge: 1 }, 'pwa-192x192.png')
  expect(o).toEqual({ body: 'Zosia · Antybiotyk 5 ml', tag: 'dose-x', renotify: true, data: { url: '#/dzis' }, icon: 'pwa-192x192.png', badge: 'pwa-192x192.png' })
})
