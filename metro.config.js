const http = require('node:http');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// 개발할 때 /api 요청을 `wrangler dev`(8787)로 넘긴다. 웹과 폰의 앱이 배포됐을 때처럼 주소 하나만 쓰게 된다.
const { enhanceMiddleware } = config.server;
config.server.enhanceMiddleware = (middleware, server) => {
	const next = enhanceMiddleware
		? enhanceMiddleware(middleware, server)
		: middleware;

	return (req, res, done) => {
		if (!req.url.startsWith('/api/')) return next(req, res, done);

		const proxy = http.request(
			{
				host: '127.0.0.1',
				port: 8787,
				path: req.url,
				method: req.method,
				headers: req.headers,
			},
			(answer) => {
				res.writeHead(answer.statusCode, answer.headers);
				answer.pipe(res);
			},
		);
		proxy.on('error', () => {
			res.writeHead(502, { 'Content-Type': 'application/json' });
			res.end(JSON.stringify({ error: '서버(wrangler dev)가 꺼져 있어요.' }));
		});
		req.pipe(proxy);
	};
};

module.exports = config;
