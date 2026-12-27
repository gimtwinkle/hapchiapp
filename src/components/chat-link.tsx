import { P } from '@/constants/palette';
import { Linking, Pressable, StyleSheet, Text } from 'react-native';

/** 선생님이 등록한 카카오톡 오픈채팅으로 간다. */
export function ChatLink({ url }: { url: string | null }) {
	if (!url) return null;

	return (
		<Pressable
			role="link"
			style={styles.button}
			onPress={() => void Linking.openURL(url).catch(() => {})}>
			<Text style={styles.text}>💬 카카오톡 오픈채팅으로 문의하기</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	button: {
		minHeight: 48,
		marginTop: 10,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: '#FEE500',
	},
	text: { fontSize: 15, fontWeight: '700', color: '#191919' },
});
