// 서버 비밀값을 새로 만든다. VAPID 키를 나중에 바꾸면 모두의 웹 알림이 꺼진다.
import { randomBytes, webcrypto } from 'node:crypto';

const { publicKey, privateKey } = await webcrypto.subtle.generateKey(
	{ name: 'ECDSA', namedCurve: 'P-256' },
	true,
	['sign'],
);
const pub = Buffer.from(
	await webcrypto.subtle.exportKey('raw', publicKey),
).toString('base64url');
const { d } = await webcrypto.subtle.exportKey('jwk', privateKey);

console.log(`BETTER_AUTH_SECRET=${randomBytes(32).toString('base64url')}
VAPID_PUBLIC_KEY=${pub}
VAPID_PRIVATE_KEY=${d}`);
