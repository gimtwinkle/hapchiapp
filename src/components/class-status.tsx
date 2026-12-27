import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, messageOf } from '@/lib/api';
import { lessonType, type TeacherEvent } from '@/lib/lesson';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** 신청을 받는 수업의 인원과 마감. 선생님은 마감하고, 학생은 신청한다. */
export function ClassStatus({
	event,
	editable,
	past,
	students,
	onChanged,
}: {
	event: TeacherEvent;
	editable: boolean;
	/** 이미 시작한 날짜 */
	past: boolean;
	/** 자리를 잡은 학생 이름. 선생님에게만 있다 */
	students: string[];
	onChanged: () => Promise<unknown>;
}) {
	const [busy, setBusy] = useState(false);
	if (!event.capacity) return null;

	const full = event.taken >= event.capacity;
	const run = async (job: () => Promise<unknown>) => {
		if (busy) return;
		setBusy(true);
		try {
			await job();
		} catch (error) {
			Alert.alert('처리 실패', messageOf(error));
		}
		await onChanged();
		setBusy(false);
	};

	const toggle = () =>
		void run(() =>
			api(`/teacher/events/${event.id}/closed`, {
				method: 'PUT',
				body: { closed: !event.closed },
			}),
		);

	const apply = () => router.push(`/student/schedule-request?event=${event.id}`);

	const button = editable
		? past
			? null
			: event.closed
				? { text: '마감 풀기', onPress: toggle, strong: false }
				: full
					? null
					: { text: '마감하기', onPress: toggle, strong: false }
		: event.open && !event.my_request
			? { text: '신청하기', onPress: apply, strong: true }
			: null;

	return (
		<View>
			<Text style={styles.info}>
				{event.pool_name} · {lessonType(event.lesson_type ?? '')}
			</Text>
			<View style={styles.row}>
				<Text style={styles.count}>
					{event.taken}/{event.capacity}명
				</Text>
				{full || event.closed ? (
					<Text style={[styles.badge, styles.closed]}>
						{full ? '정원 마감' : '마감'}
					</Text>
				) : null}
				{event.my_request ? <Text style={styles.badge}>내 수업</Text> : null}
			</View>
			{students.length ? (
				<Text style={styles.info}>{students.join(', ')}</Text>
			) : null}
			{event.my_request ? (
				<Pressable
					role="link"
					style={styles.link}
					onPress={() =>
						router.push(`/request?id=${event.my_request}&as=student`)
					}>
					<Text style={styles.linkText}>신청 내용과 메모 ›</Text>
				</Pressable>
			) : null}
			{button ? (
				<Pressable
					role="button"
					aria-label={`${event.title} ${button.text}`}
					style={[styles.button, button.strong && styles.strong]}
					disabled={busy}
					onPress={button.onPress}>
					<Text style={[styles.buttonText, button.strong && styles.strongText]}>
						{busy ? '처리 중...' : button.text}
					</Text>
				</Pressable>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	info: { marginTop: 4, fontSize: 14, lineHeight: 20, color: P.muted },
	row: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		alignItems: 'center',
		gap: 6,
		marginTop: 8,
	},
	count: { fontSize: 15, fontWeight: '700', color: P.ink },
	badge: {
		paddingHorizontal: 10,
		paddingVertical: 4,
		borderRadius: 999,
		overflow: 'hidden',
		backgroundColor: P.tint,
		fontSize: 12,
		fontWeight: '600',
		color: P.teal,
	},
	link: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
	linkText: { fontSize: 14, fontWeight: '700', color: P.teal },
	closed: { backgroundColor: '#FFE7E7', color: '#D94343' },
	button: {
		minHeight: 44,
		marginTop: 12,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	strong: { backgroundColor: P.teal },
	buttonText: { fontSize: 14, fontWeight: '700', color: P.ink },
	strongText: { color: '#FFFFFF' },
});
