import { ChatLink } from '@/components/chat-link';
import { LeftTasks, type Task } from '@/components/left-tasks';
import { MoneyInput } from '@/components/money-input';
import { PayBox } from '@/components/pay-box';
import { PhoneLink } from '@/components/phone-link';
import { TimeField } from '@/components/time-field';
import { WebDateInput } from '@/components/web-date-input';
import { P } from '@/constants/palette';
import { useHydrated } from '@/hooks/use-hydrated';
import { Alert } from '@/lib/alert';
import { api, isSignedOut, messageOf, type Role } from '@/lib/api';
import { lessonType } from '@/lib/lesson';
import { goBack } from '@/lib/navigation';
import {
	dateTime,
	expired,
	overdue,
	proposalText,
	requestWhen,
	stageLabel,
	teacherStep,
	STAGES,
	won,
	type RequestRow,
} from '@/lib/request';
import { timeToSave } from '@/lib/time';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

type Detail = RequestRow & {
	role: Role;
	today: string;
	/** 신청할 때 학생이 적은 말 */
	memo: string | null;
	/** 승인할 때 정해진 풀장 입장료 */
	fee: number | null;
	/** 이 풀장의 기본 입장료. 선생님에게만 쓴다 */
	default_fee?: number | null;
	entry_fee: number | null;
	weekend_fee: number | null;
	capacity: number | null;
	taken: number;
	other_phone: string | null;
	/** 선생님의 송금 링크와 오픈채팅 */
	pay_url: string | null;
	chat_url: string | null;
	/** 제안을 지금 받아들일 때의 입금 기한 */
	accept_due_at: string | null;
	/** 이 학생의 수행과제. 선생님에게만 온다 */
	tasks?: Task[];
	memo_list: { id: string; from_role: Role; text: string; created_at: string }[];
};

/** 선생님이 다음 단계로 넘기는 버튼 */
const NEXT = {
	payment: { to: 'paid', text: '입금 확인', ask: '입금을 확인했나요?' },
	paid: {
		to: 'confirmed',
		text: '풀장 예약 완료',
		ask: '풀장 예약을 마쳤나요? 수업이 바로 확정돼요.',
	},
} as const;

/** 일정 신청 하나: 단계, 날짜 제안, 입금 안내, 메모. 학생과 그 선생님이 함께 쓴다. */
export default function RequestScreen() {
	const { id, as } = useLocalSearchParams<{ id?: string; as?: string }>();
	const hydrated = useHydrated();
	const [request, setRequest] = useState<Detail | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [memo, setMemo] = useState('');
	const [proposing, setProposing] = useState(false);
	const [date, setDate] = useState('');
	const [time, setTime] = useState('');
	/** 이 학생에게만 고친 금액. undefined: 기본 금액 그대로 */
	const [fee, setFee] = useState<number | null>();

	/** quiet: 뒤에서 새로 불러오는 중. 실패해도 보던 화면을 그대로 둔다. */
	const load = useCallback(
		async (quiet = false) => {
			try {
				setRequest(
					await api<Detail>(
						`/schedule-requests/${encodeURIComponent(id ?? '')}?as=${as === 'teacher' ? 'teacher' : 'student'}`,
					),
				);
				setError(null);
			} catch (e) {
				if (isSignedOut(e)) router.replace('/auth/login');
				else if (!quiet) setError(messageOf(e));
			}
		},
		[id, as],
	);

	useEffect(() => {
		if (!hydrated) return;
		void load();

		// 상대가 남긴 메모와 바뀐 단계가 저절로 보이도록
		const web = Platform.OS === 'web';
		const look = () => {
			if (!web || document.visibilityState === 'visible') void load(true);
		};
		const timer = setInterval(look, 20_000);
		if (web) document.addEventListener('visibilitychange', look);
		return () => {
			clearInterval(timer);
			if (web) document.removeEventListener('visibilitychange', look);
		};
	}, [hydrated, load]);

	const home = as === 'teacher' ? '/teacher' : '/student';

	/** 성공하면 true */
	const send = async (path: string, body: object = {}, method: 'POST' | 'PUT' = 'POST') => {
		if (busy) return false;
		setBusy(true);
		let done = false;
		try {
			await api(path, { method, body });
			done = true;
		} catch (e) {
			Alert.alert('처리 실패', messageOf(e));
		}
		await load(true);
		setBusy(false);
		return done;
	};

	const ask = (title: string, text: string, yes: string, run: () => void, danger = false) =>
		Alert.alert(title, text || undefined, [
			{ text: '아니요', style: 'cancel' },
			{ text: yes, style: danger ? 'destructive' : 'default', onPress: run },
		]);

	if (!request) {
		return (
			<View style={styles.center}>
				{error ? (
					<>
						<Text style={styles.text}>{error}</Text>
						<Pressable role="button" onPress={() => router.replace(home)}>
							<Text style={styles.link}>홈으로</Text>
						</Pressable>
					</>
				) : (
					<ActivityIndicator color={P.teal} />
				)}
			</View>
		);
	}

	const teacher = request.role === 'teacher';
	const base = `/schedule-requests/${request.id}`;
	const manage = `/teacher${base}`;
	const late = overdue(request);
	const { status, stage } = request;
	const step = STAGES.findIndex((s) => s.stage === (status === 'pending' ? 'answer' : stage));
	const next =
		status === 'approved' && stage !== 'answer' && stage !== 'confirmed'
			? NEXT[stage]
			: null;
	const cancellable =
		status === 'approved' &&
		(stage !== 'confirmed' || request.requested_date >= request.today);

	/** 고른 날짜의 기본 입장료 */
	const weekend = !!date && [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());
	const proposalFee =
		fee !== undefined
			? fee
			: weekend
				? (request.weekend_fee ?? request.entry_fee)
				: request.entry_fee;
	const approvalFee = fee !== undefined ? fee : (request.default_fee ?? null);

	/** 이미 안내한 금액 */
	const paidFee = fee !== undefined ? fee : request.fee;
	const changeFee = async () => {
		if (await send(`${manage}/fee`, { fee: paidFee }, 'PUT')) setFee(undefined);
	};

	const feeField = (value: number | null) => (
		<View style={styles.field}>
			<Text style={styles.label}>풀장 입장료 (이 학생만 고칠 수 있어요)</Text>
			<MoneyInput
				label="풀장 입장료"
				placeholder="금액 없음"
				value={value}
				onChange={setFee}
			/>
		</View>
	);

	const propose = async () => {
		let at: string;
		try {
			at = timeToSave(time);
		} catch (e) {
			Alert.alert('시각 확인', messageOf(e));
			return;
		}
		if (!date) {
			Alert.alert('날짜 확인', '제안할 날짜를 골라 주세요.');
			return;
		}
		if (await send(`${manage}/proposal`, { date, time: at, fee: proposalFee })) setProposing(false);
	};

	const sendMemo = async () => {
		const text = memo.trim();
		if (text && (await send(`${base}/memos`, { text, as: request.role }))) setMemo('');
	};

	const button = (text: string, onPress: () => void, look: 'strong' | 'soft' | 'danger') => (
		<Pressable
			role="button"
			style={[
				styles.button,
				look === 'strong' && styles.strong,
				look === 'danger' && styles.danger,
				busy && styles.busy,
			]}
			disabled={busy}
			onPress={onPress}>
			<Text
				style={[
					styles.buttonText,
					look === 'strong' && styles.strongText,
					look === 'danger' && styles.dangerText,
				]}>
				{text}
			</Text>
		</Pressable>
	);

	return (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			keyboardShouldPersistTaps="handled">
			<Pressable role="button" style={styles.back} onPress={() => goBack(home)}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text role="heading" style={styles.heading}>
				일정 신청
			</Text>

			<View style={styles.card}>
				{status === 'rejected' ? (
					<Text style={styles.closed}>{stageLabel(request)}</Text>
				) : (
					<View style={styles.steps}>
						{STAGES.map(({ stage: key, label }, index) => (
							<View key={key} style={styles.step}>
								<View style={[styles.bar, index <= step && styles.barOn]} />
								<Text
									style={[styles.stepText, index === step && styles.stepNow]}
									aria-current={index === step ? 'step' : undefined}>
									{label}
								</Text>
							</View>
						))}
					</View>
				)}

				<Text style={styles.title}>{requestWhen(request)}</Text>
				<Text style={styles.text}>
					{[request.event_title, request.pool_name, lessonType(request.lesson_type)]
						.filter(Boolean)
						.join(' · ')}
				</Text>
				{request.capacity ? (
					<Text style={styles.text}>
						지금 {request.taken}/{request.capacity}명
					</Text>
				) : null}
				{request.memo ? <Text style={styles.text}>“{request.memo}”</Text> : null}
				<Text style={styles.person}>
					{request.other_name ?? '이름 없음'}
					{teacher ? '' : ' 선생님'}
				</Text>
				<PhoneLink phone={request.other_phone} name={request.other_name} />
				{teacher ? null : <ChatLink url={request.chat_url} />}
				{expired(request) ? (
					<Text style={styles.text}>
						{teacher
							? '입금 기한이 지나 자동으로 취소되고 자리가 비었어요.'
							: '입금 기한이 지나 자동으로 취소됐어요. 이미 입금했다면 선생님께 알려 주세요.'}
					</Text>
				) : status === 'rejected' && request.cancelled_at ? (
					<Text style={styles.text}>환불은 선생님과 상의해 주세요.</Text>
				) : null}
				{!teacher && status === 'rejected' ? (
					<Pressable
						role="link"
						onPress={() => router.push('/student/schedule-request')}>
						<Text style={styles.link}>다시 신청하기</Text>
					</Pressable>
				) : null}
			</View>

			{status === 'pending' && request.proposed_date ? (
				<View style={styles.card}>
					<Text style={styles.cardTitle}>📅 선생님이 제안한 날짜</Text>
					<Text style={styles.title}>{proposalText(request)}</Text>
					{teacher ? (
						<Text style={styles.text}>학생의 답을 기다리고 있어요.</Text>
					) : (
						<>
							<Text style={styles.text}>
								좋다고 하면 이 날짜로 바뀌어요.
								{request.accept_due_at
									? ` 지금 받아들이면 ${dateTime(request.accept_due_at)}까지 입금해야 해요.`
									: ''}
							</Text>
							<View style={styles.buttons}>
								{button(
									'어려워요',
									() => void send(`${base}/proposal`, { approve: false }),
									'soft',
								)}
								{button(
									'이 날짜 좋아요',
									() => void send(`${base}/proposal`, { approve: true }),
									'strong',
								)}
							</View>
						</>
					)}
				</View>
			) : null}

			{teacher && status === 'pending' ? (
				<View style={styles.card}>
					<Text style={styles.cardTitle}>답변하기</Text>
					{proposing ? (
						<>
							{Platform.OS === 'web' ? (
								<View style={styles.field}>
									<WebDateInput
										label="제안할 날짜"
										value={date}
										min={request.today}
										onChange={setDate}
									/>
								</View>
							) : (
								<TextInput
									aria-label="제안할 날짜"
									style={[styles.input, styles.field]}
									placeholder="2027-01-09"
									placeholderTextColor={P.placeholder}
									maxLength={10}
									value={date}
									onChangeText={setDate}
								/>
							)}
							<TimeField label="시각 (선택)" value={time} onChange={setTime} />
							{feeField(proposalFee)}
							<View style={styles.buttons}>
								{button('닫기', () => setProposing(false), 'soft')}
								{button('제안 보내기', () => void propose(), 'strong')}
							</View>
						</>
					) : (
						<>
							{request.proposed_date ? null : feeField(approvalFee)}
							<View style={styles.buttons}>
								{button(
									'거절',
									() =>
										ask('이 신청을 거절할까요?', '', '거절', () =>
											void send(manage, { approve: false }), true),
									'danger',
								)}
								{request.proposed_date
									? null
									: button(
											'승인',
											() => void send(manage, { approve: true, fee: approvalFee }).then(
														(done) => done && setFee(undefined),
													),
											'strong',
										)}
							</View>
							<Pressable
								role="button"
								style={styles.minor}
								onPress={() => setProposing(true)}>
								<Text style={styles.minorText}>
									이 날짜가 어렵다면 다른 날짜 제안하기
								</Text>
							</Pressable>
						</>
					)}
				</View>
			) : null}

			{!teacher && status === 'approved' && stage === 'payment' ? (
				<View style={styles.card}>
					<Text style={styles.cardTitle}>💳 입금 안내</Text>
					<PayBox
						label="풀장 입장료"
						fee={request.fee}
						payUrl={request.pay_url}
						due={
							late
								? '입금 기한이 지났어요. 곧 자동으로 취소돼요.'
								: request.due_at && !request.sent_at
									? `${dateTime(request.due_at)}까지 입금하고 아래 ‘입금했어요’를 눌러 주세요. 지나면 자동으로 취소돼요.`
									: null
						}
						sent={!!request.sent_at}
						busy={busy}
						onSent={() => void send(`${base}/sent`)}
					/>
				</View>
			) : null}

			{teacher && status === 'approved' ? (
				<View style={styles.card}>
					<Text style={styles.cardTitle}>지금: {teacherStep(request)}</Text>
					{stage === 'payment' ? (
						<>
							{request.sent_at ? (
								<Text style={styles.text}>
									풀장 입장료{' '}
									{request.fee === null ? '금액을 정하지 않았어요' : won(request.fee)}
								</Text>
							) : (
								<>
									{feeField(paidFee)}
									{paidFee !== request.fee
										? button('이 금액으로 바꾸기', () => void changeFee(), 'soft')
										: null}
								</>
							)}
							{request.sent_at ? (
								<Text style={styles.good}>
									학생이 입금했다고 알렸어요. 자동으로 취소되지 않으니 확인해 주세요.
								</Text>
							) : null}
							{request.due_at && !request.sent_at ? (
								<Text style={[styles.text, late && styles.dangerText]}>
									{late
										? `입금 기한이 지났어요 (${dateTime(request.due_at)}). 곧 자동으로 취소돼요.`
										: `입금 기한: ${dateTime(request.due_at)} (지나면 자동 취소)`}
								</Text>
							) : null}
							{!request.pay_url || request.fee === null ? (
								<Pressable role="link" onPress={() => router.push('/teacher/payment')}>
									<Text style={styles.link}>송금 링크와 입장료 설정하기</Text>
								</Pressable>
							) : null}
						</>
					) : stage === 'paid' ? (
						<Text style={styles.text}>
							입금을 확인했어요. {request.pool_name}을(를) 예약한 뒤 아래 버튼을
							눌러 주세요.
						</Text>
					) : (
						<Text style={styles.good}>풀장 예약까지 마친 수업이에요.</Text>
					)}

					{next
						? button(
								next.text,
								() =>
									ask(next.ask, '학생에게 알림이 가요.', next.text, () =>
										void send(`${manage}/stage`, { to: next.to }),
									),
								'strong',
							)
						: null}
					<View style={styles.buttons}>
						{cancellable
							? button(
									'수업 취소',
									() =>
										ask(
											'이 수업을 취소할까요?',
											'잡아 둔 자리가 비고 학생에게 알림이 가요. 받은 돈이 있으면 환불은 학생과 직접 상의해 주세요.',
											'수업 취소',
											() => void send(`${manage}/cancel`),
											true,
										),
									'danger',
								)
							: null}
					</View>
				</View>
			) : null}

			{request.tasks ? (
				<View style={styles.card}>
					<LeftTasks tasks={request.tasks} />
				</View>
			) : null}

			<View style={styles.card}>
				<Text style={styles.cardTitle}>💬 메모</Text>
				{request.memo_list.length ? (
					request.memo_list.map((item) => (
						<View
							key={item.id}
							style={[styles.memo, item.from_role === request.role && styles.mine]}>
							<Text style={styles.memoText}>{item.text}</Text>
							<Text style={styles.memoInfo}>
								{item.from_role === 'teacher' ? '선생님' : '학생'} ·{' '}
								{dateTime(item.created_at)}
							</Text>
						</View>
					))
				) : (
					<Text style={styles.text}>
						아직 메모가 없어요. 준비물이나 시간처럼 짧은 말을 남겨 보세요.
					</Text>
				)}
				<TextInput
					aria-label="메모"
					style={[styles.input, styles.memoInput]}
					placeholder="메모 남기기 (200자까지)"
					placeholderTextColor={P.placeholder}
					multiline
					maxLength={200}
					value={memo}
					onChangeText={setMemo}
				/>
				{button('메모 보내기', () => void sendMemo(), 'soft')}
			</View>
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	center: {
		flex: 1,
		padding: 24,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.mist,
	},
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
	cardTitle: { fontSize: 16, fontWeight: '700', color: P.ink },
	steps: { flexDirection: 'row', gap: 4, marginBottom: 14 },
	step: { flex: 1 },
	bar: { height: 6, borderRadius: 3, backgroundColor: P.line },
	barOn: { backgroundColor: P.teal },
	stepText: { marginTop: 6, fontSize: 11, textAlign: 'center', color: P.muted },
	stepNow: { fontWeight: '700', color: P.teal },
	closed: { marginBottom: 8, fontSize: 15, fontWeight: '700', color: '#D94343' },
	title: { marginTop: 4, fontSize: 17, fontWeight: '700', color: P.ink },
	text: { marginTop: 6, fontSize: 14, lineHeight: 20, color: P.muted },
	good: { marginTop: 6, fontSize: 14, fontWeight: '700', color: P.teal },
	person: { marginTop: 12, fontSize: 15, fontWeight: '700', color: P.ink },
	link: {
		marginTop: 10,
		paddingVertical: 8,
		fontSize: 14,
		fontWeight: '700',
		color: P.teal,
	},
	field: { marginTop: 12 },
	label: { marginBottom: 6, fontSize: 13, fontWeight: '600', color: P.muted },
	minor: { minHeight: 44, marginTop: 6, alignItems: 'center', justifyContent: 'center' },
	minorText: {
		fontSize: 13,
		fontWeight: '600',
		textDecorationLine: 'underline',
		color: P.muted,
	},
	buttons: { flexDirection: 'row', gap: 8 },
	button: {
		flexGrow: 1,
		flexBasis: 0,
		minHeight: 48,
		marginTop: 12,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	strong: { backgroundColor: P.teal },
	danger: { backgroundColor: '#FFE7E7' },
	busy: { opacity: 0.6 },
	buttonText: { fontSize: 15, fontWeight: '700', color: P.ink },
	strongText: { color: '#FFFFFF' },
	dangerText: { color: '#D94343' },
	memo: {
		alignSelf: 'flex-start',
		maxWidth: '88%',
		padding: 12,
		marginTop: 10,
		borderRadius: 12,
		backgroundColor: P.mist,
	},
	mine: { alignSelf: 'flex-end', backgroundColor: P.tint },
	memoText: { fontSize: 15, lineHeight: 21, color: P.ink },
	memoInfo: { marginTop: 4, fontSize: 12, color: P.muted },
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
	memoInput: { height: 76, marginTop: 14, paddingVertical: 12 },
});
