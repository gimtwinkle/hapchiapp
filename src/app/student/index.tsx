import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function StudentHomeScreen() {
	const studentName = '홍길동';
	const currentLevel = 'AIDA2';
	const completed = 2;
	const total = 4;
	const percent = Math.round((completed / total) * 100);

	return (
		<ScrollView style={styles.container}>
			<Text style={styles.hello}>👋 안녕하세요, {studentName}님</Text>
			<Text style={styles.subText}>오늘도 안전하게 프리다이빙 해요!</Text>

			<View style={styles.mainCard}>
				<Text style={styles.cardLabel}>현재 과정</Text>
				<Text style={styles.level}>{currentLevel}</Text>

				<Text style={styles.progressText}>
					진행률 {completed} / {total} · {percent}%
				</Text>

				<View style={styles.progressBar}>
					<View style={[styles.progressFill, { width: `${percent}%` }]} />
				</View>
			</View>

			<Pressable
				style={styles.menuCard}
				onPress={() => router.push('/student/checklist')}>
				<Text style={styles.menuIcon}>✅</Text>
				<View>
					<Text style={styles.menuTitle}>체크리스트</Text>
					<Text style={styles.menuDesc}>과정별 미션을 체크해요</Text>
				</View>
			</Pressable>

			<Pressable style={styles.menuCard}>
				<Text style={styles.menuIcon}>📊</Text>
				<View>
					<Text style={styles.menuTitle}>기록 보기</Text>
					<Text style={styles.menuDesc}>나의 연습 기록을 확인해요</Text>
				</View>
			</Pressable>

			<Pressable style={styles.menuCard}>
				<Text style={styles.menuIcon}>⏳</Text>
				<View>
					<Text style={styles.menuTitle}>승인 대기</Text>
					<Text style={styles.menuDesc}>선생님 승인 상태를 확인해요</Text>
				</View>
			</Pressable>

			<Pressable style={styles.menuCard}>
				<Text style={styles.menuIcon}>📢</Text>
				<View>
					<Text style={styles.menuTitle}>공지사항</Text>
					<Text style={styles.menuDesc}>수업 안내를 확인해요</Text>
				</View>
			</Pressable>

			<View style={{ height: 40 }} />
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: '#F6FAFF',
		padding: 20,
	},

	hello: {
		marginTop: 28,
		fontSize: 26,
		fontWeight: '800',
		color: '#102A43',
	},

	subText: {
		marginTop: 8,
		fontSize: 15,
		color: '#6B7C93',
	},

	mainCard: {
		marginTop: 26,
		backgroundColor: '#FFFFFF',
		borderRadius: 24,
		padding: 22,
		shadowColor: '#000',
		shadowOpacity: 0.08,
		shadowRadius: 12,
		shadowOffset: { width: 0, height: 6 },
		elevation: 3,
	},

	cardLabel: {
		fontSize: 14,
		color: '#6B7C93',
		fontWeight: '600',
	},

	level: {
		marginTop: 8,
		fontSize: 34,
		fontWeight: '900',
		color: '#0077B6',
	},

	progressText: {
		marginTop: 18,
		fontSize: 15,
		color: '#334E68',
		fontWeight: '600',
	},

	progressBar: {
		marginTop: 10,
		height: 12,
		backgroundColor: '#DDEAF6',
		borderRadius: 999,
		overflow: 'hidden',
	},

	progressFill: {
		height: 12,
		backgroundColor: '#00B4D8',
		borderRadius: 999,
	},

	menuCard: {
		marginTop: 14,
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 18,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 14,
		shadowColor: '#000',
		shadowOpacity: 0.05,
		shadowRadius: 8,
		shadowOffset: { width: 0, height: 4 },
		elevation: 2,
	},

	menuIcon: {
		fontSize: 28,
	},

	menuTitle: {
		fontSize: 17,
		fontWeight: '800',
		color: '#102A43',
	},

	menuDesc: {
		marginTop: 4,
		fontSize: 14,
		color: '#6B7C93',
	},
});
