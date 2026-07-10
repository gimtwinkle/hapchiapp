import { supabase } from '@/lib/supabase';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
	Alert,
	KeyboardAvoidingView,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

type Course = {
	id: string;
	code: string;
	name: string;
	organization: string | null;
	course_type: string;
	required_sta: string | null;
	required_dyn: string | null;
	required_cwt: string | null;
	required_rescue: string | null;
	required_tow: string | null;
	prerequisite: string | null;
};

export default function StudentProfilePage() {
	const { teacherId, teacherName } = useLocalSearchParams<{
		teacherId?: string;
		teacherName?: string;
	}>();

	const [name, setName] = useState('');
	const [phone, setPhone] = useState('');
	const [email, setEmail] = useState('');
	const [footSize, setFootSize] = useState('');
	const [level, setLevel] = useState('');
	const [memo, setMemo] = useState('');

	const [courses, setCourses] = useState<Course[]>([]);
	const [selectedCourseId, setSelectedCourseId] = useState('');
	const [loading, setLoading] = useState(false);

	useEffect(() => {
		loadUser();
		loadCourses();
	}, []);

	const loadUser = async () => {
		const {
			data: { user },
		} = await supabase.auth.getUser();

		if (!user) {
			router.replace('/auth/login');
			return;
		}

		setEmail(user.email ?? '');

		const { data: profile, error } = await supabase
			.from('profiles')
			.select('name, phone, foot_size, level, memo')
			.eq('id', user.id)
			.single();

		console.log('PROFILE LOAD ERROR:', JSON.stringify(error));

		if (profile) {
			setName(profile.name ?? '');
			setPhone(profile.phone ?? '');
			setFootSize(profile.foot_size ?? '');
			setLevel(profile.level ?? '');
			setMemo(profile.memo ?? '');
		}
	};

	const loadCourses = async () => {
		const { data, error } = await supabase
			.from('courses')
			.select(
				'id, code, name, organization, course_type, required_sta, required_dyn, required_cwt, required_rescue, required_tow, prerequisite',
			)
			.eq('is_active', true)
			.order('sort_order', { ascending: true });

		console.log('COURSES ERROR:', JSON.stringify(error));

		if (error) return;

		setCourses(data ?? []);

		if (data && data.length > 0) {
			setSelectedCourseId(data[0].id);
		}
	};

	const selectedCourse = courses.find(
		(course) => course.id === selectedCourseId,
	);

	const submitProfile = async () => {
		console.log('선생님께 전송하기 클릭');

		if (loading) return;

		if (!name || !phone || !email || !footSize || !selectedCourseId) {
			Alert.alert(
				'필수 정보를 입력해 주세요',
				'이름, 전화번호, 이메일, 발 사이즈, 신청 과정을 입력해 주세요.',
			);
			return;
		}

		const safeTeacherId = Array.isArray(teacherId) ? teacherId[0] : teacherId;
		const safeTeacherName = Array.isArray(teacherName)
			? teacherName[0]
			: (teacherName ?? '선생님');

		if (!safeTeacherId) {
			Alert.alert('선생님 정보가 없어요', '먼저 선생님을 선택해 주세요.');
			router.push('/student/find-teacher');
			return;
		}

		setLoading(true);

		const {
			data: { user },
			error: userError,
		} = await supabase.auth.getUser();

		console.log('USER:', user);
		console.log('USER ERROR:', JSON.stringify(userError));

		if (!user) {
			setLoading(false);
			router.replace('/auth/login');
			return;
		}

		const { error: profileError } = await supabase
			.from('profiles')
			.update({
				name,
				phone,
				foot_size: footSize,
				level,
				memo,
			})
			.eq('id', user.id);

		console.log('PROFILE ERROR:', JSON.stringify(profileError));

		if (profileError) {
			setLoading(false);
			Alert.alert('저장 실패', profileError.message);
			return;
		}

		const { error: requestError } = await supabase
			.from('teacher_requests')
			.upsert(
				{
					student_id: user.id,
					teacher_id: safeTeacherId,
					status: 'pending',
					course_id: selectedCourseId,
					course_type: selectedCourse?.course_type ?? null,
					course_code: selectedCourse?.code ?? null,
				},
				{
					onConflict: 'student_id,teacher_id',
				},
			);

		console.log('REQUEST ERROR:', JSON.stringify(requestError));

		setLoading(false);

		if (requestError) {
			Alert.alert('전송 실패', requestError.message);
			return;
		}

		router.replace(
			`/student/request-complete?teacherName=${encodeURIComponent(
				safeTeacherName,
			)}`,
		);
	};

	return (
		<KeyboardAvoidingView
			style={styles.container}
			behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
			<ScrollView contentContainerStyle={styles.content}>
				<Text style={styles.emoji}>🧜‍♀️</Text>
				<Text style={styles.title}>내 정보 등록</Text>

				<Text style={styles.desc}>
					{teacherName
						? `${teacherName} 선생님께 전달할 정보를 입력해 주세요.`
						: '자격증 발급과 수업에 필요한 정보를 입력해 주세요.'}
				</Text>

				<View style={styles.card}>
					<Text style={styles.sectionTitle}>🙋 기본정보</Text>

					<Field
						label="이름 *"
						value={name}
						onChangeText={setName}
						placeholder="예: 김반짝"
					/>

					<Field
						label="전화번호 *"
						value={phone}
						onChangeText={setPhone}
						placeholder="010-0000-0000"
						keyboardType="phone-pad"
					/>

					<View style={styles.field}>
						<Text style={styles.label}>이메일</Text>
						<TextInput
							style={[styles.input, styles.disabledInput]}
							value={email}
							editable={false}
						/>
						<Text style={styles.helper}>회원가입한 이메일입니다.</Text>
					</View>
				</View>

				<View style={styles.card}>
					<Text style={styles.sectionTitle}>🤿 프리다이빙 정보</Text>

					<Field
						label="발 사이즈 *"
						value={footSize}
						onChangeText={setFootSize}
						placeholder="예: 240"
						keyboardType="number-pad"
					/>

					<Field
						label="현재 레벨 / 경험"
						value={level}
						onChangeText={setLevel}
						placeholder="예: 체험, AIDA1, AIDA2"
					/>

					<Text style={styles.label}>신청 과정 *</Text>

					<View style={styles.courseList}>
						{courses.map((course) => {
							const isSelected = selectedCourseId === course.id;

							return (
								<Pressable
									key={course.id}
									style={[
										styles.courseButton,
										isSelected && styles.courseButtonActive,
									]}
									onPress={() => setSelectedCourseId(course.id)}>
									<Text
										style={[
											styles.courseButtonText,
											isSelected && styles.courseButtonTextActive,
										]}>
										{course.name}
									</Text>
								</Pressable>
							);
						})}
					</View>

					{selectedCourse ? (
						<View style={styles.courseInfoBox}>
							<Text style={styles.courseInfoTitle}>
								🤿 {selectedCourse.name}
							</Text>

							<Text style={styles.courseSection}>자격 기준</Text>

							<InfoRow
								label="🏢 단체"
								value={selectedCourse.organization ?? '체험'}
							/>
							<InfoRow
								label="🫁 STA"
								value={selectedCourse.required_sta ?? '-'}
							/>
							<InfoRow
								label="🏊 DYN"
								value={selectedCourse.required_dyn ?? '-'}
							/>
							<InfoRow
								label="🌊 CWT"
								value={selectedCourse.required_cwt ?? '-'}
							/>
							<InfoRow
								label="🛟 Rescue"
								value={selectedCourse.required_rescue ?? '-'}
							/>
							<InfoRow
								label="🚑 Tow"
								value={selectedCourse.required_tow ?? '-'}
							/>

							<View style={styles.prerequisiteBox}>
								<Text style={styles.prerequisiteTitle}>📋 자격 조건</Text>
								<Text style={styles.prerequisiteText}>
									{selectedCourse.prerequisite ?? '없음'}
								</Text>
							</View>
						</View>
					) : null}

					<Text style={styles.label}>특이사항 / 메모</Text>
					<TextInput
						style={[styles.input, styles.textarea]}
						value={memo}
						onChangeText={setMemo}
						placeholder="예: 추위를 많이 타요, 귀압이 어려워요"
						placeholderTextColor="#aaa"
						multiline
					/>
				</View>

				<Pressable
					style={[styles.button, loading && styles.disabledButton]}
					onPress={submitProfile}
					disabled={loading}>
					<Text style={styles.buttonText}>
						{loading ? '전송 중...' : '선생님께 전송하기'}
					</Text>
				</Pressable>

				<Pressable style={styles.subButton} onPress={() => router.back()}>
					<Text style={styles.subButtonText}>이전으로</Text>
				</Pressable>
			</ScrollView>
		</KeyboardAvoidingView>
	);
}

function Field({
	label,
	value,
	onChangeText,
	placeholder,
	keyboardType = 'default',
}: {
	label: string;
	value: string;
	onChangeText: (text: string) => void;
	placeholder: string;
	keyboardType?: 'default' | 'phone-pad' | 'number-pad';
}) {
	return (
		<View style={styles.field}>
			<Text style={styles.label}>{label}</Text>
			<TextInput
				style={styles.input}
				value={value}
				onChangeText={onChangeText}
				placeholder={placeholder}
				placeholderTextColor="#aaa"
				keyboardType={keyboardType}
			/>
		</View>
	);
}

function InfoRow({ label, value }: { label: string; value: string }) {
	return (
		<View style={styles.courseRow}>
			<Text style={styles.courseLabel}>{label}</Text>
			<Text style={styles.courseValue}>{value}</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: '#EAF9FF',
	},
	content: {
		padding: 24,
		paddingTop: 64,
		paddingBottom: 40,
	},
	emoji: {
		fontSize: 44,
		textAlign: 'center',
		marginBottom: 10,
	},
	title: {
		fontSize: 28,
		fontWeight: '800',
		textAlign: 'center',
		color: '#1F4E5F',
	},
	desc: {
		fontSize: 15,
		textAlign: 'center',
		color: '#5C7C89',
		marginTop: 8,
		marginBottom: 24,
		lineHeight: 22,
	},
	card: {
		backgroundColor: '#fff',
		borderRadius: 24,
		padding: 20,
		gap: 14,
		marginBottom: 16,
	},
	sectionTitle: {
		fontSize: 17,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 4,
	},
	field: {
		gap: 7,
	},
	label: {
		fontSize: 14,
		fontWeight: '700',
		color: '#31515C',
	},
	input: {
		height: 50,
		borderRadius: 16,
		backgroundColor: '#F5FCFF',
		borderWidth: 1,
		borderColor: '#CDEFF8',
		paddingHorizontal: 16,
		fontSize: 15,
		color: '#173B46',
	},
	disabledInput: {
		backgroundColor: '#EEF6F8',
		color: '#7A8E98',
	},
	helper: {
		marginTop: 2,
		fontSize: 12,
		color: '#7A8E98',
	},
	courseList: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 8,
	},
	courseButton: {
		paddingVertical: 10,
		paddingHorizontal: 14,
		borderRadius: 16,
		backgroundColor: '#F1FBFF',
		borderWidth: 1,
		borderColor: '#CDEFF8',
	},
	courseButtonActive: {
		backgroundColor: '#34B6D8',
		borderColor: '#34B6D8',
	},
	courseButtonText: {
		color: '#1F8FB0',
		fontSize: 14,
		fontWeight: '900',
	},
	courseButtonTextActive: {
		color: '#FFFFFF',
	},
	courseInfoBox: {
		backgroundColor: '#F8FDFF',
		borderRadius: 18,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		padding: 14,
	},
	courseInfoTitle: {
		fontSize: 16,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 10,
	},
	courseSection: {
		fontSize: 15,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 10,
	},
	courseRow: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'flex-start',
		paddingVertical: 7,
		borderBottomWidth: 1,
		borderBottomColor: '#EAF6FA',
	},
	courseLabel: {
		width: 92,
		fontSize: 14,
		fontWeight: '700',
		color: '#4D6873',
	},
	courseValue: {
		flex: 1,
		fontSize: 14,
		fontWeight: '800',
		color: '#173B46',
		lineHeight: 20,
	},
	prerequisiteBox: {
		marginTop: 14,
		padding: 12,
		borderRadius: 14,
		backgroundColor: '#F3FBFF',
	},
	prerequisiteTitle: {
		fontSize: 14,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 4,
	},
	prerequisiteText: {
		fontSize: 13,
		color: '#526F7A',
		lineHeight: 20,
	},
	textarea: {
		height: 96,
		paddingTop: 14,
		textAlignVertical: 'top',
	},
	button: {
		marginTop: 8,
		height: 56,
		borderRadius: 18,
		backgroundColor: '#34B6D8',
		alignItems: 'center',
		justifyContent: 'center',
	},
	disabledButton: {
		opacity: 0.6,
	},
	buttonText: {
		color: '#fff',
		fontSize: 17,
		fontWeight: '800',
	},
	subButton: {
		marginTop: 14,
		alignItems: 'center',
	},
	subButtonText: {
		color: '#5C7C89',
		fontSize: 14,
		fontWeight: '600',
	},
});
