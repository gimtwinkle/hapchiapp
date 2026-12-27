import { P } from '@/constants/palette';
import { Linking, Pressable, StyleSheet, Text } from 'react-native';

/** 누르면 전화가 걸리는 번호 */
export function PhoneLink({ phone, name }: { phone: string | null; name?: string | null }) {
	const number = phone?.replace(/[^\d+]/g, '');

	if (!number) return <Text style={styles.none}>📞 {phone || '-'}</Text>;

	return (
		<Pressable
			role="link"
			aria-label={`${name ? `${name} ` : ''}${phone} 전화 걸기`}
			style={styles.link}
			onPress={() => void Linking.openURL(`tel:${number}`).catch(() => {})}>
			<Text style={styles.text}>📞 {phone}</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	none: { marginTop: 6, fontSize: 14, color: P.muted },
	link: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' },
	text: {
		fontSize: 15,
		fontWeight: '600',
		color: P.teal,
		textDecorationLine: 'underline',
	},
});
