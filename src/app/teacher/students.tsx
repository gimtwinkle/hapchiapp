import { supabase } from '@/lib/supabase';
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
	student_id: string;
	created_at: string;
	profiles: {
		name: string | null;
		phone: string | null;
		email: string | null;
		foot_size: string | null;
		level: string | null;
		memo: string | null;
	} | null;
};

export default function TeacherStudentsPage() {
	const [loading, setLoading] = useState(true);
	const [students, setStudents] = useState<StudentItem[]>([]);

	useEffect(() => {
		loadStudents();
	}, []);

	const loadStudents = async () => {
		const {
			data: { user },
		} = await supabase.auth.getUser();

		if (!user) {
			router.replace('/auth/login');
			return;
		}

		const { data, error } = await supabase
			.from('teacher_students')
			.select(
				`
				id,
				student_id,
				created_at,
				profiles:student_id (
					name,
					phone,
					email,
					foot_size,
					level,
					memo
				)
			`,
			)
			.eq('teacher_id', user.id)
			.order('created_at', { ascending: false });

		console.log('STUDENTS:', data);
		console.log('STUDENTS ERROR:', JSON.stringify(error));

		if (error) {
			setLoading(false);
			return;
		}

		setStudents((data ?? []) as unknown as StudentItem[]);
		setLoading(false);
	};

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator color="#34B6D8" />
				<Text style={styles.loadingText}>내 학생 목록을 불러오는 중...</Text>
			</View>
		);
	}

	return (
		<View style={styles.container}>
			<Pressable style={styles.backButton} onPress={() => router.back()}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text style={styles.emoji}>👥</Text>
			<Text style={styles.title}>내 학생</Text>
			<Text style={styles.desc}>승인한 학생들이 여기에 모여요.</Text>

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
					const student = item.profiles;

					return (
						<View style={styles.studentCard}>
							<Text style={styles.studentName}>
								{student?.name ?? '이름 없는 학생'}
							</Text>

							<Text style={styles.info}>📞 {student?.phone ?? '-'}</Text>
							<Text style={styles.info}>📧 {student?.email ?? '-'}</Text>
							<Text style={styles.info}>
								🦶 발 사이즈 {student?.foot_size ?? '-'}
							</Text>
							<Text style={styles.info}>🤿 레벨 {student?.level ?? '-'}</Text>

							{student?.memo ? (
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
		backgroundColor: '#EAF9FF',
		alignItems: 'center',
		justifyContent: 'center',
	},
	container: {
		flex: 1,
		backgroundColor: '#EAF9FF',
		padding: 24,
		paddingTop: 64,
	},
	loadingText: {
		marginTop: 12,
		color: '#5C7C89',
		fontWeight: '700',
	},
	backButton: {
		alignSelf: 'flex-start',
		backgroundColor: '#FFFFFF',
		paddingHorizontal: 14,
		paddingVertical: 9,
		borderRadius: 14,
		marginBottom: 16,
	},
	backText: {
		color: '#31515C',
		fontWeight: '800',
	},
	emoji: {
		fontSize: 50,
		textAlign: 'center',
		marginBottom: 8,
	},
	title: {
		fontSize: 30,
		fontWeight: '900',
		color: '#1F4E5F',
		textAlign: 'center',
	},
	desc: {
		marginTop: 8,
		marginBottom: 24,
		fontSize: 15,
		color: '#5C7C89',
		textAlign: 'center',
	},
	list: {
		paddingBottom: 40,
	},
	emptyBox: {
		backgroundColor: '#FFFFFF',
		borderRadius: 24,
		padding: 28,
		alignItems: 'center',
	},
	emptyEmoji: {
		fontSize: 42,
		marginBottom: 8,
	},
	emptyText: {
		color: '#7A9AA7',
		fontWeight: '800',
	},
	studentCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 24,
		padding: 18,
		marginBottom: 14,
		borderWidth: 1,
		borderColor: '#D8F1F8',
	},
	studentName: {
		fontSize: 19,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 10,
	},
	info: {
		fontSize: 14,
		color: '#526F7A',
		fontWeight: '700',
		marginBottom: 5,
	},
	memo: {
		marginTop: 8,
		backgroundColor: '#F1FBFF',
		borderRadius: 14,
		padding: 12,
		fontSize: 13,
		color: '#526F7A',
		lineHeight: 19,
	},
});
