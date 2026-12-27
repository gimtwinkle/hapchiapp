import { router, type Href } from 'expo-router';

/** 웹에서 새로고침하거나 주소로 바로 들어오면 돌아갈 화면이 없으므로 fallback으로 간다. */
export function goBack(fallback: Href) {
	if (router.canGoBack()) {
		router.back();
		return;
	}

	router.replace(fallback);
}
