import { P } from '@/constants/palette';
import { useTrial } from '@/lib/trial';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** 가입 화면을 시험하는 동안 아래에 보이는 띠 */
export function TrialBar() {
	const trial = useTrial();
	const { bottom } = useSafeAreaInsets();

	if (!trial) return null;

	return (
		<View style={[styles.bar, { paddingBottom: bottom + 8 }]}>
			<Text style={styles.text}>가입 테스트 중이에요. 저장되지 않아요.</Text>
			<Pressable
				role="button"
				style={styles.button}
				onPress={() => router.replace(trial.from)}>
				<Text style={styles.buttonText}>끝내기</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	bar: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 14,
		paddingTop: 8,
		paddingHorizontal: 16,
		backgroundColor: P.ink,
	},
	text: {
		flexShrink: 1,
		fontSize: 14,
		fontWeight: '600',
		color: '#FFFFFF',
	},
	button: {
		minHeight: 44,
		paddingHorizontal: 16,
		borderRadius: 12,
		justifyContent: 'center',
		backgroundColor: '#FFFFFF',
	},
	buttonText: {
		fontSize: 14,
		fontWeight: '700',
		color: P.ink,
	},
});
