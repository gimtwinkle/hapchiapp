import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, messageOf } from '@/lib/api';
import { dayName } from '@/lib/lesson';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

/** 선생님이 달력에서 고른 날에 일정을 직접 넣는다. */
export function EventForm({
	date,
	onSaved,
}: {
	/** 시작하는 날 YYYY-MM-DD */
	date: string;
	onSaved: () => Promise<void>;
}) {
	const [writing, setWriting] = useState(false);
	const [title, setTitle] = useState('');
	const [time, setTime] = useState('');
	const [length, setLength] = useState('1');
	const [memo, setMemo] = useState('');
	const [busy, setBusy] = useState(false);

	const save = async () => {
		setBusy(true);
		try {
			await api('/teacher/events', {
				body: { title, date, days: Number(length), time, memo },
			});
			await onSaved();
			setWriting(false);
			setTitle('');
			setTime('');
			setLength('1');
			setMemo('');
		} catch (error) {
			Alert.alert('저장 실패', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	if (!writing) {
		return (
			<Pressable
				role="button"
				style={styles.add}
				onPress={() => setWriting(true)}>
				<Text style={styles.addText}>+ 이날 일정 추가</Text>
			</Pressable>
		);
	}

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
			<Text style={styles.title}>{dayName(date)}에 추가</Text>
			{field('일정 이름', title, setTitle, '예: 딥스', 60)}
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
					onPress={() => setWriting(false)}>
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
	add: {
		height: 48,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	addText: { fontSize: 15, fontWeight: '700', color: P.ink },
	card: {
		padding: 16,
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
