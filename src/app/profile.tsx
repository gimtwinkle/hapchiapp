import { P } from '@/constants/palette';
import { CertificateField } from '@/components/certificate-field';
import { RoleCard } from '@/components/role-card';
import { Alert } from '@/lib/alert';
import {
	api,
	getMe,
	hasNoProfile,
	isSignedOut,
	messageOf,
	type Me,
} from '@/lib/api';
import { goBack } from '@/lib/navigation';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	ActivityIndicator,
	KeyboardAvoidingView,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
	type TextInputProps,
} from 'react-native';

/** 설정의 개인정보 수정. 수업에 쓰는 정보는 학생에게만 나온다. */
export default function ProfileScreen() {
	const [me, setMe] = useState<Me | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [form, setForm] = useState({
		name: '',
		phone: '',
		email: '',
		footSize: '',
		level: '',
		memo: '',
	});
	const [busy, setBusy] = useState(false);

	const load = useCallback(() => {
		setError(null);
		getMe()
			.then((found) => {
				setMe(found);
				setForm({
					name: found.name ?? '',
					phone: found.phone ?? '',
					email: found.email ?? '',
					footSize: found.foot_size ?? '',
					level: found.level ?? '',
					memo: found.memo ?? '',
				});
			})
			.catch((e) => {
				if (isSignedOut(e)) router.replace('/auth/login');
				else if (hasNoProfile(e)) router.replace('/auth/welcome');
				else setError(messageOf(e));
			});
	}, []);

	useEffect(load, [load]);

	const student = me?.role === 'student' || !!me?.is_admin;

	const save = async () => {
		if (busy) return;
		if (!form.name.trim()) {
			Alert.alert('입력 확인', '이름을 입력해 주세요.');
			return;
		}

		setBusy(true);
		try {
			const { name, phone, email, ...lesson } = form;
			await api('/profile', {
				method: 'PUT',
				body: { name, phone, email, ...(student ? lesson : null) },
			});
			Alert.alert('저장했어요', undefined, [
				{ text: '확인', onPress: () => goBack('/settings') },
			]);
		} catch (e) {
			Alert.alert('저장 실패', messageOf(e));
		} finally {
			setBusy(false);
		}
	};

	const field = (
		label: string,
		key: keyof typeof form,
		props: TextInputProps,
	) => (
		<View style={styles.field}>
			<Text style={styles.label}>{label}</Text>
			<TextInput
				aria-label={label}
				placeholderTextColor={P.placeholder}
				value={form[key]}
				onChangeText={(value) => setForm((now) => ({ ...now, [key]: value }))}
				{...props}
				style={[styles.input, props.multiline && styles.textarea]}
			/>
		</View>
	);

	return (
		<KeyboardAvoidingView
			style={styles.container}
			behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
			<ScrollView
				contentContainerStyle={styles.content}
				keyboardShouldPersistTaps="handled">
				<Pressable
					role="button"
					style={styles.backButton}
					onPress={() => goBack('/settings')}>
					<Text style={styles.backText}>← 뒤로</Text>
				</Pressable>

				<Text role="heading" style={styles.title}>
					개인정보 수정
				</Text>

				{error ? (
					<>
						<Text style={styles.info}>{error}</Text>
						<Pressable role="button" style={styles.button} onPress={load}>
							<Text style={styles.buttonText}>다시 불러오기</Text>
						</Pressable>
					</>
				) : !me ? (
					<ActivityIndicator color={P.teal} />
				) : (
					<>
						<View style={styles.card}>
							{field('이름', 'name', { maxLength: 40, placeholder: '예: 김반짝' })}
							{field('전화번호', 'phone', {
								maxLength: 40,
								placeholder: '010-0000-0000',
								keyboardType: 'phone-pad',
							})}
							{field('이메일', 'email', {
								maxLength: 254,
								placeholder: 'email@example.com',
								keyboardType: 'email-address',
								autoCapitalize: 'none',
								autoCorrect: false,
							})}
							{me.login_email ? (
								<Text style={styles.info}>
									연락용 이메일이에요. 로그인은 그대로 {me.login_email}로 해요.
								</Text>
							) : null}
							{me.instructor_no ? (
								<Text style={styles.info}>
									강사 정보 {me.instructor_agency} {me.instructor_no} (승인받은
									정보라 바꿀 수 없어요)
								</Text>
							) : null}
						</View>

						<View style={styles.card}>
							<CertificateField />
						</View>

						{student ? (
							<View style={styles.card}>
								{field('발 사이즈', 'footSize', {
									maxLength: 20,
									placeholder: '예: 240',
									keyboardType: 'number-pad',
								})}
								{field('현재 레벨 / 경험', 'level', {
									maxLength: 60,
									placeholder: '예: 체험, AIDA1, AIDA2',
								})}
								{field('특이사항 / 메모', 'memo', {
									maxLength: 1000,
									placeholder: '예: 추위를 많이 타요, 귀압이 어려워요',
									multiline: true,
								})}
							</View>
						) : null}

						<Pressable
							role="button"
							style={[styles.button, busy && styles.busy]}
							disabled={busy}
							onPress={() => void save()}>
							<Text style={styles.buttonText}>
								{busy ? '저장 중...' : '저장하기'}
							</Text>
						</Pressable>

						<View style={styles.role}>
							<RoleCard />
						</View>
					</>
				)}
			</ScrollView>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: P.mist },
	content: { padding: 24, paddingTop: 64 },
	backButton: {
		alignSelf: 'flex-start',
		paddingHorizontal: 14,
		paddingVertical: 9,
		marginBottom: 18,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	backText: { fontWeight: '600', color: P.ink },
	title: { marginBottom: 24, fontSize: 30, fontWeight: '700', color: P.ink },
	card: {
		padding: 18,
		paddingBottom: 4,
		marginBottom: 12,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	field: { marginBottom: 14 },
	label: { marginBottom: 6, fontSize: 13, fontWeight: '600', color: P.muted },
	input: {
		height: 50,
		paddingHorizontal: 14,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		fontSize: 16,
		color: P.ink,
	},
	textarea: { height: 110, paddingTop: 12, textAlignVertical: 'top' },
	info: { marginBottom: 14, fontSize: 14, lineHeight: 21, color: P.muted },
	button: {
		height: 52,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	role: { marginTop: 24 },
	busy: { opacity: 0.5 },
	buttonText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
});
