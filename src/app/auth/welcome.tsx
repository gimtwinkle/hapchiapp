import { OceanShell } from '@/components/ocean';
import { P } from '@/constants/palette';
import { useRoleParam } from '@/hooks/use-role-param';
import { Alert } from '@/lib/alert';
import {
	api,
	getMe,
	hasNoProfile,
	homeOf,
	isSignedOut,
	messageOf,
	signOut,
	type Role,
} from '@/lib/api';
import { clearTeacherInvite, savedTeacherInvite } from '@/lib/teacherInvite';
import { finishTrialSignup, getTrial } from '@/lib/trial';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Pressable,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

const ROLES: { value: Role; label: string }[] = [
	{ value: 'student', label: '🤿 학생' },
	{ value: 'teacher', label: '🧑‍🏫 선생님' },
];

const agencies = ['AIDA', 'PSA', 'SSI', '기타'];

/** 카카오 로그인에서 돌아오는 곳. 이미 가입한 사람은 바로 홈으로, 처음이면 역할과 이름을 정한다. */
export default function WelcomeScreen() {
	const roleParam = useRoleParam();
	const [chosen, setChosen] = useState<Role | null>(null);
	const role = chosen ?? roleParam;

	const [ready, setReady] = useState(false);
	const [name, setName] = useState('');
	const [agency, setAgency] = useState('AIDA');
	const [instructorNo, setInstructorNo] = useState('');
	const [phone, setPhone] = useState('');
	const [saving, setSaving] = useState(false);
	const [invited, setInvited] = useState(false);

	useEffect(() => {
		if (getTrial()) {
			setReady(true);
			return;
		}

		getMe()
			.then((me) => router.replace(homeOf(me)))
			.catch((error) => {
				if (hasNoProfile(error)) {
					setInvited(!!savedTeacherInvite());
					setReady(true);
					return;
				}

				if (!isSignedOut(error)) {
					Alert.alert('로그인 실패', messageOf(error));
				}

				router.replace('/auth/login');
			});
	}, []);

	const save = async () => {
		if (!name.trim() || (role === 'teacher' && !instructorNo.trim())) {
			Alert.alert(
				'입력 확인',
				role === 'teacher'
					? '이름과 강사번호를 입력해 주세요.'
					: '이름을 입력해 주세요.',
			);
			return;
		}

		if (getTrial()) {
			finishTrialSignup(role, { name, agency, instructorNo });
			return;
		}

		setSaving(true);

		try {
			await api('/profile', {
				body: {
					role,
					name,
					...(role === 'teacher'
						? {
								instructorAgency: agency,
								instructorNo,
								phone,
								invite: savedTeacherInvite(),
							}
						: null),
				},
			});
			clearTeacherInvite();
			router.replace(homeOf(await getMe()));
		} catch (error) {
			Alert.alert('저장 실패', messageOf(error));
		} finally {
			setSaving(false);
		}
	};

	const cancel = async () => {
		if (!getTrial()) await signOut().catch(() => {});
		router.replace('/');
	};

	if (!ready) {
		return (
			<View style={styles.center}>
				<ActivityIndicator color={P.teal} />
			</View>
		);
	}

	return (
		<OceanShell title="반가워요!" subtitle="시작하기 전에 알려 주세요. 역할을 나중에 바꾸려면 관리자 승인이 필요해요.">
			<View style={styles.card}>
				{invited && role === 'teacher' ? (
					<Text style={styles.invited}>
						🎉 초대받은 강사예요. 승인을 기다리지 않고 바로 시작할 수 있어요.
					</Text>
				) : null}

				<Text style={styles.label}>역할</Text>
				<View style={styles.row}>
					{ROLES.map(({ value, label }) => (
						<Chip
							key={value}
							label={label}
							selected={role === value}
							onPress={() => setChosen(value)}
						/>
					))}
				</View>

				<Text style={styles.label}>이름</Text>
				<TextInput
					style={styles.input}
					placeholder="이름을 입력해주세요"
					placeholderTextColor={P.placeholder}
					maxLength={40}
					value={name}
					onChangeText={setName}
				/>

				{role === 'teacher' ? (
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

						<Text style={styles.label}>협회</Text>
						<View style={styles.row}>
							{agencies.map((value) => (
								<Chip
									key={value}
									label={value}
									selected={agency === value}
									onPress={() => setAgency(value)}
								/>
							))}
						</View>

						<Text style={styles.label}>강사번호</Text>
						<TextInput
							style={styles.input}
							placeholder="예: AIDA Instructor No."
							placeholderTextColor={P.placeholder}
							autoCapitalize="characters"
							maxLength={80}
							value={instructorNo}
							onChangeText={setInstructorNo}
						/>
					</>
				) : null}

				<Pressable
					role="button"
					style={[styles.button, saving && styles.disabled]}
					disabled={saving}
					onPress={() => void save()}>
					<Text style={styles.buttonText}>
						{saving ? '저장 중...' : '시작하기'}
					</Text>
				</Pressable>

				<Pressable role="button" onPress={() => void cancel()}>
					<Text style={styles.cancelText}>다른 계정으로 로그인하기</Text>
				</Pressable>
			</View>
		</OceanShell>
	);
}

function Chip({
	label,
	selected,
	onPress,
}: {
	label: string;
	selected: boolean;
	onPress: () => void;
}) {
	return (
		<Pressable
			role="button"
			aria-selected={selected}
			style={[styles.chip, selected && styles.chipSelected]}
			onPress={onPress}>
			<Text style={[styles.chipText, selected && styles.chipTextSelected]}>
				{label}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	center: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.mist,
	},
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 24,
		borderWidth: 1,
		borderColor: P.line,
	},
	invited: {
		padding: 14,
		marginBottom: 18,
		borderRadius: 12,
		overflow: 'hidden',
		backgroundColor: P.tint,
		fontSize: 14,
		lineHeight: 21,
		fontWeight: '600',
		color: P.ink,
	},
	label: {
		marginBottom: 8,
		fontSize: 13,
		color: P.muted,
		fontWeight: '600',
	},
	row: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 8,
		marginBottom: 16,
	},
	chip: {
		paddingHorizontal: 14,
		paddingVertical: 10,
		borderRadius: 12,
		backgroundColor: P.mist,
		borderWidth: 1,
		borderColor: P.line,
	},
	chipSelected: {
		backgroundColor: P.teal,
		borderColor: P.teal,
	},
	chipText: {
		color: P.teal,
		fontSize: 14,
		fontWeight: '700',
	},
	chipTextSelected: {
		color: '#FFFFFF',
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
	button: {
		height: 56,
		marginTop: 8,
		borderRadius: 14,
		backgroundColor: P.teal,
		alignItems: 'center',
		justifyContent: 'center',
	},
	disabled: {
		opacity: 0.65,
	},
	buttonText: {
		color: '#FFFFFF',
		fontSize: 17,
		fontWeight: '700',
	},
	cancelText: {
		marginTop: 18,
		textAlign: 'center',
		color: P.muted,
		fontSize: 14,
		fontWeight: '500',
	},
});
