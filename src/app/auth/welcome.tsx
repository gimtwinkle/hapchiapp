import { useRoleParam } from '@/hooks/use-role-param';
import { Alert } from '@/lib/alert';
import {
	api,
	getMe,
	hasNoProfile,
	isSignedOut,
	messageOf,
	signOut,
	type Role,
} from '@/lib/api';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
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
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		getMe()
			.then((me) => router.replace(me.role === 'teacher' ? '/teacher' : '/student'))
			.catch((error) => {
				if (hasNoProfile(error)) {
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

		setSaving(true);

		try {
			await api('/profile', {
				body: {
					role,
					name,
					...(role === 'teacher'
						? { instructorAgency: agency, instructorNo }
						: null),
				},
			});
			router.replace(role === 'teacher' ? '/teacher' : '/student');
		} catch (error) {
			Alert.alert('저장 실패', messageOf(error));
		} finally {
			setSaving(false);
		}
	};

	const cancel = async () => {
		await signOut().catch(() => {});
		router.replace('/');
	};

	if (!ready) {
		return (
			<View style={styles.center}>
				<ActivityIndicator color="#00A8E8" />
			</View>
		);
	}

	return (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			keyboardShouldPersistTaps="handled">
			<Text style={styles.emoji}>🌊</Text>
			<Text style={styles.title}>반가워요!</Text>
			<Text style={styles.subtitle}>
				시작하기 전에 알려 주세요. 역할은 나중에 바꿀 수 없어요.
			</Text>

			<View style={styles.card}>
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
					placeholderTextColor="#9AB0BA"
					maxLength={40}
					value={name}
					onChangeText={setName}
				/>

				{role === 'teacher' ? (
					<>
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
							placeholderTextColor="#9AB0BA"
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
		</ScrollView>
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
		backgroundColor: '#EAF8FF',
	},
	container: {
		flex: 1,
		backgroundColor: '#EAF8FF',
	},
	content: {
		flexGrow: 1,
		padding: 24,
		justifyContent: 'center',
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
		lineHeight: 22,
		color: '#4F7180',
		textAlign: 'center',
		fontWeight: '600',
	},
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 32,
		padding: 24,
	},
	label: {
		marginBottom: 8,
		fontSize: 13,
		color: '#376274',
		fontWeight: '800',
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
		borderRadius: 16,
		backgroundColor: '#F3FBFF',
		borderWidth: 1,
		borderColor: '#D7EEF7',
	},
	chipSelected: {
		backgroundColor: '#00A8E8',
		borderColor: '#00A8E8',
	},
	chipText: {
		color: '#008AC0',
		fontSize: 14,
		fontWeight: '900',
	},
	chipTextSelected: {
		color: '#FFFFFF',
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
	button: {
		height: 56,
		marginTop: 8,
		borderRadius: 20,
		backgroundColor: '#00A8E8',
		alignItems: 'center',
		justifyContent: 'center',
	},
	disabled: {
		opacity: 0.65,
	},
	buttonText: {
		color: '#FFFFFF',
		fontSize: 17,
		fontWeight: '900',
	},
	cancelText: {
		marginTop: 18,
		textAlign: 'center',
		color: '#7A96A3',
		fontSize: 14,
		fontWeight: '700',
	},
});
