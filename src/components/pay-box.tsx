import { P } from '@/constants/palette';
import { won } from '@/lib/request';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

/** 학생에게 보여주는 입금 안내: 금액, 카카오페이 송금 링크, 입금했다고 알리는 버튼 */
export function PayBox({
	label,
	fee,
	payUrl,
	due,
	sent,
	busy,
	onSent,
}: {
	label: string;
	/** null: 선생님이 정하지 않음 */
	fee: number | null;
	payUrl: string | null;
	due?: string | null;
	/** 이미 입금했다고 알렸다 */
	sent: boolean;
	busy: boolean;
	onSent: () => void;
}) {
	return (
		<View style={styles.box}>
			<Text style={styles.label}>{label}</Text>
			<Text style={styles.fee}>
				{fee === null ? '금액은 선생님께 확인해 주세요' : won(fee)}
			</Text>
			{due ? <Text style={styles.text}>{due}</Text> : null}

			{sent ? (
				<Text style={styles.sent}>
					✅ 입금했다고 알렸어요. 선생님이 확인하고 있어요.
				</Text>
			) : (
				<>
					{payUrl ? (
						<Pressable
							role="link"
							style={styles.pay}
							onPress={() => void Linking.openURL(payUrl).catch(() => {})}>
							<Text style={styles.payText}>카카오페이로 송금하기</Text>
						</Pressable>
					) : (
						<Text style={styles.text}>
							선생님이 아직 송금 링크를 등록하지 않았어요. 입금 방법을 선생님께
							물어봐 주세요.
						</Text>
					)}
					<Pressable
						role="button"
						style={styles.button}
						disabled={busy}
						onPress={onSent}>
						<Text style={styles.buttonText}>
							{busy ? '처리 중...' : '입금했어요'}
						</Text>
					</Pressable>
				</>
			)}
			<Text style={styles.text}>환불은 선생님과 상의해 주세요.</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	box: { padding: 16, marginTop: 12, borderRadius: 14, backgroundColor: P.mist },
	label: { fontSize: 13, fontWeight: '600', color: P.muted },
	fee: { marginTop: 4, fontSize: 20, fontWeight: '700', color: P.ink },
	text: { marginTop: 6, fontSize: 13, lineHeight: 19, color: P.muted },
	sent: { marginTop: 10, fontSize: 14, lineHeight: 20, fontWeight: '600', color: P.teal },
	// 카카오 노랑
	pay: {
		minHeight: 48,
		marginTop: 12,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: '#FEE500',
	},
	payText: { fontSize: 15, fontWeight: '700', color: '#191919' },
	button: {
		minHeight: 48,
		marginTop: 8,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	buttonText: { fontSize: 15, fontWeight: '700', color: P.ink },
});
