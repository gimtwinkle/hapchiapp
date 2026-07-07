import { StyleSheet, Text, View } from 'react-native';

export default function TeacherScreen() {
	return (
		<View style={styles.container}>
			<Text style={styles.emoji}>🧑‍🏫</Text>
			<Text style={styles.title}>선생님 화면</Text>
			<Text style={styles.subtitle}>학생별 과제와 승인 요청을 관리해요.</Text>

			<View style={styles.card}>
				<Text style={styles.cardTitle}>승인 대기</Text>
				<Text style={styles.cardText}>김학생 · 숨참기 2:00 요청</Text>
				<Text style={styles.badge}>확인 필요</Text>
			</View>

			<View style={styles.card}>
				<Text style={styles.cardTitle}>오늘 수업</Text>
				<Text style={styles.cardText}>19:00 · AIDA Level 2 · 3명</Text>
				<Text style={styles.badgeBlue}>진행 예정</Text>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		padding: 24,
		backgroundColor: '#F0FBFF',
		justifyContent: 'center',
	},
	emoji: {
		fontSize: 48,
		textAlign: 'center',
		marginBottom: 12,
	},
	title: {
		fontSize: 32,
		fontWeight: '900',
		color: '#073B4C',
		textAlign: 'center',
	},
	subtitle: {
		marginTop: 8,
		marginBottom: 28,
		fontSize: 15,
		color: '#5F7D8A',
		textAlign: 'center',
		fontWeight: '600',
	},
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 24,
		padding: 20,
		marginBottom: 14,
	},
	cardTitle: {
		fontSize: 20,
		fontWeight: '900',
		color: '#12384A',
	},
	cardText: {
		marginTop: 8,
		fontSize: 14,
		color: '#637D89',
	},
	badge: {
		marginTop: 14,
		color: '#FF6B6B',
		fontWeight: '900',
	},
	badgeBlue: {
		marginTop: 14,
		color: '#0096C7',
		fontWeight: '900',
	},
});
