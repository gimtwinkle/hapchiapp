import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, messageOf } from '@/lib/api';
import { TimeField } from '@/components/time-field';
import { WebDateInput } from '@/components/web-date-input';
import { dayName, lessonType, type TeacherEvent } from '@/lib/lesson';
import { timeToSave } from '@/lib/time';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

type Pool = {
	pool_id: string;
	name: string;
	is_main: boolean;
	can_freediving: boolean;
	can_mermaid: boolean;
	can_scuba: boolean;
};

const TYPES = ['freediving', 'mermaid', 'scuba'] as const;

/** 선생님이 일정을 넣거나 고친다. 최대 인원을 적으면 학생이 신청할 수 있는 수업이 된다. */
export function EventForm({
	date: firstDate,
	event,
	onSaved,
	onClose,
}: {
	/** 새 일정의 날짜 YYYY-MM-DD */
	date: string;
	/** 고칠 일정. 없으면 새로 넣는다 */
	event?: TeacherEvent;
	/** 저장한 일정의 시작 날짜를 받는다 */
	onSaved: (date: string) => Promise<void>;
	onClose: () => void;
}) {
	const [title, setTitle] = useState(event?.title ?? '');
	const [date, setDate] = useState(event?.start_date ?? firstDate);
	const [time, setTime] = useState(event?.start_time ?? '');
	const [length, setLength] = useState(
		String(
			event
				? (Date.parse(event.end_date) - Date.parse(event.start_date)) /
						86400_000 +
						1
				: 1,
		),
	);
	const [memo, setMemo] = useState(event?.memo ?? '');
	const [off, setOff] = useState(event?.is_off ?? false);
	const [capacity, setCapacity] = useState(String(event?.capacity ?? ''));
	const [pools, setPools] = useState<Pool[] | null>(null);
	const [chosenPool, setChosenPool] = useState(event?.pool_id ?? null);
	const [chosenType, setChosenType] = useState(event?.lesson_type ?? null);
	const [busy, setBusy] = useState(false);

	const open = !off && !!capacity.trim();
	useEffect(() => {
		if (!open) return;
		api<{ mine: Pool[] }>('/teacher/pools')
			.then(({ mine }) => setPools(mine))
			.catch((error) => Alert.alert('풀장을 불러오지 못했어요', messageOf(error)));
	}, [open]);

	const pool =
		pools?.find(({ pool_id }) => pool_id === chosenPool) ??
		pools?.find(({ is_main }) => is_main) ??
		pools?.[0];
	const types = pool ? TYPES.filter((name) => pool[`can_${name}`]) : [];
	const type = types.find((name) => name === chosenType) ?? types[0];

	const save = async () => {
		setBusy(true);
		try {
			await api(event ? `/teacher/events/${event.id}` : '/teacher/events', {
				method: event ? 'PUT' : 'POST',
				body: {
					title: title.trim() || (off ? '휴무' : ''),
					isOff: off,
					date,
					days: Number(length),
					time: off ? '' : timeToSave(time),
					memo,
					capacity: open ? Number(capacity) : null,
					...(open ? { poolId: pool?.pool_id, lessonType: type } : null),
				},
			});
			await onSaved(date);
			onClose();
		} catch (error) {
			Alert.alert('저장 실패', messageOf(error));
			setBusy(false);
		}
	};

	const field = (
		label: string,
		value: string,
		onChange: (value: string) => void,
		placeholder: string,
		maxLength: number,
	) => (
		<View style={styles.field}>
			<Text style={styles.label}>{label}</Text>
			<TextInput
				aria-label={label}
				style={styles.input}
				value={value}
				onChangeText={onChange}
				placeholder={placeholder}
				placeholderTextColor={P.placeholder}
				maxLength={maxLength}
			/>
		</View>
	);

	const choices = (
		label: string,
		options: [string, string][],
		selected: string | undefined,
		onSelect: (value: string) => void,
	) => (
		<View style={styles.choiceField}>
			<Text style={styles.label}>{label}</Text>
			<View style={styles.chips}>
				{options.map(([value, text]) => (
					<Pressable
						key={value}
						role="radio"
						aria-checked={value === selected}
						style={[styles.chip, value === selected && styles.chipSelected]}
						onPress={() => onSelect(value)}>
						<Text
							style={[
								styles.chipText,
								value === selected && styles.chipTextSelected,
							]}>
							{text}
						</Text>
					</Pressable>
				))}
			</View>
		</View>
	);

	return (
		<View style={styles.card}>
			<Text style={styles.title}>
				{event ? '일정 수정' : `${dayName(firstDate)}에 추가`}
			</Text>
			{field('일정 이름', title, setTitle, '예: 딥스', 60)}
			{event ? (
				Platform.OS === 'web' ? (
					<View style={styles.field}>
						<Text style={styles.label}>시작 날짜</Text>
						<WebDateInput label="시작 날짜" value={date} onChange={setDate} />
					</View>
				) : (
					field('시작 날짜', date, setDate, '2027-01-09', 10)
				)
			) : null}
			<Pressable
				role="checkbox"
				aria-checked={off}
				aria-label="휴무일"
				style={styles.off}
				onPress={() => setOff(!off)}>
				<Text style={styles.offText}>
					{off ? '☑' : '☐'} 휴무일 (학생이 이 날짜를 고를 수 없어요)
				</Text>
			</Pressable>
			{off ? null : (
				<TimeField label="시작 시각 (선택)" value={time} onChange={setTime} />
			)}
			<View style={styles.row}>
				{field('며칠 동안', length, setLength, '1', 2)}
				{off
					? null
					: field('최대 인원 (선택)', capacity, setCapacity, '예: 4', 3)}
			</View>
			{off ? null : (
				<Text style={styles.helper}>
					최대 인원을 적으면 학생이 승인 없이 바로 신청할 수 있어요. 비우면
					신청을 받지 않아요.
				</Text>
			)}
			{open && pools && !pools.length ? (
				<Text style={styles.helper}>
					먼저 선생님 홈의 활동 풀장에서 풀장을 등록해 주세요.
				</Text>
			) : null}
			{open && pools?.length ? (
				<>
					{choices(
						'수업 풀장',
						pools.map(({ pool_id, name }) => [pool_id, name]),
						pool?.pool_id,
						setChosenPool,
					)}
					{choices(
						'수업 종류',
						types.map((name) => [name, lessonType(name)]),
						type,
						setChosenType,
					)}
				</>
			) : null}
			{field('메모 (선택)', memo, setMemo, '학생에게도 보여요', 300)}
			<View style={styles.row}>
				<Pressable
					role="button"
					style={[styles.button, styles.quiet]}
					disabled={busy}
					onPress={onClose}>
					<Text style={[styles.buttonText, styles.quietText]}>취소</Text>
				</Pressable>
				<Pressable
					role="button"
					style={[styles.button, busy && styles.busy]}
					disabled={busy}
					onPress={() => void save()}>
					<Text style={styles.buttonText}>일정 저장</Text>
				</Pressable>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		padding: 16,
		marginBottom: 10,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	title: { fontSize: 16, fontWeight: '700', color: P.ink },
	row: { flexDirection: 'row', gap: 10 },
	field: { flex: 1, minWidth: 0, marginTop: 12 },
	label: { marginBottom: 6, fontSize: 13, fontWeight: '600', color: P.muted },
	input: {
		width: '100%',
		height: 48,
		paddingHorizontal: 12,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		fontSize: 16,
		color: P.ink,
	},
	off: { minHeight: 44, marginTop: 8, justifyContent: 'center' },
	offText: { fontSize: 14, fontWeight: '600', color: P.ink },
	helper: { marginTop: 8, fontSize: 13, lineHeight: 19, color: P.muted },
	choiceField: { marginTop: 12 },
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
	chipSelected: { borderColor: P.teal, backgroundColor: P.teal },
	chipText: { fontSize: 14, fontWeight: '700', color: P.teal },
	chipTextSelected: { color: '#FFFFFF' },
	button: {
		flex: 1,
		height: 48,
		marginTop: 14,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	quiet: { backgroundColor: P.tint },
	busy: { opacity: 0.5 },
	buttonText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
	quietText: { color: P.ink },
});
