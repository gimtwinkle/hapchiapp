import { PhoneLink } from '@/components/phone-link';
import { P } from '@/constants/palette';
import { goBack } from '@/lib/navigation';
import { Alert } from '@/lib/alert';
import { api, isSignedOut, messageOf } from '@/lib/api';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
	ActivityIndicator,
	FlatList,
	Pressable,
	StyleSheet,
	Text,
	View,
} from 'react-native';

type StudentItem = {
	id: string;
	name: string | null;
	phone: string | null;
	email: string | null;
	foot_size: string | null;
	level: string | null;
	memo: string | null;
};

export default function TeacherStudentsPage() {
	const [loading, setLoading] = useState(true);
	const [students, setStudents] = useState<StudentItem[]>([]);

	useEffect(() => {
		loadStudents();
	}, []);

	const loadStudents = async () => {
		try {
			setStudents(await api<StudentItem[]>('/teacher/students'));
		} catch (error) {
			if (isSignedOut(error)) {
				router.replace('/auth/login');
				return;
			}

			Alert.alert('조회 실패', messageOf(error));
		}

		setLoading(false);
	};

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator color={P.teal} />
				<Text style={styles.loadingText}>내 학생 목록을 불러오는 중...</Text>
			</View>
		);
	}

	return (
		<View style={styles.container}>
			<Pressable style={styles.backButton} onPress={() => goBack('/teacher')}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text style={styles.emoji}>👥</Text>
			<Text style={styles.title}>내 학생</Text>
			<Text style={styles.desc}>등록을 수락한 학생들이 여기에 모여요.</Text>

			<FlatList
				data={students}
				keyExtractor={(item) => item.id}
				contentContainerStyle={styles.list}
				ListEmptyComponent={
					<View style={styles.emptyBox}>
						<Text style={styles.emptyEmoji}>🌊</Text>
						<Text style={styles.emptyText}>아직 등록된 학생이 없어요.</Text>
					</View>
				}
				renderItem={({ item }) => {
					const student = item;

					return (
						<View style={styles.studentCard}>
							<Text style={styles.studentName}>
								{student.name ?? '이름 없는 학생'}
							</Text>

							<PhoneLink phone={student.phone} name={student.name} />
							{student.email ? (
								<Text style={styles.info}>📧 {student.email}</Text>
							) : null}
							<Text style={styles.info}>
								🦶 발 사이즈 {student.foot_size ?? '-'}
							</Text>
							<Text style={styles.info}>🤿 레벨 {student.level ?? '-'}</Text>

							{student.memo ? (
								<Text style={styles.memo}>메모: {student.memo}</Text>
							) : null}
						</View>
					);
				}}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	center: {
		flex: 1,
		backgroundColor: P.mist,
		alignItems: 'center',
		justifyContent: 'center',
	},
	container: {
		flex: 1,
		backgroundColor: P.mist,
		padding: 24,
		paddingTop: 64,
	},
	loadingText: {
		marginTop: 12,
		color: P.muted,
		fontWeight: '500',
	},
	backButton: {
		alignSelf: 'flex-start',
		backgroundColor: '#FFFFFF',
		paddingHorizontal: 14,
		paddingVertical: 9,
		borderRadius: 12,
		marginBottom: 16,
		borderWidth: 1,
		borderColor: P.line,
	},
	backText: {
		color: P.ink,
		fontWeight: '600',
	},
	emoji: {
		fontSize: 50,
		textAlign: 'center',
		marginBottom: 8,
	},
	title: {
		fontSize: 30,
		fontWeight: '700',
		color: P.ink,
		textAlign: 'center',
	},
	desc: {
		marginTop: 8,
		marginBottom: 24,
		fontSize: 15,
		color: P.muted,
		textAlign: 'center',
	},
	list: {
		paddingBottom: 40,
	},
	emptyBox: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 28,
		alignItems: 'center',
		borderWidth: 1,
		borderColor: P.line,
	},
	emptyEmoji: {
		fontSize: 42,
		marginBottom: 8,
	},
	emptyText: {
		color: P.muted,
		fontWeight: '600',
	},
	studentCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 18,
		marginBottom: 14,
		borderWidth: 1,
		borderColor: P.line,
	},
	studentName: {
		fontSize: 19,
		fontWeight: '700',
		color: P.ink,
		marginBottom: 10,
	},
	info: {
		fontSize: 14,
		color: P.muted,
		fontWeight: '500',
		marginBottom: 5,
	},
	memo: {
		marginTop: 8,
		backgroundColor: P.mist,
		borderRadius: 12,
		padding: 12,
		fontSize: 13,
		color: P.muted,
		lineHeight: 19,
	},
});
