import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, messageOf } from '@/lib/api';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

/** 시간표 위의 안내글. 선생님은 고칠 수 있다. */
export function TimetableNote({
	note,
	editable,
	onSaved,
}: {
	note: string | null;
	editable: boolean;
	onSaved: () => Promise<void>;
}) {
	const [draft, setDraft] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	if (!note && !editable) return null;

	const save = async () => {
		setBusy(true);
		try {
			await api('/teacher/timetable-note', {
				method: 'PUT',
				body: { note: draft ?? '' },
			});
			await onSaved();
			setDraft(null);
		} catch (error) {
			Alert.alert('저장 실패', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	return (
		<View style={styles.card}>
			<View style={styles.row}>
				<Text style={styles.title}>📌 안내</Text>
				{editable ? (
					<Pressable
						role="button"
						style={styles.link}
						disabled={busy}
						onPress={() =>
							draft === null ? setDraft(note ?? '') : setDraft(null)
						}>
						<Text style={styles.linkText}>
							{draft !== null ? '취소' : note ? '안내 고치기' : '안내 쓰기'}
						</Text>
					</Pressable>
				) : null}
			</View>

			{draft !== null ? (
				<>
					<TextInput
						aria-label="안내글"
						style={styles.input}
						multiline
						maxLength={1000}
						placeholder="예: 매달 둘째 일요일은 쉬어요."
						placeholderTextColor={P.placeholder}
						value={draft}
						onChangeText={setDraft}
					/>
					<Pressable
						role="button"
						style={[styles.button, busy && styles.busy]}
						disabled={busy}
						onPress={() => void save()}>
						<Text style={styles.buttonText}>안내 저장</Text>
					</Pressable>
				</>
			) : (
				<Text style={styles.text}>{note ?? '학생들에게 알릴 내용을 적어 주세요.'}</Text>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		paddingHorizontal: 16,
		paddingTop: 4,
		paddingBottom: 16,
		marginBottom: 12,
		borderRadius: 14,
		backgroundColor: P.tint,
	},
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		minHeight: 44,
	},
	title: { fontSize: 15, fontWeight: '700', color: P.ink },
	link: { minHeight: 44, justifyContent: 'center' },
	linkText: { fontSize: 14, fontWeight: '700', color: P.teal },
	text: { fontSize: 14, lineHeight: 22, color: P.ink },
	input: {
		minHeight: 110,
		padding: 12,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
		fontSize: 16,
		lineHeight: 22,
		color: P.ink,
		textAlignVertical: 'top',
	},
	button: {
		height: 48,
		marginTop: 10,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	busy: { opacity: 0.5 },
	buttonText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
});
