import {
	installGuide,
	promptInstall,
	useCanPrompt,
	useIsApp,
} from '@/lib/install';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** 웹 브라우저로 보고 있을 때만 나오는 설치 안내 */
export function InstallCard() {
	const isApp = useIsApp();
	const canPrompt = useCanPrompt();

	if (isApp) return null;

	const guide = canPrompt
		? '홈 화면에서 앱처럼 바로 열 수 있어요.'
		: installGuide();

	if (!guide) return null;

	return (
		<View style={styles.card}>
			<Text style={styles.title}>📲 앱으로 설치하기</Text>
			<Text style={styles.text}>{guide}</Text>

			{canPrompt ? (
				<Pressable
					role="button"
					style={styles.button}
					onPress={() => void promptInstall()}>
					<Text style={styles.buttonText}>설치하기</Text>
				</Pressable>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 18,
		padding: 18,
		marginBottom: 12,
	},
	title: {
		fontSize: 16,
		fontWeight: '800',
		color: '#31515C',
	},
	text: {
		marginTop: 6,
		fontSize: 14,
		lineHeight: 21,
		fontWeight: '600',
		color: '#5F7F8C',
	},
	button: {
		height: 44,
		marginTop: 12,
		borderRadius: 14,
		backgroundColor: '#00A8E8',
		alignItems: 'center',
		justifyContent: 'center',
	},
	buttonText: {
		color: '#FFFFFF',
		fontSize: 14,
		fontWeight: '900',
	},
});
