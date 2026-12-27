// 알림만 맡는다(src/lib/webPush.ts). 페이지를 저장해 두거나 여기서 내보내지 않는다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
	let m = {};
	try {
		m = e.data.json();
	} catch {}
	// 무엇이든 꼭 보여줘야 한다. 아니면 브라우저가 권한을 거둬 간다.
	e.waitUntil(
		self.registration.showNotification(m.title || 'hapch, Im ok!', {
			body: m.body || '',
			icon: '/icon-192.png',
			data: { url: m.url || '/' },
		}),
	);
});

self.addEventListener('notificationclick', (e) => {
	e.notification.close();
	const url = new URL(e.notification.data?.url || '/', self.location.origin);
	if (url.origin !== self.location.origin) return;
	e.waitUntil(
		(async () => {
			const open = await self.clients.matchAll({
				type: 'window',
				includeUncontrolled: true,
			});
			const page = open.find((c) => c.visibilityState === 'visible') || open[0];
			if (!page) return self.clients.openWindow(url.href);
			await page.focus().catch(() => {});
			page.postMessage({ open: url.pathname + url.search }); // 페이지가 스스로 옮겨 간다
		})(),
	);
});
