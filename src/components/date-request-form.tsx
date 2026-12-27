import { LessonCalendar } from '@/components/lesson-calendar';
import { TimeField } from '@/components/time-field';
import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, messageOf } from '@/lib/api';
import { dayName, lessonType } from '@/lib/lesson';
import { timeToSave } from '@/lib/time';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export type TeacherPool = {
	pool_id: string;
	name: string;
	is_main: boolean;
	can_freediving: boolean;
	can_mermaid: boolean;
	can_scuba: boolean;
};

/** 선생님 일정이 있어서 따로 요청할 수 없는 기간 */
export type Blocked = { start_date: string; end_date: string; is_off: 0 | 1 };

const TYPES = ['freediving', 'mermaid', 'scuba'] as const;

/** 선생님 일정이 없는 날을 골라 요청한다. 이때만 선생님이 승인한다. */
export function DateRequestForm({
	pools,
	blocked,
	today,
	prepare,
	onSent,
}: {
	pools: TeacherPool[];
	blocked: Blocked[];
	today: string;
	/** 부족한 학생 정보를 저장한다. 아직 비어 있으면 false */
	prepare: () => Promise<boolean>;
	onSent: () => void;
}) {
	const [month, setMonth] = useState(today.slice(0, 7));
	const [date, setDate] = useState('');
	const [poolId, setPoolId] = useState(
		(pools.find(({ is_main }) => is_main) ?? pools[0]).pool_id,
	);
	const [chosenType, setChosenType] = useState<string | null>(null);
	const [time, setTime] = useState('');
	const [memo, setMemo] = useState('');
	const [busy, setBusy] = useState(false);

	const pool = pools.find(({ pool_id }) => pool_id === poolId) ?? pools[0];
	const types = TYPES.filter((name) => pool[`can_${name}`]);
	const type = types.find((name) => name === chosenType) ?? types[0];

	const send = async () => {
		if (busy) return;
		if (!date) {
			Alert.alert('날짜 확인', '원하는 날짜를 골라 주세요.');
			return;
		}

		setBusy(true);
		try {
			const at = timeToSave(time);
			if (await prepare()) {
				await api('/schedule-requests', {
					body: { poolId: pool.pool_id, lessonType: type, date, time: at, memo },
				});
				Alert.alert(
					'요청을 보냈어요 📅',
					'선생님이 승인하면 입금 안내가 나와요. 학생 홈에서 확인할 수 있어요.',
					[{ text: '확인', onPress: onSent }],
				);
			}
		} catch (error) {
			Alert.alert('요청하지 못했어요', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	const choices = (
		label: string,
		options: [string, string][],
		selected: string | undefined,
		onSelect: (value: string) => void,
	) => (
		<View style={styles.field}>
			<Text style={styles.label}>{label}</Text>
			<View style={styles.chips}>
				{options.map(([value, text]) => (
					<Pressable
						key={value}
						role="radio"
						aria-checked={value === selected}
						style={[styles.chip, value === selected && styles.chipOn]}
						onPress={() => onSelect(value)}>
						<Text style={[styles.chipText, value === selected && styles.chipTextOn]}>
							{text}
						</Text>
					</Pressable>
				))}
			</View>
		</View>
	);

	return (
		<View style={styles.card}>
			<Text style={styles.title}>원하는 날짜 요청하기</Text>
			<Text style={styles.text}>
				선생님이 승인하면 그때부터 24시간(오늘이나 내일 수업은 3시간) 안에
				입금해야 하고, 수업 시작 전에 마감돼요. 흐린 날은 휴무이거나 선생님 일정이 있어서 고를 수
				없어요.
			</Text>
			<View style={styles.field}>
				<LessonCalendar
					month={month}
					onMonth={setMonth}
					selected={date}
					onSelect={setDate}
					today={today}
					days={new Map()}
					disabled={(day) =>
						day < today ||
						blocked.some((b) => b.start_date <= day && day <= b.end_date)
					}
				/>
			</View>
			{date ? <Text style={styles.picked}>{dayName(date)}</Text> : null}
			<TimeField label="희망 시각 (선택)" value={time} onChange={setTime} />
			{choices(
				'풀장',
				pools.map(({ pool_id, name }) => [pool_id, name]),
				pool.pool_id,
				setPoolId,
			)}
			{choices(
				'수업 종류',
				types.map((name) => [name, lessonType(name)]),
				type,
				setChosenType,
			)}
			<View style={styles.field}>
				<Text style={styles.label}>전달할 내용 (선택)</Text>
				<TextInput
					aria-label="전달할 내용"
					style={styles.memo}
					multiline
					maxLength={500}
					value={memo}
					onChangeText={setMemo}
				/>
			</View>
			<Pressable
				role="button"
				style={[styles.button, busy && styles.busy]}
				disabled={busy || !type}
				onPress={() => void send()}>
				<Text style={styles.buttonText}>
					{busy ? '보내는 중...' : '선생님께 요청하기'}
				</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		padding: 16,
		marginTop: 8,
		borderRadius: 16,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	title: { fontSize: 16, fontWeight: '700', color: P.ink },
	text: { marginTop: 6, fontSize: 13, lineHeight: 19, color: P.muted },
	picked: { marginTop: 10, fontSize: 15, fontWeight: '700', color: P.teal },
	field: { marginTop: 12 },
	label: { marginBottom: 6, fontSize: 13, fontWeight: '600', color: P.muted },
	chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
	chip: {
		minHeight: 44,
		paddingHorizontal: 14,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.mist,
	},
	chipOn: { borderColor: P.teal, backgroundColor: P.teal },
	chipText: { fontSize: 14, fontWeight: '700', color: P.teal },
	chipTextOn: { color: '#FFFFFF' },
	memo: {
		height: 76,
		padding: 12,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		fontSize: 16,
		color: P.ink,
	},
	button: {
		minHeight: 50,
		marginTop: 14,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	busy: { opacity: 0.6 },
	buttonText: { fontSize: 15, fontWeight: '700', color: P.ink },
});
