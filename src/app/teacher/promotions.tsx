import { PromotionForm } from '@/components/promotion-form';
import { Price } from '@/components/promotion-row';
import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, isSignedOut, messageOf } from '@/lib/api';
import { goBack } from '@/lib/navigation';
import { period, photoUrl, type Promotion } from '@/lib/promotion';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';

type Mine = Promotion & {
	/** 선생님이 내렸다 */
	hidden: boolean;
};

const KINDS = [
	{ kind: 'deal', title: '🔥 강사 할인 특가', add: '특가 상품 등록' },
	{ kind: 'tour', title: '✈️ 투어 공지', add: '투어 공지 등록' },
] as const;

/** 지금 학생 홈에 보이는지. server/index.ts의 /api/student/home과 같은 기준이다. */
function statusOf(item: Mine, today: string) {
	if (item.end_date < today) return '기간 끝남';
	if (item.hidden) return '내림';
	return item.kind === 'deal' && item.start_date > today ? '노출 예정' : '노출 중';
}

/** 학생 홈 위쪽에 보일 특가 상품과 투어 공지를 관리한다. */
export default function PromotionsScreen() {
	const [data, setData] = useState<{ today: string; promotions: Mine[] } | null>(null);
	/** 열려 있는 입력창. item이 없으면 새로 등록하는 중 */
	const [form, setForm] = useState<{ kind: Promotion['kind']; item?: Mine } | null>(null);
	const [busy, setBusy] = useState(false);

	const load = useCallback(
		async () => setData(await api('/teacher/promotions')),
		[],
	);

	useEffect(() => {
		load().catch((error) => {
			if (isSignedOut(error)) {
				router.replace('/auth/login');
				return;
			}

			Alert.alert('불러오지 못했어요', messageOf(error));
			router.replace('/teacher');
		});
	}, [load]);

	const run = async (work: () => Promise<unknown>) => {
		if (busy) return;
		setBusy(true);
		try {
			await work();
			await load();
		} catch (error) {
			Alert.alert('처리 실패', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	const hide = (item: Mine) =>
		void run(() =>
			api(`/teacher/promotions/${item.id}/hidden`, {
				method: 'PUT',
				body: { hidden: !item.hidden },
			}),
		);

	const remove = (item: Mine) =>
		Alert.alert('삭제할까요?', `${item.title}\n지우면 되돌릴 수 없어요.`, [
			{ text: '취소', style: 'cancel' },
			{
				text: '삭제',
				style: 'destructive',
				onPress: () =>
					void run(() =>
						api(`/teacher/promotions/${item.id}`, { method: 'DELETE' }),
					),
			},
		]);

	if (!data) {
		return (
			<View style={styles.center}>
				<ActivityIndicator color={P.teal} />
			</View>
		);
	}

	const button = (item: Mine, text: string, onPress: () => void, danger = false) => (
		<Pressable
			role="button"
			aria-label={`${item.title} ${text}`}
			style={styles.action}
			disabled={busy}
			onPress={onPress}>
			<Text style={[styles.actionText, danger && styles.danger]}>{text}</Text>
		</Pressable>
	);

	return (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			keyboardShouldPersistTaps="handled">
			<Pressable
				role="button"
				style={styles.backButton}
				onPress={() => goBack('/teacher')}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text role="heading" style={styles.title}>
				특가와 투어
			</Text>
			<Text style={styles.desc}>
				등록하면 내 학생들의 홈 화면 위쪽에 보여요.
			</Text>

			{KINDS.map(({ kind, title, add }) => {
				const items = data.promotions.filter((item) => item.kind === kind);
				const adding = form?.kind === kind && !form.item;

				return (
					<View key={kind} style={styles.section}>
						<Text role="heading" style={styles.heading}>
							{title}
						</Text>

						{adding ? (
							<PromotionForm
								kind={kind}
								today={data.today}
								onSaved={load}
								onClose={() => setForm(null)}
							/>
						) : (
							<Pressable
								role="button"
								style={styles.add}
								onPress={() => setForm({ kind })}>
								<Text style={styles.addText}>+ {add}</Text>
							</Pressable>
						)}

						{items.map((item) => {
							if (form?.item?.id === item.id) {
								return (
									<PromotionForm
										key={item.id}
										kind={kind}
										today={data.today}
										item={item}
										onSaved={load}
										onClose={() => setForm(null)}
									/>
								);
							}

							const status = statusOf(item, data.today);
							return (
								<View key={item.id} style={styles.card}>
									<Text
										style={[
											styles.status,
											status === '노출 중' && styles.live,
										]}>
										{status}
									</Text>
									{item.photo_id ? (
										<Image
											source={{ uri: photoUrl(item.photo_id) }}
											style={styles.photo}
											resizeMode="cover"
											alt=""
										/>
									) : null}
									<Text style={styles.name}>{item.title}</Text>
									<Text style={styles.date}>
										{kind === 'deal' ? '노출 기간 ' : ''}
										{period(item.start_date, item.end_date)}
									</Text>
									<Price item={item} />
									<View style={styles.actions}>
										{status === '기간 끝남'
											? null
											: button(
													item,
													item.hidden ? '다시 올리기' : '내리기',
													() => hide(item),
												)}
										{button(item, '수정', () => setForm({ kind, item }))}
										{button(item, '삭제', () => remove(item), true)}
									</View>
								</View>
							);
						})}
					</View>
				);
			})}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	center: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.mist,
	},
	container: { flex: 1, backgroundColor: P.mist },
	content: { padding: 24, paddingTop: 64, paddingBottom: 48 },
	backButton: {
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
	title: { fontSize: 30, fontWeight: '700', color: P.ink },
	desc: { marginTop: 8, fontSize: 15, lineHeight: 22, color: P.muted },
	section: { marginTop: 28 },
	heading: { marginBottom: 12, fontSize: 20, fontWeight: '700', color: P.ink },
	add: {
		height: 50,
		marginBottom: 12,
		borderRadius: 14,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	addText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
	card: {
		padding: 16,
		marginBottom: 12,
		borderRadius: 16,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	status: {
		alignSelf: 'flex-start',
		paddingHorizontal: 10,
		paddingVertical: 4,
		marginBottom: 8,
		borderRadius: 8,
		overflow: 'hidden',
		backgroundColor: P.tint,
		fontSize: 12,
		fontWeight: '700',
		color: P.muted,
	},
	live: { backgroundColor: P.teal, color: '#FFFFFF' },
	photo: {
		width: 88,
		height: 88,
		marginBottom: 10,
		borderRadius: 10,
		backgroundColor: P.mist,
	},
	name: { fontSize: 16, lineHeight: 23, fontWeight: '700', color: P.ink },
	date: { marginTop: 2, marginBottom: 6, fontSize: 13, color: P.muted },
	actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
	action: {
		flex: 1,
		height: 44,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	actionText: { fontSize: 14, fontWeight: '700', color: P.ink },
	danger: { color: '#B42318' },
});
