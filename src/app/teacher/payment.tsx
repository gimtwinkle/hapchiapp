import { MoneyInput } from '@/components/money-input';
import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, isSignedOut, messageOf } from '@/lib/api';
import { goBack } from '@/lib/navigation';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

type Payment = {
	pay_url: string | null;
	chat_url: string | null;
	pools: { id: string; name: string; entry_fee: number | null; weekend_fee: number | null }[];
	courses: { id: string; name: string; fee: number | null }[];
};

/** 선생님: 송금 링크, 오픈채팅, 풀장 입장료, 과정 수업료 */
export default function PaymentScreen() {
	const [data, setData] = useState<Payment | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		api<Payment>('/teacher/payment')
			.then(setData)
			.catch((e) => {
				if (isSignedOut(e)) router.replace('/auth/login');
				else setError(messageOf(e));
			});
	}, []);

	const change = (next: Partial<Payment>) =>
		setData((now) => now && { ...now, ...next });

	const save = async () => {
		if (!data || busy) return;
		setBusy(true);
		try {
			await api('/teacher/payment', {
				method: 'PUT',
				body: {
					payUrl: data.pay_url ?? '',
					chatUrl: data.chat_url ?? '',
					pools: data.pools.map(({ id, entry_fee, weekend_fee }) => ({
						id,
						fee: entry_fee,
						weekendFee: weekend_fee,
					})),
					courses: data.courses.map(({ id, fee }) => ({ id, fee })),
				},
			});
			Alert.alert('저장했어요', '다음 승인부터 이 금액이 채워져요. 이미 승인한 신청의 금액은 그대로예요.', [
				{ text: '확인', onPress: () => goBack('/teacher') },
			]);
		} catch (e) {
			Alert.alert('저장 실패', messageOf(e));
		} finally {
			setBusy(false);
		}
	};

	const link = (label: string, key: 'pay_url' | 'chat_url', placeholder: string) => (
		<>
			<Text style={styles.label}>{label}</Text>
			<TextInput
				aria-label={label}
				style={styles.input}
				placeholder={placeholder}
				placeholderTextColor={P.placeholder}
				autoCapitalize="none"
				autoCorrect={false}
				maxLength={500}
				value={data?.[key] ?? ''}
				onChangeText={(text) => change({ [key]: text })}
			/>
		</>
	);

	const money = (
		label: string,
		name: string,
		fee: number | null,
		onChange: (fee: number | null) => void,
	) => (
		<View style={styles.money}>
			<Text style={styles.label}>{label}</Text>
			<MoneyInput label={`${name} ${label}`} value={fee} onChange={onChange} />
		</View>
	);

	return (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			keyboardShouldPersistTaps="handled">
			<Pressable role="button" style={styles.back} onPress={() => goBack('/teacher')}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>
			<Text role="heading" style={styles.heading}>
				입금과 채팅
			</Text>

			{error ? (
				<Text style={styles.text}>{error}</Text>
			) : !data ? (
				<ActivityIndicator color={P.teal} />
			) : (
				<>
					<View style={styles.card}>
						<Text style={styles.title}>카카오 링크</Text>
						{link('카카오페이 송금 링크', 'pay_url', 'https://qr.kakaopay.com/...')}
						<Text style={styles.text}>
							승인한 학생에게 이 링크로 가는 송금 버튼이 보여요.
						</Text>
						{link('카카오톡 오픈채팅 링크', 'chat_url', 'https://open.kakao.com/o/...')}
						<Text style={styles.text}>
							내 학생의 홈과 일정 신청 화면에 문의 버튼이 보여요.
						</Text>
					</View>

					<View style={styles.card}>
						<Text style={styles.title}>풀장 입장료</Text>
						<Text style={styles.text}>
							승인할 때 자동으로 채워지는 기본 금액이에요. 토·일요일은 주말
							요금을 써요. 주말을 비우면 평일과 같아요.
						</Text>
						{data.pools.length ? (
							data.pools.map((pool) => {
								const set = (next: object) =>
									change({
										pools: data.pools.map((p) =>
											p.id === pool.id ? { ...p, ...next } : p,
										),
									});
								return (
									<View key={pool.id}>
										<Text style={styles.name}>{pool.name}</Text>
										<View style={styles.row}>
											{money('평일', pool.name, pool.entry_fee, (entry_fee) =>
												set({ entry_fee }),
											)}
											{money('주말', pool.name, pool.weekend_fee, (weekend_fee) =>
												set({ weekend_fee }),
											)}
										</View>
									</View>
								);
							})
						) : (
							<Text style={styles.text}>먼저 활동 풀장을 등록해 주세요.</Text>
						)}
					</View>

					<View style={styles.card}>
						<Text style={styles.title}>레벨 수업료</Text>
						<Text style={styles.text}>
							학생이 과정을 처음 등록할 때 한 번만 받아요. 등록을 승인할 때
							자동으로 채워져요.
						</Text>
						{data.courses.map((course) => (
							<View key={course.id}>
								{money(course.name, '수업료', course.fee, (fee) =>
									change({
										courses: data.courses.map((k) =>
											k.id === course.id ? { ...k, fee } : k,
										),
									}),
								)}
							</View>
						))}
					</View>

					<Pressable
						role="button"
						style={[styles.save, busy && styles.busy]}
						disabled={busy}
						onPress={() => void save()}>
						<Text style={styles.saveText}>{busy ? '저장 중...' : '저장하기'}</Text>
					</Pressable>
				</>
			)}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: P.mist },
	content: { padding: 24, paddingTop: 64, paddingBottom: 48 },
	back: {
		alignSelf: 'flex-start',
		paddingHorizontal: 14,
		paddingVertical: 9,
		marginBottom: 18,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	backText: { fontWeight: '600', color: P.ink },
	heading: { marginBottom: 16, fontSize: 30, fontWeight: '700', color: P.ink },
	card: {
		padding: 18,
		marginBottom: 12,
		borderRadius: 16,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	title: { fontSize: 17, fontWeight: '700', color: P.ink },
	text: { marginTop: 6, fontSize: 13, lineHeight: 19, color: P.muted },
	label: { marginTop: 12, marginBottom: 6, fontSize: 13, fontWeight: '600', color: P.muted },
	name: { marginTop: 14, fontSize: 15, fontWeight: '700', color: P.ink },
	row: { flexDirection: 'row', gap: 10 },
	money: { flex: 1, minWidth: 0 },
	input: {
		width: '100%',
		height: 48,
		paddingHorizontal: 12,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: P.mist,
		fontSize: 16,
		color: P.ink,
	},
	save: {
		height: 54,
		borderRadius: 14,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	busy: { opacity: 0.6 },
	saveText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
});
