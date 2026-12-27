import { APP_NAME } from '@/lib/brand';
import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/** 웹 전용: 모든 페이지의 HTML 틀. 빌드할 때 Node에서만 실행된다. */
export default function Root({ children }: PropsWithChildren) {
	return (
		<html lang="ko">
			<head>
				<meta charSet="utf-8" />
				{/* 16px보다 작은 입력창을 눌러도 iOS가 화면을 확대하지 않도록 maximum-scale을 둔다. */}
				<meta
					name="viewport"
					content="width=device-width, initial-scale=1, maximum-scale=1"
				/>
				<title>{APP_NAME}</title>
				<meta
					name="description"
					content="프리다이빙 수업 일정과 수행 과제를 함께 관리해요"
				/>
				{/* 카카오톡 같은 곳에 주소를 보냈을 때의 미리보기. 그림은 전체 주소여야 한다. 단체 앱은 server/brand.ts가 바꾼다. */}
				<meta property="og:title" content={APP_NAME} />
				<meta
					property="og:description"
					content="프리다이빙 수업 일정과 수행 과제를 함께 관리해요"
				/>
				<meta
					property="og:image"
					content="https://hapchiapp.whatev.workers.dev/icon-512.png"
				/>
				<meta name="theme-color" content="#072E42" />
				<link rel="manifest" href="/manifest.json" />
				<link rel="apple-touch-icon" href="/apple-icon.png" />
				<meta name="mobile-web-app-capable" content="yes" />
				<meta name="apple-mobile-web-app-capable" content="yes" />
				<meta name="apple-mobile-web-app-title" content={APP_NAME} />
				<ScrollViewStyleReset />
				<style
					dangerouslySetInnerHTML={{ __html: 'body{background-color:#F7FAFB;word-break:keep-all}' }}
				/>
			</head>
			<body>{children}</body>
		</html>
	);
}
