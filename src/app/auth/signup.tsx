import { supabase } from '@/lib/supabase';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
	ActivityIndicator,
	Alert,
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

type Role = 'teacher' | 'student';

const agencies = ['AIDA', 'PSA', 'SSI', '기타'];

export default function SignupScreen() {
	const { role } = useLocalSearchParams<{ role?: Role }>();
	const validRole: Role = role === 'teacher' ? 'teacher' : 'student';
	const isTeacher = validRole === 'teacher';

	const [name, setName] = useState('');
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [passwordConfirm, setPasswordConfirm] = useState('');

	const [instructorAgency, setInstructorAgency] = useState('AIDA');
	const [instructorNo, setInstructorNo] = useState('');
	const [certificateImage, setCertificateImage] =
		useState<ImagePicker.ImagePickerAsset | null>(null);

	const [isLoading, setIsLoading] = useState(false);

	const pickCertificateImage = async () => {
		const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

		if (!permission.granted) {
			Alert.alert(
				'권한 필요',
				'자격증 이미지를 선택하려면 사진 권한이 필요해요.',
			);
			return;
		}

		const result = await ImagePicker.launchImageLibraryAsync({
			mediaTypes: ImagePicker.MediaTypeOptions.Images,
			allowsEditing: true,
			quality: 0.8,
		});

		if (!result.canceled) {
			setCertificateImage(result.assets[0]);
		}
	};

	const handleSignup = async () => {
		if (!name || !email || !password || !passwordConfirm) {
			Alert.alert('입력 확인', '모든 기본 항목을 입력해주세요.');
			return;
		}

		if (password !== passwordConfirm) {
			Alert.alert('비밀번호 확인', '비밀번호가 서로 달라요.');
			return;
		}

		if (
			isTeacher &&
			(!instructorAgency || !instructorNo || !certificateImage)
		) {
			Alert.alert(
				'강사 인증 정보 필요',
				'협회, 강사번호, 자격증 이미지를 입력해 주세요.',
			);
			return;
		}

		setIsLoading(true);

		const { data, error } = await supabase.auth.signUp({
			email: email.trim(),
			password,
			options: {
				data: {
					name: name.trim(),
					role: validRole,
				},
			},
		});

		if (error) {
			setIsLoading(false);
			Alert.alert('회원가입 실패', error.message);
			return;
		}

		const userId = data.user?.id;

		if (userId) {
			const { error: profileError } = await supabase.from('profiles').upsert({
				id: userId,
				name: name.trim(),
				email: email.trim(),
				role: validRole,

				instructor_agency: isTeacher ? instructorAgency : null,
				instructor_no: isTeacher ? instructorNo.trim() : null,
				instructor_certificate_url: null,
				instructor_verified: false,
				instructor_verification_status: isTeacher ? 'pending' : null,
			});

			if (profileError) {
				setIsLoading(false);
				Alert.alert('프로필 저장 실패', profileError.message);
				return;
			}
		}

		setIsLoading(false);

		router.replace({
			pathname: '/auth/check-email',
			params: {
				role: validRole,
				email: email.trim(),
			},
		});
	};

	return (
		<ScrollView style={styles.container} contentContainerStyle={styles.content}>
			<View style={styles.bgCircleOne} />
			<View style={styles.bgCircleTwo} />

			<Text style={styles.emoji}>{isTeacher ? '🧑‍🏫' : '🤿'}</Text>

			<Text style={styles.title}>
				{isTeacher ? '선생님 회원가입' : '학생 회원가입'}
			</Text>

			<Text style={styles.subtitle}>
				{isTeacher
					? '강사 인증 정보를 함께 등록해 주세요'
					: '이메일 인증 후 시작할 수 있어요'}
			</Text>

			<View style={styles.formCard}>
				<Text style={styles.sectionTitle}>기본 정보</Text>

				<Text style={styles.label}>이름</Text>
				<TextInput
					style={styles.input}
					placeholder="이름을 입력해주세요"
					placeholderTextColor="#9AB0BA"
					value={name}
					onChangeText={setName}
				/>

				<Text style={styles.label}>이메일</Text>
				<TextInput
					style={styles.input}
					placeholder="email@example.com"
					placeholderTextColor="#9AB0BA"
					keyboardType="email-address"
					autoCapitalize="none"
					autoCorrect={false}
					value={email}
					onChangeText={setEmail}
				/>

				<Text style={styles.label}>비밀번호</Text>
				<TextInput
					style={styles.input}
					placeholder="비밀번호 입력"
					placeholderTextColor="#9AB0BA"
					secureTextEntry
					value={password}
					onChangeText={setPassword}
				/>

				<Text style={styles.label}>비밀번호 확인</Text>
				<TextInput
					style={styles.input}
					placeholder="비밀번호 다시 입력"
					placeholderTextColor="#9AB0BA"
					secureTextEntry
					value={passwordConfirm}
					onChangeText={setPasswordConfirm}
				/>
			</View>

			{isTeacher ? (
				<View style={styles.formCard}>
					<Text style={styles.sectionTitle}>강사 인증 신청</Text>

					<View style={styles.noticeBox}>
						<Text style={styles.noticeTitle}>AI가 1차로 자격증을 확인해요</Text>
						<Text style={styles.noticeText}>
							협회명, 강사번호, Instructor 여부를 이미지에서 판독하고, 애매하면
							관리자 확인으로 넘어가요.
						</Text>
					</View>

					<Text style={styles.label}>협회</Text>
					<View style={styles.agencyRow}>
						{agencies.map((agency) => {
							const isSelected = instructorAgency === agency;

							return (
								<Pressable
									key={agency}
									style={[
										styles.agencyButton,
										isSelected && styles.agencyButtonActive,
									]}
									onPress={() => setInstructorAgency(agency)}>
									<Text
										style={[
											styles.agencyButtonText,
											isSelected && styles.agencyButtonTextActive,
										]}>
										{agency}
									</Text>
								</Pressable>
							);
						})}
					</View>

					<Text style={styles.label}>강사번호</Text>
					<TextInput
						style={styles.input}
						placeholder="예: AIDA Instructor No."
						placeholderTextColor="#9AB0BA"
						value={instructorNo}
						onChangeText={setInstructorNo}
						autoCapitalize="characters"
					/>

					<Text style={styles.label}>강사 자격증 이미지</Text>

					<Pressable style={styles.uploadBox} onPress={pickCertificateImage}>
						{certificateImage ? (
							<Image
								source={{ uri: certificateImage.uri }}
								style={styles.certificateImage}
							/>
						) : (
							<View style={styles.uploadInner}>
								<Text style={styles.uploadEmoji}>📷</Text>
								<Text style={styles.uploadTitle}>자격증 이미지 업로드</Text>
								<Text style={styles.uploadText}>
									강사명, 협회명, 강사번호가 보이게 올려주세요.
								</Text>
							</View>
						)}
					</Pressable>

					<View style={styles.statusBox}>
						<Text style={styles.statusTitle}>가입 후 인증 상태</Text>
						<Text style={styles.statusText}>
							승인 대기 → AI 검토 → 인증강사 배지
						</Text>
					</View>
				</View>
			) : null}

			<View style={styles.formCard}>
				<Pressable
					style={[styles.submitButton, isLoading && styles.disabledButton]}
					onPress={handleSignup}
					disabled={isLoading}>
					{isLoading ? (
						<ActivityIndicator color="#FFFFFF" />
					) : (
						<Text style={styles.submitButtonText}>
							{isTeacher ? '인증 신청하고 가입하기' : '인증 메일 받고 가입하기'}
						</Text>
					)}
				</Pressable>

				<Pressable
					onPress={() =>
						router.replace({
							pathname: '/auth/login',
							params: { role: validRole },
						})
					}>
					<Text style={styles.switchText}>이미 계정이 있어요</Text>
				</Pressable>

				<Pressable onPress={() => router.replace('/')}>
					<Text style={styles.backText}>역할 다시 선택하기</Text>
				</Pressable>
			</View>
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: '#EAF8FF',
	},
	content: {
		paddingHorizontal: 24,
		paddingTop: 64,
		paddingBottom: 40,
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
	emoji: {
		fontSize: 54,
		textAlign: 'center',
		marginBottom: 8,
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
		color: '#4F7180',
		textAlign: 'center',
		fontWeight: '600',
	},
	formCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 32,
		padding: 24,
		marginBottom: 16,
		shadowColor: '#0A3D62',
		shadowOpacity: 0.12,
		shadowRadius: 24,
		shadowOffset: { width: 0, height: 12 },
		elevation: 8,
	},
	sectionTitle: {
		fontSize: 18,
		fontWeight: '900',
		color: '#073B4C',
		marginBottom: 18,
	},
	label: {
		marginBottom: 8,
		fontSize: 13,
		color: '#376274',
		fontWeight: '800',
	},
	input: {
		height: 54,
		borderRadius: 18,
		backgroundColor: '#F3FBFF',
		paddingHorizontal: 16,
		marginBottom: 16,
		fontSize: 15,
		color: '#12384A',
		borderWidth: 1,
		borderColor: '#D7EEF7',
	},
	noticeBox: {
		backgroundColor: '#F1FBFF',
		borderRadius: 18,
		padding: 14,
		marginBottom: 18,
		borderWidth: 1,
		borderColor: '#D7EEF7',
	},
	noticeTitle: {
		fontSize: 14,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 5,
	},
	noticeText: {
		fontSize: 13,
		fontWeight: '700',
		color: '#5C7C89',
		lineHeight: 20,
	},
	agencyRow: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 8,
		marginBottom: 16,
	},
	agencyButton: {
		paddingHorizontal: 14,
		paddingVertical: 10,
		borderRadius: 16,
		backgroundColor: '#F3FBFF',
		borderWidth: 1,
		borderColor: '#D7EEF7',
	},
	agencyButtonActive: {
		backgroundColor: '#00A8E8',
		borderColor: '#00A8E8',
	},
	agencyButtonText: {
		color: '#008AC0',
		fontSize: 14,
		fontWeight: '900',
	},
	agencyButtonTextActive: {
		color: '#FFFFFF',
	},
	uploadBox: {
		minHeight: 180,
		borderRadius: 22,
		backgroundColor: '#F3FBFF',
		borderWidth: 1,
		borderColor: '#D7EEF7',
		borderStyle: 'dashed',
		overflow: 'hidden',
		marginBottom: 16,
	},
	uploadInner: {
		flex: 1,
		minHeight: 180,
		alignItems: 'center',
		justifyContent: 'center',
		padding: 18,
	},
	uploadEmoji: {
		fontSize: 36,
		marginBottom: 8,
	},
	uploadTitle: {
		fontSize: 16,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 6,
	},
	uploadText: {
		fontSize: 13,
		fontWeight: '700',
		color: '#7A96A3',
		textAlign: 'center',
		lineHeight: 20,
	},
	certificateImage: {
		width: '100%',
		height: 220,
		resizeMode: 'cover',
	},
	statusBox: {
		backgroundColor: '#FFF7D6',
		borderRadius: 18,
		padding: 14,
	},
	statusTitle: {
		fontSize: 14,
		fontWeight: '900',
		color: '#8A6A00',
		marginBottom: 5,
	},
	statusText: {
		fontSize: 13,
		fontWeight: '800',
		color: '#8A6A00',
	},
	submitButton: {
		height: 56,
		borderRadius: 20,
		backgroundColor: '#00A8E8',
		justifyContent: 'center',
		alignItems: 'center',
	},
	disabledButton: {
		opacity: 0.65,
	},
	submitButtonText: {
		color: '#FFFFFF',
		fontSize: 17,
		fontWeight: '900',
	},
	switchText: {
		marginTop: 18,
		textAlign: 'center',
		color: '#008AC0',
		fontSize: 14,
		fontWeight: '800',
	},
	backText: {
		marginTop: 12,
		textAlign: 'center',
		color: '#7A96A3',
		fontSize: 13,
		fontWeight: '700',
	},
});
