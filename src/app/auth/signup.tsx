import { OceanShell } from '@/components/ocean';
import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { useProviders } from '@/hooks/use-providers';
import { useRoleParam } from '@/hooks/use-role-param';
import { api, messageOf } from '@/lib/api';
import { clearTeacherInvite, savedTeacherInvite } from '@/lib/teacherInvite';
import { getTrial } from '@/lib/trial';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import {
	ActivityIndicator,
	Image,
	Pressable,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

const agencies = ['AIDA', 'PSA', 'SSI', '기타'];

export default function SignupScreen() {
	const validRole = useRoleParam();
	const providers = useProviders();
	const isTeacher = validRole === 'teacher';

	const [name, setName] = useState('');
	const [email, setEmail] = useState('');
	const [phone, setPhone] = useState('');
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

		if (password.length < 8) {
			Alert.alert('비밀번호 확인', '비밀번호는 8자 이상으로 정해 주세요.');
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

		try {
			if (!getTrial()) {
				await api('/signup', {
					body: {
						name: name.trim(),
						email: email.trim(),
						password,
						role: validRole,
						...(isTeacher
							? {
									instructorAgency,
									instructorNo: instructorNo.trim(),
									phone,
									invite: savedTeacherInvite(),
								}
							: null),
					},
				});
				clearTeacherInvite();
			}
		} catch (error) {
			setIsLoading(false);
			Alert.alert('회원가입 실패', messageOf(error));
			return;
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

	// 이메일로 가입할 수 없으면 로그인 화면의 카카오 버튼이 가입도 맡는다.
	if (providers && !providers.email) {
		return (
			<Redirect href={{ pathname: '/auth/login', params: { role: validRole } }} />
		);
	}

	return (
		<OceanShell title={isTeacher ? '선생님 회원가입' : '학생 회원가입'} subtitle={
				isTeacher
					? '강사 인증 정보를 함께 등록해 주세요'
					: '이메일 인증 후 시작할 수 있어요'
			}>
			<View style={styles.formCard}>
				<Text style={styles.sectionTitle}>기본 정보</Text>

				<Text style={styles.label}>이름</Text>
				<TextInput
					style={styles.input}
					placeholder="이름을 입력해주세요"
					placeholderTextColor={P.placeholder}
					value={name}
					onChangeText={setName}
				/>

				<Text style={styles.label}>이메일</Text>
				<TextInput
					style={styles.input}
					placeholder="email@example.com"
					placeholderTextColor={P.placeholder}
					keyboardType="email-address"
					autoCapitalize="none"
					autoCorrect={false}
					value={email}
					onChangeText={setEmail}
				/>

				{isTeacher ? (
					<>
						<Text style={styles.label}>전화번호 (나중에 등록해도 돼요)</Text>
						<TextInput
							aria-label="전화번호"
							style={styles.input}
							placeholder="010-0000-0000"
							placeholderTextColor={P.placeholder}
							keyboardType="phone-pad"
							maxLength={40}
							value={phone}
							onChangeText={setPhone}
						/>
					</>
				) : null}

				<Text style={styles.label}>비밀번호</Text>
				<TextInput
					style={styles.input}
					placeholder="비밀번호 입력"
					placeholderTextColor={P.placeholder}
					secureTextEntry
					value={password}
					onChangeText={setPassword}
				/>

				<Text style={styles.label}>비밀번호 확인</Text>
				<TextInput
					style={styles.input}
					placeholder="비밀번호 다시 입력"
					placeholderTextColor={P.placeholder}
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
						placeholderTextColor={P.placeholder}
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
		</OceanShell>
	);
}

const styles = StyleSheet.create({
	formCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 24,
		marginBottom: 16,
		shadowColor: P.ink,
		shadowOpacity: 0.12,
		shadowRadius: 24,
		shadowOffset: { width: 0, height: 12 },
		elevation: 8,
		borderWidth: 1,
		borderColor: P.line,
	},
	sectionTitle: {
		fontSize: 18,
		fontWeight: '700',
		color: P.ink,
		marginBottom: 18,
	},
	label: {
		marginBottom: 8,
		fontSize: 13,
		color: P.muted,
		fontWeight: '600',
	},
	input: {
		height: 54,
		borderRadius: 14,
		backgroundColor: P.mist,
		paddingHorizontal: 16,
		marginBottom: 16,
		fontSize: 15,
		color: P.ink,
		borderWidth: 1,
		borderColor: P.line,
	},
	noticeBox: {
		backgroundColor: P.mist,
		borderRadius: 14,
		padding: 14,
		marginBottom: 18,
		borderWidth: 1,
		borderColor: P.line,
	},
	noticeTitle: {
		fontSize: 14,
		fontWeight: '700',
		color: P.ink,
		marginBottom: 5,
	},
	noticeText: {
		fontSize: 13,
		fontWeight: '500',
		color: P.muted,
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
		borderRadius: 12,
		backgroundColor: P.mist,
		borderWidth: 1,
		borderColor: P.line,
	},
	agencyButtonActive: {
		backgroundColor: P.teal,
		borderColor: P.teal,
	},
	agencyButtonText: {
		color: P.teal,
		fontSize: 14,
		fontWeight: '700',
	},
	agencyButtonTextActive: {
		color: '#FFFFFF',
	},
	uploadBox: {
		minHeight: 180,
		borderRadius: 20,
		backgroundColor: P.mist,
		borderWidth: 1,
		borderColor: P.line,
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
		fontWeight: '700',
		color: P.ink,
		marginBottom: 6,
	},
	uploadText: {
		fontSize: 13,
		fontWeight: '500',
		color: P.muted,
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
		borderRadius: 14,
		padding: 14,
	},
	statusTitle: {
		fontSize: 14,
		fontWeight: '700',
		color: '#8A6A00',
		marginBottom: 5,
	},
	statusText: {
		fontSize: 13,
		fontWeight: '600',
		color: '#8A6A00',
	},
	submitButton: {
		height: 56,
		borderRadius: 14,
		backgroundColor: P.teal,
		justifyContent: 'center',
		alignItems: 'center',
	},
	disabledButton: {
		opacity: 0.65,
	},
	submitButtonText: {
		color: '#FFFFFF',
		fontSize: 17,
		fontWeight: '700',
	},
	switchText: {
		marginTop: 18,
		textAlign: 'center',
		color: P.teal,
		fontSize: 14,
		fontWeight: '600',
	},
	backText: {
		marginTop: 12,
		textAlign: 'center',
		color: P.muted,
		fontSize: 13,
		fontWeight: '500',
	},
});
