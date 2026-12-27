import { AlertHost } from '@/lib/alert';
import '@/lib/install';
import { followWebPush } from '@/lib/webPush';
import { P } from '@/constants/palette';
import { Slot, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

export default function RootLayout() {
	useEffect(followWebPush, []);

	// 로그인하기 전 화면은 넓은 화면에서 사진과 나란히 놓인다 (components/ocean.tsx).
	const path = usePathname();
	const full = path === '/' || /^\/(auth|o)\//.test(path);

	return (
		<View style={styles.root}>
			<View style={[styles.page, !full && styles.column]}>
				<Slot />
			</View>
			<AlertHost />
		</View>
	);
}

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: P.mist,
	},
	page: {
		flex: 1,
		width: '100%',
	},
	// 컴퓨터의 넓은 화면에서 카드와 버튼이 끝없이 늘어나지 않도록
	column: Platform.OS === 'web' ? { maxWidth: 640, alignSelf: 'center' } : {},
});
