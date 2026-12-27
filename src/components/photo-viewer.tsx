import { P } from '@/constants/palette';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** 자격증 사진 한 장을 화면 가득 보여준다. */
export function PhotoViewer({
	title,
	uri,
	onClose,
	onError,
}: {
	title: string;
	uri: string;
	onClose: () => void;
	onError: () => void;
}) {
	const { top, bottom } = useSafeAreaInsets();

	return (
		<Modal visible onRequestClose={onClose}>
			<View
				style={[
					styles.sheet,
					{ paddingTop: top + 16, paddingBottom: bottom + 16 },
				]}>
				<Text role="heading" style={styles.title}>
					{title}
				</Text>
				<Image
					source={{ uri }}
					style={styles.image}
					resizeMode="contain"
					alt={title}
					onError={onError}
				/>
				<Pressable role="button" style={styles.close} onPress={onClose}>
					<Text style={styles.closeText}>닫기</Text>
				</Pressable>
			</View>
		</Modal>
	);
}

const styles = StyleSheet.create({
	// 접수대에서 잘 보이도록 밝은 바탕
	sheet: { flex: 1, paddingHorizontal: 16, backgroundColor: '#FFFFFF' },
	title: {
		marginBottom: 12,
		fontSize: 20,
		fontWeight: '700',
		textAlign: 'center',
		color: P.ink,
	},
	image: { flex: 1, width: '100%' },
	close: {
		height: 52,
		marginTop: 16,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.ink,
	},
	closeText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
});
