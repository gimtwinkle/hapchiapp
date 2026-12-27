import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, messageOf } from '@/lib/api';
import { WebDateInput } from '@/components/web-date-input';
import { dayName, type TeacherEvent } from '@/lib/lesson';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

/** 선생님이 일정을 넣거나 고친다. */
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
	const [busy, setBusy] = useState(false);

	const save = async () => {
		setBusy(true);
		try {
			await api(event ? `/teacher/events/${event.id}` : '/teacher/events', {
				method: event ? 'PUT' : 'POST',
				body: { title, date, days: Number(length), time, memo },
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
			<View style={styles.row}>
				{field('시작 시각 (선택)', time, setTime, '19:30', 5)}
				{field('며칠 동안', length, setLength, '1', 2)}
			</View>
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
