import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { getMe, messageOf } from '@/lib/api';
import { certificateUrl, chooseCertificate } from '@/lib/certificate';
import { useEffect, useState } from 'react';
import {
	Image,
	Modal,
	Platform,
	Pressable,
	StyleSheet,
	Text,
	View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** 웹 전용. 홈에서 한 번 눌러 자격증을 화면 가득 보여준다. 아직 없으면 사진을 고르게 한다. */
export function CertificateButton() {
	const { top, bottom } = useSafeAreaInsets();
	const [me, setMe] = useState<{ name: string | null } | null>(null);
	const [saved, setSaved] = useState<string | null>(null);
	const [open, setOpen] = useState(false);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		if (Platform.OS !== 'web') return;

		getMe()
			.then(({ name, certificate }) => {
				setMe({ name });
				setSaved(certificate);
				// 풀장에서는 인터넷이 느릴 수 있어서 미리 받아 둔다.
				if (certificate) Image.prefetch(certificateUrl(certificate)).catch(() => {});
			})
			.catch(() => {});
	}, []);

	if (!me) return null;

	const press = async () => {
		if (saved) {
			setOpen(true);
			return;
		}

		setBusy(true);
		try {
			const at = await chooseCertificate();
			if (at) {
				setSaved(at);
				setOpen(true);
			}
		} catch (error) {
			Alert.alert('자격증을 등록하지 못했어요', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	return (
		<>
			<Pressable
				role="button"
				style={[styles.button, !saved && styles.empty]}
				disabled={busy}
				onPress={() => void press()}>
				<Text style={[styles.text, !saved && styles.emptyText]}>
					{busy
						? '저장 중...'
						: saved
							? '🪪 내 자격증 보여주기'
							: '🪪 내 자격증 등록하기'}
				</Text>
			</Pressable>

			{open && saved ? (
				<Modal visible onRequestClose={() => setOpen(false)}>
					<View
						style={[
							styles.sheet,
							{ paddingTop: top + 16, paddingBottom: bottom + 16 },
						]}>
						<Text role="heading" style={styles.name}>
							{me.name ?? '내'} 자격증
						</Text>
						<Image
							source={{ uri: certificateUrl(saved) }}
							style={styles.image}
							resizeMode="contain"
							alt="내 자격증"
							onError={() => {
								setOpen(false);
								Alert.alert(
									'자격증을 불러오지 못했어요',
									'인터넷 연결을 확인하고 다시 눌러 주세요.',
								);
							}}
						/>
						<Pressable
							role="button"
							style={styles.close}
							onPress={() => setOpen(false)}>
							<Text style={styles.closeText}>닫기</Text>
						</Pressable>
					</View>
				</Modal>
			) : null}
		</>
	);
}

const styles = StyleSheet.create({
	button: {
		height: 52,
		marginBottom: 12,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.ink,
	},
	empty: {
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	text: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
	emptyText: { fontSize: 14, color: P.ink },
	// 접수대에서 잘 보이도록 밝은 바탕
	sheet: { flex: 1, paddingHorizontal: 16, backgroundColor: '#FFFFFF' },
	name: {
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
