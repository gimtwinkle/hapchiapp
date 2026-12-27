import { InstallSheet } from '@/components/install-sheet';
import { Alert } from '@/lib/alert';
import { getMe, messageOf, type Role } from '@/lib/api';
import { recommendPush } from '@/lib/pushPrompt';
import { firstPushPrompt, turnOnWebPush, webPushState } from '@/lib/webPush';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

/** 웹 전용. 가입하고 처음 들어온 화면에서 알림을 켜라고 한 번 권한다. 이미 켰거나 막아 두었으면 묻지 않는다. */
export function PushPrompt({
	role,
	onAsked,
}: {
	role: Role;
	/** 권하는 창을 띄웠거나 띄울 필요가 없을 때. 다른 창은 이 뒤에 띄워야 순서가 맞는다. */
	onAsked?: () => void;
}) {
	const [guide, setGuide] = useState(false);
	const close = useCallback(() => setGuide(false), []);

	useEffect(() => {
		if (Platform.OS !== 'web') {
			onAsked?.();
			return;
		}
		let active = true;

		getMe()
			.then(({ id, push_key: key, brand }) => {
				const state = webPushState();
				if (!active || !key || (state !== 'off' && state !== 'install')) return;
				if (!firstPushPrompt(id, role)) return;

				if (state === 'install') {
					recommendPush(
						role,
						() => {
							// 단체가 있으면 그 이름과 아이콘으로 설치되는 화면에서 안내한다.
							if (brand) window.location.assign(`/o/${brand.code}?install=1`);
							else setGuide(true);
						},
						true,
					);
					return;
				}

				recommendPush(role, () => {
					turnOnWebPush(key, id).catch((error) =>
						Alert.alert('알림을 켜지 못했어요', messageOf(error)),
					);
				});
			})
			.catch(() => {})
			.finally(() => {
				if (active) onAsked?.();
			});

		return () => {
			active = false;
		};
		// 처음 한 번만 묻는다.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [role]);

	return guide ? <InstallSheet branded={false} onClose={close} /> : null;
}
