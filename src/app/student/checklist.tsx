import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { useMemo, useState } from 'react';
import {
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';

import { getTasksByLevel, Level } from '@/data/tasks';

export default function ChecklistScreen() {
	const level: Level = 'AIDA2';

	const taskList = useMemo(() => getTasksByLevel(level), []);

	const [checked, setChecked] = useState<Record<string, boolean>>({});

	const completed = Object.values(checked).filter(Boolean).length;
	const percent = Math.round((completed / taskList.length) * 100);

	const toggle = (id: string) => {
		setChecked((prev) => ({
			...prev,
			[id]: !prev[id],
		}));
	};

	const save = () => {
		Alert.alert('저장', '체크리스트가 저장되었습니다.');
	};

	const requestApprove = () => {
		Alert.alert('승인 요청', '선생님에게 승인 요청을 보냈습니다.');
	};

	return (
		<ScrollView style={styles.container}>
			<Text style={styles.level}>{level}</Text>

			<Text style={styles.progressText}>
				진행률 {completed} / {taskList.length}
			</Text>

			<View style={styles.progressBackground}>
				<View
					style={[
						styles.progressFill,
						{
							width: `${percent}%`,
						},
					]}
				/>
			</View>

			{taskList.map((task) => (
				<Pressable
					key={task.id}
					style={styles.card}
					onPress={() => toggle(task.id)}>
					<View
						style={[
							styles.checkbox,
							checked[task.id] && styles.checkboxChecked,
						]}
					/>

					<View style={{ flex: 1 }}>
						<Text style={styles.category}>{task.category}</Text>

						<Text style={styles.title}>{task.title}</Text>

						{task.description && (
							<Text style={styles.description}>{task.description}</Text>
						)}
					</View>
				</Pressable>
			))}

			<Pressable style={styles.saveButton} onPress={save}>
				<Text style={styles.buttonText}>저장</Text>
			</Pressable>

			<Pressable style={styles.requestButton} onPress={requestApprove}>
				<Text style={styles.buttonText}>선생님에게 승인 요청</Text>
			</Pressable>

			<View style={{ height: 40 }} />
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: P.mist,
		padding: 20,
	},

	level: {
		fontSize: 30,
		fontWeight: '500',
		marginTop: 20,
	},

	progressText: {
		marginTop: 20,
		marginBottom: 8,
		fontSize: 16,
		color: P.muted,
	},

	progressBackground: {
		height: 12,
		backgroundColor: P.line,
		borderRadius: 999,
		overflow: 'hidden',
		marginBottom: 24,
	},

	progressFill: {
		height: 12,
		backgroundColor: P.teal,
	},

	card: {
		backgroundColor: 'white',
		borderRadius: 14,
		padding: 18,
		marginBottom: 14,
		flexDirection: 'row',
		alignItems: 'center',
		elevation: 2,
		borderWidth: 1,
		borderColor: P.line,
	},

	checkbox: {
		width: 26,
		height: 26,
		borderRadius: 8,
		borderWidth: 2,
		borderColor: P.teal,
		marginRight: 16,
	},

	checkboxChecked: {
		backgroundColor: P.teal,
	},

	category: {
		color: P.teal,
		fontWeight: '400',
		marginBottom: 4,
	},

	title: {
		fontSize: 16,
		fontWeight: '400',
	},

	description: {
		marginTop: 6,
		color: P.muted,
	},

	saveButton: {
		marginTop: 24,
		backgroundColor: P.ink,
		padding: 16,
		borderRadius: 12,
		alignItems: 'center',
	},

	requestButton: {
		marginTop: 14,
		backgroundColor: P.teal,
		padding: 16,
		borderRadius: 12,
		alignItems: 'center',
	},

	buttonText: {
		color: 'white',
		fontWeight: '500',
		fontSize: 16,
	},
});
