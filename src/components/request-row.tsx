import { P } from '@/constants/palette';
import {
	dateTime,
	expired,
	overdue,
	proposalText,
	requestWhen,
	stageLabel,
	teacherStep,
	type RequestRow as Row,
} from '@/lib/request';
import type { Role } from '@/lib/api';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** 일정 신청 한 줄. 누르면 그 신청의 화면으로 간다. */
export function RequestRow({ request, as }: { request: Row; as: Role }) {
	const late = overdue(request);
	const closed = request.status === 'rejected';
	const teacher = as === 'teacher';

	/** 선생님이 지금 해야 할 일이 있다 */
	const todo =
		teacher &&
		request.status === 'approved' &&
		(request.stage === 'paid' || (request.stage === 'payment' && !!request.sent_at));

	const note =
		request.status === 'pending' && request.proposed_date
			? `제안한 날짜: ${proposalText(request)}`
			: expired(request)
				? '입금 기한이 지나 자동으로 취소됐어요.'
			: request.status !== 'approved' || request.stage !== 'payment'
				? null
				: request.sent_at
					? teacher
						? '학생이 입금했대요. 확인해 주세요.'
						: '선생님이 입금을 확인하고 있어요.'
					: late
						? '입금 기한이 지났어요. 곧 자동으로 취소돼요.'
						: request.due_at
							? `입금 기한: ${dateTime(request.due_at)}`
							: null;

	return (
		<Pressable
			role="link"
			style={styles.row}
			onPress={() => router.push(`/request?id=${request.id}&as=${as}`)}>
			<View style={styles.grow}>
				<View style={styles.line}>
					<Text
						style={[
							styles.badge,
							todo && styles.todo,
							late && styles.late,
							closed && styles.closed,
						]}>
						{teacher && request.status === 'approved'
							? teacherStep(request)
							: stageLabel(request)}
					</Text>
					{request.memos ? (
						<Text style={styles.text}>💬 {request.memos}</Text>
					) : null}
				</View>
				<Text style={styles.title}>
					{teacher ? `${request.other_name ?? '이름 없음'} · ` : ''}
					{requestWhen(request)}
				</Text>
				<Text style={styles.text}>
					{[request.event_title, request.pool_name].filter(Boolean).join(' · ')}
				</Text>
				{request.left_tasks ? (
					<Text style={styles.text}>남은 수행과제 {request.left_tasks}개</Text>
				) : null}
				{note ? (
					<Text style={[styles.text, late && styles.lateText]}>
						{note}
					</Text>
				) : null}
			</View>
			<Text style={styles.arrow}>›</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		paddingVertical: 12,
		borderTopWidth: 1,
		borderTopColor: P.line,
	},
	grow: { flex: 1 },
	line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	badge: {
		paddingHorizontal: 10,
		paddingVertical: 4,
		borderRadius: 999,
		overflow: 'hidden',
		backgroundColor: P.tint,
		fontSize: 12,
		fontWeight: '700',
		color: P.teal,
	},
	todo: { backgroundColor: P.teal, color: '#FFFFFF' },
	late: { backgroundColor: '#FFE7E7', color: '#D94343' },
	lateText: { color: '#D94343' },
	closed: { backgroundColor: P.mist, color: P.muted },
	title: { marginTop: 6, fontSize: 15, fontWeight: '700', color: P.ink },
	text: { marginTop: 2, fontSize: 13, lineHeight: 19, color: P.muted },
	arrow: { fontSize: 24, color: P.muted },
});
