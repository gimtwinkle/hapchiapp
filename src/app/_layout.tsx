import { AlertHost } from '@/lib/alert';
import '@/lib/install';
import { followWebPush } from '@/lib/webPush';
import { Slot } from 'expo-router';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

export default function RootLayout() {
	useEffect(followWebPush, []);

	return (
		<View style={styles.root}>
			<View style={styles.page}>
				<Slot />
			</View>
			<AlertHost />
		</View>
	);
}

const styles = StyleSheet.create({
	root: {
		flex: 1,
		backgroundColor: '#EAF8FF',
	},
	page: {
		flex: 1,
		width: '100%',
		// 컴퓨터의 넓은 화면에서 카드와 버튼이 끝없이 늘어나지 않도록
		...(Platform.OS === 'web' ? { maxWidth: 640, alignSelf: 'center' } : null),
	},
});
