import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function HomeScreen() {
	return (
		<View style={styles.container}>
			<View style={styles.bgCircleOne} />
			<View style={styles.bgCircleTwo} />

			<View style={styles.header}>
				<Text style={styles.emoji}>🌊</Text>
				<Text style={styles.title}>DTOD Dive</Text>
				<Text style={styles.subtitle}>프리다이빙 수행과제 관리 앱</Text>
			</View>

			<View style={styles.card}>
				<Text style={styles.cardLabel}>오늘의 다이빙 관리</Text>
				<Text style={styles.cardTitle}>
					Dive Training{'\n'}Objective Dashboard
				</Text>

				<View style={styles.statsRow}>
					<View style={styles.statBox}>
						<Text style={styles.statNumber}>12</Text>
						<Text style={styles.statText}>수행과제</Text>
					</View>

					<View style={styles.statBox}>
						<Text style={styles.statNumber}>5</Text>
						<Text style={styles.statText}>승인대기</Text>
					</View>
				</View>
			</View>

			<View style={styles.buttonGroup}>
				<Link href="/student" asChild>
					<Pressable style={styles.primaryButton}>
						<Text style={styles.primaryButtonText}>학생으로 시작하기</Text>
					</Pressable>
				</Link>

				<Link href="/teacher" asChild>
					<Pressable style={styles.secondaryButton}>
						<Text style={styles.secondaryButtonText}>선생님으로 시작하기</Text>
					</Pressable>
				</Link>
			</View>

			<Text style={styles.footerText}>체크 · 승인요청 · 수업진도 관리</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		paddingHorizontal: 24,
		justifyContent: 'center',
		backgroundColor: '#EAF8FF',
		overflow: 'hidden',
	},
	bgCircleOne: {
		position: 'absolute',
		width: 260,
		height: 260,
		borderRadius: 130,
		backgroundColor: '#B7ECFF',
		top: -80,
		right: -80,
		opacity: 0.9,
	},
	bgCircleTwo: {
		position: 'absolute',
		width: 220,
		height: 220,
		borderRadius: 110,
		backgroundColor: '#BDEED8',
		bottom: -70,
		left: -80,
		opacity: 0.8,
	},
	header: {
		alignItems: 'center',
		marginBottom: 28,
	},
	emoji: {
		fontSize: 54,
		marginBottom: 8,
	},
	title: {
		fontSize: 38,
		fontWeight: '900',
		color: '#073B4C',
		letterSpacing: -1,
	},
	subtitle: {
		marginTop: 8,
		fontSize: 15,
		color: '#4F7180',
		fontWeight: '600',
	},
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 32,
		padding: 26,
		shadowColor: '#0A3D62',
		shadowOpacity: 0.12,
		shadowRadius: 24,
		shadowOffset: { width: 0, height: 12 },
		elevation: 8,
	},
	cardLabel: {
		alignSelf: 'flex-start',
		paddingHorizontal: 12,
		paddingVertical: 6,
		borderRadius: 999,
		backgroundColor: '#E0F7FA',
		color: '#007C91',
		fontSize: 12,
		fontWeight: '800',
		marginBottom: 18,
	},
	cardTitle: {
		fontSize: 28,
		lineHeight: 35,
		fontWeight: '900',
		color: '#12384A',
	},
	statsRow: {
		flexDirection: 'row',
		gap: 12,
		marginTop: 24,
	},
	statBox: {
		flex: 1,
		borderRadius: 22,
		padding: 18,
		backgroundColor: '#F3FBFF',
	},
	statNumber: {
		fontSize: 26,
		fontWeight: '900',
		color: '#0096C7',
	},
	statText: {
		marginTop: 4,
		fontSize: 13,
		color: '#5F7D8A',
		fontWeight: '700',
	},
	buttonGroup: {
		marginTop: 28,
		gap: 12,
	},
	primaryButton: {
		height: 58,
		borderRadius: 20,
		backgroundColor: '#00A8E8',
		justifyContent: 'center',
		alignItems: 'center',
	},
	primaryButtonText: {
		color: '#FFFFFF',
		fontSize: 17,
		fontWeight: '900',
	},
	secondaryButton: {
		height: 58,
		borderRadius: 20,
		backgroundColor: '#FFFFFF',
		justifyContent: 'center',
		alignItems: 'center',
		borderWidth: 1.5,
		borderColor: '#BDE7F2',
	},
	secondaryButtonText: {
		color: '#0077A3',
		fontSize: 17,
		fontWeight: '900',
	},
	footerText: {
		marginTop: 22,
		textAlign: 'center',
		color: '#6B8792',
		fontSize: 13,
		fontWeight: '600',
	},
});
