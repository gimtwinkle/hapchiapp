import { P } from '@/constants/palette';
import { CertificateField } from '@/components/certificate-field';
import { useHydrated } from '@/hooks/use-hydrated';
import { Alert } from '@/lib/alert';
import { goBack } from '@/lib/navigation';
import { api, getMe, isSignedOut, messageOf } from '@/lib/api';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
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

	const hydrated = useHydrated();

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
		try {
			const me = await getMe();

			setEmail(me.email ?? '');
			setName(me.name ?? '');
			setPhone(me.phone ?? '');
			setFootSize(me.foot_size ?? '');
			setLevel(me.level ?? '');
			setMemo(me.memo ?? '');
		} catch (error) {
			if (isSignedOut(error)) {
				router.replace('/auth/login');
				return;
			}

			Alert.alert('정보를 불러오지 못했어요', messageOf(error));
		}
	};

	const loadCourses = async () => {
		try {
			const data = await api<Course[]>('/courses');

			setCourses(data);

			if (data.length > 0) {
				setSelectedCourseId(data[0].id);
			}
		} catch (error) {
			console.log('COURSES ERROR:', error);
		}
	};

	const selectedCourse = courses.find(
		(course) => course.id === selectedCourseId,
	);

	const submitProfile = async () => {
		if (loading) return;

		if (!name || !phone || !footSize || !selectedCourseId) {
			Alert.alert(
				'필수 정보를 입력해 주세요',
				'이름, 전화번호, 발 사이즈, 신청 과정을 입력해 주세요.',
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

		try {
			await api('/student/requests', {
				body: {
					teacherId: safeTeacherId,
					courseId: selectedCourseId,
					name,
					phone,
					footSize,
					level,
					memo,
				},
			});
		} catch (error) {
			if (isSignedOut(error)) {
				router.replace('/auth/login');
				return;
			}

			Alert.alert('전송 실패', messageOf(error));
			return;
		} finally {
			setLoading(false);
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
					{hydrated && teacherName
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

					{email ? (
						<View style={styles.field}>
							<Text style={styles.label}>이메일</Text>
							<TextInput
								style={[styles.input, styles.disabledInput]}
								value={email}
								editable={false}
							/>
							<Text style={styles.helper}>설정의 개인정보 수정에서 바꿀 수 있어요.</Text>
						</View>
					) : null}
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

					<CertificateField />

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
						placeholderTextColor={P.placeholder}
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

				<Pressable style={styles.subButton} onPress={() => goBack('/student/find-teacher')}>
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
				placeholderTextColor={P.placeholder}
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
		backgroundColor: P.mist,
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
		fontWeight: '600',
		textAlign: 'center',
		color: P.ink,
	},
	desc: {
		fontSize: 15,
		textAlign: 'center',
		color: P.muted,
		marginTop: 8,
		marginBottom: 24,
		lineHeight: 22,
	},
	card: {
		backgroundColor: '#fff',
		borderRadius: 20,
		padding: 20,
		gap: 14,
		marginBottom: 16,
		borderWidth: 1,
		borderColor: P.line,
	},
	sectionTitle: {
		fontSize: 17,
		fontWeight: '700',
		color: P.ink,
		marginBottom: 4,
	},
	field: {
		gap: 7,
	},
	label: {
		fontSize: 14,
		fontWeight: '500',
		color: P.ink,
	},
	input: {
		height: 50,
		borderRadius: 12,
		backgroundColor: P.mist,
		borderWidth: 1,
		borderColor: P.line,
		paddingHorizontal: 16,
		fontSize: 15,
		color: P.ink,
	},
	disabledInput: {
		backgroundColor: P.tint,
		color: P.muted,
	},
	helper: {
		marginTop: 2,
		fontSize: 12,
		color: P.muted,
	},
	courseList: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 8,
	},
	courseButton: {
		paddingVertical: 10,
		paddingHorizontal: 14,
		borderRadius: 12,
		backgroundColor: P.mist,
		borderWidth: 1,
		borderColor: P.line,
	},
	courseButtonActive: {
		backgroundColor: P.teal,
		borderColor: P.teal,
	},
	courseButtonText: {
		color: P.teal,
		fontSize: 14,
		fontWeight: '700',
	},
	courseButtonTextActive: {
		color: '#FFFFFF',
	},
	courseInfoBox: {
		backgroundColor: P.mist,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: P.line,
		padding: 14,
	},
	courseInfoTitle: {
		fontSize: 16,
		fontWeight: '700',
		color: P.ink,
		marginBottom: 10,
	},
	courseSection: {
		fontSize: 15,
		fontWeight: '700',
		color: P.ink,
		marginBottom: 10,
	},
	courseRow: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'flex-start',
		paddingVertical: 7,
		borderBottomWidth: 1,
		borderBottomColor: P.tint,
	},
	courseLabel: {
		width: 92,
		fontSize: 14,
		fontWeight: '500',
		color: P.muted,
	},
	courseValue: {
		flex: 1,
		fontSize: 14,
		fontWeight: '600',
		color: P.ink,
		lineHeight: 20,
	},
	prerequisiteBox: {
		marginTop: 14,
		padding: 12,
		borderRadius: 12,
		backgroundColor: P.mist,
	},
	prerequisiteTitle: {
		fontSize: 14,
		fontWeight: '700',
		color: P.ink,
		marginBottom: 4,
	},
	prerequisiteText: {
		fontSize: 13,
		color: P.muted,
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
		borderRadius: 14,
		backgroundColor: P.teal,
		alignItems: 'center',
		justifyContent: 'center',
	},
	disabledButton: {
		opacity: 0.6,
	},
	buttonText: {
		color: '#fff',
		fontSize: 17,
		fontWeight: '600',
	},
	subButton: {
		marginTop: 14,
		alignItems: 'center',
	},
	subButtonText: {
		color: P.muted,
		fontSize: 14,
		fontWeight: '400',
	},
});
