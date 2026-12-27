import { useSyncExternalStore } from 'react';

const noSubscription = () => () => {};

/**
 * 미리 만들어 둔 웹 HTML에는 주소의 ?값이 없다. 그 값을 화면에 그리려면
 * 첫 렌더는 HTML과 똑같이 값 없이 그리고, 이것이 true가 된 뒤에 그려야 한다.
 */
export const useHydrated = () =>
	useSyncExternalStore(
		noSubscription,
		() => true,
		() => false,
	);
