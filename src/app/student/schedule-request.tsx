import {
	DateRequestForm,
	type Blocked,
	type TeacherPool,
} from '@/components/date-request-form';
import { P } from '@/constants/palette';
import { useHydrated } from '@/hooks/use-hydrated';
import { Alert } from '@/lib/alert';
import { api, getMe, isSignedOut, messageOf } from '@/lib/api';
import { dayName, lessonType } from '@/lib/lesson';
import { goBack } from '@/lib/navigation';
import { dateTime, won } from '@/lib/request';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

/** 자리가 남아 지금 신청할 수 있는 수업 */
type OpenClass = {
	id: string;
	title: string;
	start_date: string;
	end_date: string;
	start_time: string | null;
	memo: string | null;
	pool_name: string;
	lesson_type: string;
	capacity: number;
	taken: number;
	/** 풀장 입장료. 정하지 않았으면 null */
	fee: number | null;
	/** 지금 신청하면 이때까지 입금해야 한다 */
	due_at: string;
};

type Options = {
	teacher: { id: string; name: string | null } | null;
	pools: TeacherPool[];
	classes: OpenClass[];
	blocked: Blocked[];
	/** 한국 날짜 */
	today: string;
};

/** 수업을 신청하려면 있어야 하는 학생 정보 */
const INFO = [
	{ key: 'name', label: '이름', placeholder: '이름' },
	{ key: 'phone', label: '전화번호', placeholder: '010-0000-0000' },
	{ key: 'footSize', label: '발 사이즈', placeholder: '예: 245' },
] as const;
type Info = Record<(typeof INFO)[number]['key'], string>;

/** 선생님이 올린 수업을 골라 신청한다. 마땅한 수업이 없으면 다른 날짜를 요청한다. */
export default function ScheduleRequestScreen() {
	const { event } = useLocalSearchParams<{ event?: string }>();
	const hydrated = useHydrated();
	const [options, setOptions] = useState<Options | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [picked, setPicked] = useState<string | null>(null);
	const [asking, setAsking] = useState(false);
	const [info, setInfo] = useState<Info | null>(null);
	/** 처음에 비어 있던 항목만 입력받는다 */
	const [missing, setMissing] = useState<(keyof Info)[]>([]);
	const [busy, setBusy] = useState(false);

	const load = useCallback(async () => {
		try {
			const [me, next] = await Promise.all([
				getMe(),
				api<Options>('/student/schedule'),
			]);
			const now = {
				name: me.name ?? '',
				phone: me.phone ?? '',
				footSize: me.foot_size ?? '',
			};
			setInfo((typed) => typed ?? now);
			setMissing(INFO.map(({ key }) => key).filter((key) => !now[key]));
			setOptions(next);
			setError(null);
		} catch (e) {
			if (isSignedOut(e)) router.replace('/auth/login');
			else setError(messageOf(e));
		}
	}, []);

	useEffect(() => {
		if (!hydrated) return;
		if (event) setPicked(event);
		void load();
	}, [hydrated, event, load]);

	// 입금 기한은 지금부터 세므로, 수업을 골라 둔 동안 1분마다 새로 받는다.
	useEffect(() => {
		if (!picked) return;
		const refresh = () =>
			void api<Options>('/student/schedule').then(setOptions, () => {});
		refresh();
		const timer = setInterval(refresh, 60_000);
		return () => clearInterval(timer);
	}, [picked]);

	const prepare = async () => {
		if (!info || !missing.length) return true;
		const empty = INFO.find(({ key }) => missing.includes(key) && !info[key].trim());
		if (empty) {
			Alert.alert('학생 정보 확인', `${empty.label}을(를) 입력해 주세요.`);
			return false;
		}
		await api('/profile', { method: 'PUT', body: info });
		setMissing([]);
		return true;
	};

	const apply = async () => {
		if (busy) return;
		setBusy(true);
		try {
			if (await prepare()) {
				const { id } = await api<{ id: string }>(`/events/${picked}/request`, {
					body: {
						dueAt: options?.classes.find((item) => item.id === picked)?.due_at,
					},
				});
				router.replace(`/request?id=${id}&as=student`);
				return;
			}
		} catch (e) {
			Alert.alert('신청하지 못했어요', messageOf(e));
			await load(); // 그 사이 자리가 찼을 수 있다.
		}
		setBusy(false);
	};

	const infoCard =
		info && missing.length ? (
			<View style={styles.info}>
				<Text style={styles.infoTitle}>신청에 필요한 정보를 적어 주세요</Text>
				{INFO.filter(({ key }) => missing.includes(key)).map(
					({ key, label, placeholder }) => (
						<View key={key}>
							<Text style={styles.label}>{label}</Text>
							<TextInput
								aria-label={label}
								style={styles.input}
								placeholder={placeholder}
								placeholderTextColor={P.placeholder}
								inputMode={key === 'phone' ? 'tel' : 'text'}
								maxLength={key === 'footSize' ? 20 : 40}
								value={info[key]}
								onChangeText={(text) => setInfo({ ...info, [key]: text })}
							/>
						</View>
					),
				)}
			</View>
		) : null;

	return (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			keyboardShouldPersistTaps="handled">
			<Pressable role="button" style={styles.back} onPress={() => goBack('/student')}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>
			<Text role="heading" style={styles.heading}>
				수업 신청
			</Text>

			{error ? (
				<View style={styles.card}>
					<Text style={styles.text}>{error}</Text>
					<Pressable role="button" onPress={() => void load()}>
						<Text style={styles.link}>다시 불러오기</Text>
					</Pressable>
				</View>
			) : !options ? (
				<ActivityIndicator color={P.teal} />
			) : !options.teacher ? (
				<View style={styles.card}>
					<Text style={styles.text}>
						선생님이 등록 요청을 수락하면 수업을 신청할 수 있어요.
					</Text>
				</View>
			) : (
				<>
					<Text style={styles.desc}>
						{options.teacher.name ?? '선생님'} 선생님이 올린 수업이에요. 신청하면
						바로 자리가 잡혀요. 기한 안에 입금하지 않으면 자동으로 취소돼요.
					</Text>

					{options.classes.length ? null : (
						<View style={styles.card}>
							<Text style={styles.text}>
								지금 신청할 수 있는 수업이 없어요. 새 수업이 올라오면 여기에 보여요.
							</Text>
						</View>
					)}

					{options.classes.map((item) => {
						const on = item.id === picked;
						return (
							<View key={item.id} style={[styles.card, on && styles.cardOn]}>
								<Pressable
									role="button"
									aria-expanded={on}
									aria-label={`${dayName(item.start_date)} ${item.start_time ?? ''} ${item.title}`}
									onPress={() => {
										setPicked(on ? null : item.id);
										setAsking(false);
									}}>
									<View style={styles.row}>
										<Text style={styles.when}>
											{dayName(item.start_date)}
											{item.end_date !== item.start_date
												? ` ~ ${dayName(item.end_date)}`
												: ''}{' '}
											· {item.start_time ?? '시간 협의'}
										</Text>
										<Text style={styles.seats}>
											{item.capacity - item.taken}자리 남음
										</Text>
									</View>
									<Text style={styles.title}>{item.title}</Text>
									<Text style={styles.text}>
										{[
											item.pool_name,
											lessonType(item.lesson_type),
											item.fee !== null && `입장료 ${won(item.fee)}`,
										]
											.filter(Boolean)
											.join(' · ')}
									</Text>
									{item.memo ? <Text style={styles.text}>{item.memo}</Text> : null}
								</Pressable>
								{on ? (
									<>
										{infoCard}
										<View style={styles.due}>
											<Text style={styles.dueText}>
												⏰ 입금 기한: {dateTime(item.due_at)}
											</Text>
											<Text style={styles.text}>
												지금 신청하면 이때까지 입금하고 ‘입금했어요’를 눌러야 해요.
											</Text>
										</View>
										<Pressable
											role="button"
											style={[styles.button, busy && styles.busy]}
											disabled={busy}
											onPress={() => void apply()}>
											<Text style={styles.buttonText}>
												{busy ? '신청 중...' : '이 수업 신청하기'}
											</Text>
										</Pressable>
									</>
								) : null}
							</View>
						);
					})}

					{asking && options.pools.length ? (
						<>
							{infoCard}
							<DateRequestForm
								pools={options.pools}
								blocked={options.blocked}
								today={options.today}
								prepare={prepare}
								onSent={() => router.replace('/student')}
							/>
						</>
					) : options.pools.length ? (
						<Pressable
							role="button"
							style={styles.ask}
							onPress={() => {
								setAsking(true);
								setPicked(null);
							}}>
							<Text style={styles.askText}>
								맞는 수업이 없나요? 원하는 날짜 요청하기
							</Text>
						</Pressable>
					) : null}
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
	heading: { fontSize: 30, fontWeight: '700', color: P.ink },
	desc: {
		marginTop: 8,
		marginBottom: 16,
		fontSize: 15,
		lineHeight: 22,
		color: P.muted,
	},
	card: {
		padding: 16,
		marginBottom: 10,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	cardOn: { borderColor: P.teal },
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 8,
	},
	when: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: P.teal },
	seats: {
		paddingHorizontal: 10,
		paddingVertical: 4,
		borderRadius: 999,
		overflow: 'hidden',
		backgroundColor: P.tint,
		fontSize: 12,
		fontWeight: '700',
		color: P.teal,
	},
	title: { marginTop: 6, fontSize: 16, fontWeight: '700', color: P.ink },
	text: { marginTop: 4, fontSize: 14, lineHeight: 20, color: P.muted },
	due: { padding: 14, marginTop: 12, borderRadius: 12, backgroundColor: P.tint },
	dueText: { fontSize: 15, fontWeight: '700', color: P.ink },
	info: { padding: 14, marginTop: 12, borderRadius: 12, backgroundColor: P.mist },
	infoTitle: { fontSize: 14, fontWeight: '700', color: P.ink },
	label: {
		marginTop: 10,
		marginBottom: 6,
		fontSize: 13,
		fontWeight: '600',
		color: P.muted,
	},
	input: {
		height: 48,
		paddingHorizontal: 12,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
		fontSize: 16,
		color: P.ink,
	},
	button: {
		minHeight: 50,
		marginTop: 12,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	busy: { opacity: 0.6 },
	buttonText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
	link: { paddingVertical: 10, fontSize: 14, fontWeight: '700', color: P.teal },
	ask: { minHeight: 44, marginTop: 6, alignItems: 'center', justifyContent: 'center' },
	askText: {
		fontSize: 13,
		fontWeight: '600',
		textDecorationLine: 'underline',
		color: P.muted,
	},
});
