import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { getMe, messageOf } from '@/lib/api';
import {
	certificateUrl,
	chooseCertificate,
	removeCertificate,
} from '@/lib/certificate';
import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

/** 웹 전용. 자격증 사진을 넣거나 바꾸거나 지운다. 고르면 바로 저장되고, 넣지 않아도 된다. */
export function CertificateField() {
	const [saved, setSaved] = useState<string | null>();
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		if (Platform.OS !== 'web') return;
		getMe()
			.then(({ certificate }) => setSaved(certificate))
			.catch(() => {});
	}, []);

	if (saved === undefined) return null;

	const run = async (job: () => Promise<unknown>) => {
		setBusy(true);
		try {
			await job();
		} catch (error) {
			Alert.alert('저장하지 못했어요', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	const choose = () =>
		void run(async () => {
			const at = await chooseCertificate();
			if (at) setSaved(at);
		});

	const remove = () =>
		Alert.alert('자격증을 지울까요?', undefined, [
			{ text: '취소', style: 'cancel' },
			{
				text: '지우기',
				style: 'destructive',
				onPress: () =>
					void run(async () => {
						await removeCertificate();
						setSaved(null);
					}),
			},
		]);

	return (
		<View style={styles.field}>
			<Text style={styles.label}>자격증 사진 (선택)</Text>
			{saved ? (
				<Image
					source={{ uri: certificateUrl(saved) }}
					style={styles.image}
					resizeMode="contain"
					alt="내 자격증"
				/>
			) : null}
			<View style={styles.row}>
				<Pressable
					role="button"
					style={[styles.button, busy && styles.busy]}
					disabled={busy}
					onPress={choose}>
					<Text style={styles.text}>
						{busy ? '저장 중...' : saved ? '다른 사진으로 바꾸기' : '사진 고르기'}
					</Text>
				</Pressable>
				{saved ? (
					<Pressable
						role="button"
						aria-label="자격증 지우기"
						style={styles.remove}
						disabled={busy}
						onPress={remove}>
						<Text style={styles.removeText}>지우기</Text>
					</Pressable>
				) : null}
			</View>
			<Text style={styles.helper}>
				고르면 바로 저장돼요. 나만 볼 수 있고, 풀장에 들어갈 때 홈에서 바로
				보여줄 수 있어요.
			</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	field: { marginBottom: 14 },
	label: { marginBottom: 6, fontSize: 13, fontWeight: '600', color: P.muted },
	image: {
		width: '100%',
		height: 180,
		marginBottom: 8,
		borderRadius: 12,
		backgroundColor: P.mist,
	},
	row: { flexDirection: 'row', gap: 8 },
	button: {
		flex: 1,
		height: 48,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	busy: { opacity: 0.5 },
	text: { fontSize: 14, fontWeight: '700', color: P.ink },
	remove: { height: 48, paddingHorizontal: 14, justifyContent: 'center' },
	removeText: { fontSize: 14, fontWeight: '600', color: '#D94343' },
	helper: { marginTop: 8, fontSize: 13, lineHeight: 19, color: P.muted },
});
