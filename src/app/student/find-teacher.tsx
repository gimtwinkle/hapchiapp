import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { goBack } from '@/lib/navigation';
import { api, isSignedOut, messageOf } from '@/lib/api';
import { useHydrated } from '@/hooks/use-hydrated';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
	FlatList,
	Pressable,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

type Teacher = {
	id: string;
	name: string;
	email: string | null;
};

export default function FindTeacherPage() {
	const { change } = useLocalSearchParams<{ change?: string }>();
	const changing = useHydrated() && !!change;
	const [keyword, setKeyword] = useState('');
	const [teachers, setTeachers] = useState<Teacher[]>([]);
	const [loading, setLoading] = useState(false);

	const searchTeachers = async () => {
		if (!keyword.trim()) {
			Alert.alert('검색어를 입력해 주세요', '선생님 이름을 입력해 주세요.');
			return;
		}

		setLoading(true);

		try {
			setTeachers(
				await api<Teacher[]>(
					`/teachers?q=${encodeURIComponent(keyword.trim())}`,
				),
			);
		} catch (error) {
			if (isSignedOut(error)) {
				router.replace('/auth/login');
				return;
			}

			Alert.alert('검색 실패', messageOf(error));
		} finally {
			setLoading(false);
		}
	};

	const selectTeacher = (teacher: Teacher) => {
		router.push({
			pathname: '/student/profile',
			params: {
				teacherId: teacher.id,
				teacherName: teacher.name,
			},
		});
	};

	return (
		<View style={styles.container}>
			<Pressable style={styles.backButton} onPress={() => goBack('/student')}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text style={styles.emoji}>🔍</Text>
			<Text style={styles.title}>
				{changing ? '선생님 변경하기' : '선생님 찾기'}
			</Text>
			<Text style={styles.desc}>
				{changing
					? '새 선생님이 수락하면 바뀌어요. 과제는 새 선생님과 새로 시작하고, 이미 잡힌 수업은 시간표에 남아요.'
					: '등록 요청을 보낼 선생님을 검색해 주세요.'}
			</Text>

			<View style={styles.searchBox}>
				<TextInput
					style={styles.input}
					value={keyword}
					onChangeText={setKeyword}
					placeholder="선생님 이름"
					placeholderTextColor={P.placeholder}
					onSubmitEditing={searchTeachers}
				/>

				<Pressable style={styles.searchButton} onPress={searchTeachers}>
					<Text style={styles.searchButtonText}>
						{loading ? '검색 중...' : '검색'}
					</Text>
				</Pressable>
			</View>

			{changing ? null : (
				<Pressable
					role="button"
					style={styles.later}
					onPress={() => router.replace('/student')}>
					<Text style={styles.laterText}>선생님은 나중에 등록할게요</Text>
				</Pressable>
			)}

			<FlatList
				data={teachers}
				keyExtractor={(item) => item.id}
				contentContainerStyle={styles.list}
				ListEmptyComponent={
					<Text style={styles.empty}>검색한 선생님이 여기에 표시돼요.</Text>
				}
				renderItem={({ item }) => (
					<Pressable
						style={styles.teacherCard}
						onPress={() => selectTeacher(item)}>
						<Text style={styles.teacherName}>{item.name} 선생님</Text>
						{item.email ? (
							<Text style={styles.teacherEmail}>{item.email}</Text>
						) : null}
						<Text style={styles.selectText}>선택하기 →</Text>
					</Pressable>
				)}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: P.mist,
		padding: 24,
		paddingTop: 64,
	},
	backButton: {
		alignSelf: 'flex-start',
		backgroundColor: '#FFFFFF',
		paddingHorizontal: 14,
		paddingVertical: 9,
		borderRadius: 12,
		marginBottom: 18,
		borderWidth: 1,
		borderColor: P.line,
	},
	backText: {
		color: P.ink,
		fontWeight: '600',
	},
	emoji: {
		fontSize: 42,
		textAlign: 'center',
		marginBottom: 8,
	},
	title: {
		fontSize: 28,
		fontWeight: '600',
		textAlign: 'center',
		color: P.ink,
	},
	desc: {
		marginTop: 8,
		marginBottom: 24,
		textAlign: 'center',
		fontSize: 15,
		color: P.muted,
	},
	searchBox: {
		flexDirection: 'row',
		gap: 10,
	},
	input: {
		flex: 1,
		minWidth: 0, // 없으면 좁은 화면에서 검색 버튼이 밀려난다
		height: 52,
		borderRadius: 12,
		backgroundColor: '#fff',
		borderWidth: 1,
		borderColor: P.line,
		paddingHorizontal: 16,
		fontSize: 15,
	},
	searchButton: {
		width: 82,
		height: 52,
		borderRadius: 12,
		backgroundColor: P.teal,
		alignItems: 'center',
		justifyContent: 'center',
	},
	searchButtonText: {
		color: '#fff',
		fontWeight: '600',
	},
	later: {
		minHeight: 44,
		marginTop: 8,
		alignItems: 'center',
		justifyContent: 'center',
	},
	laterText: {
		fontSize: 14,
		fontWeight: '600',
		color: P.muted,
	},
	list: {
		paddingTop: 20,
		gap: 12,
	},
	empty: {
		textAlign: 'center',
		color: P.muted,
		marginTop: 40,
	},
	teacherCard: {
		backgroundColor: '#fff',
		borderRadius: 14,
		padding: 18,
		borderWidth: 1,
		borderColor: P.line,
	},
	teacherName: {
		fontSize: 18,
		fontWeight: '600',
		color: P.ink,
	},
	teacherEmail: {
		marginTop: 4,
		fontSize: 13,
		color: P.muted,
	},
	selectText: {
		marginTop: 12,
		fontSize: 14,
		fontWeight: '600',
		color: P.teal,
	},
});
