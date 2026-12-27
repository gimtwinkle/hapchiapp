import { P } from '@/constants/palette';
import { StyleSheet, Text, View } from 'react-native';

export type Task = {
	id: string;
	student_id: string;
	status: 'todo' | 'pending_approval' | 'done';
	course_name: string;
	title: string;
	target_value: string | null;
};

/** 수업을 신청한 학생이 아직 마치지 못한 수행과제. 선생님에게만 보여준다. */
export function LeftTasks({ tasks }: { tasks: Task[] }) {
	const left = tasks.filter(({ status }) => status !== 'done');

	return (
		<View style={styles.box}>
			<Text style={styles.title}>
				{left.length
					? `남은 수행과제 ${left.length}개 (전체 ${tasks.length}개)`
					: tasks.length
						? '수행과제를 모두 마쳤어요 🎉'
						: '등록된 수행과제가 없어요'}
			</Text>
			{left.map((task) => (
				<Text key={task.id} style={styles.text}>
					•{' '}
					{[
						task.title,
						task.target_value && `기준 ${task.target_value}`,
						task.status === 'pending_approval' && '승인 대기',
					]
						.filter(Boolean)
						.join(' · ')}
				</Text>
			))}
		</View>
	);
}

const styles = StyleSheet.create({
	box: { padding: 12, borderRadius: 12, backgroundColor: P.mist },
	title: { fontSize: 14, fontWeight: '700', color: P.ink },
	text: { marginTop: 2, fontSize: 13, lineHeight: 19, color: P.muted },
});
