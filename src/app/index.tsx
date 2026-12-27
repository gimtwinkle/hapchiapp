import { P } from '@/constants/palette';
import { OceanShell } from '@/components/ocean';
import { InstallCard } from '@/components/install-card';
import { APP_NAME } from '@/lib/brand';
import { getMe, hasNoProfile, homeOf } from '@/lib/api';
import { openTeacherInvite } from '@/lib/teacherInvite';
import { getTrial } from '@/lib/trial';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Pressable,
	StyleSheet,
	Text,
	View,
} from 'react-native';

type Role = 'teacher' | 'student';

const goAuth = (role: Role, type: 'login' | 'signup') => {
	router.push({
		pathname: `/auth/${type}`,
		params: { role },
	});
};

/** 이미 로그인되어 있으면 갈 화면. 아니면 null */
async function findHome() {
	try {
		return homeOf(await getMe());
	} catch (error) {
		return hasNoProfile(error) ? '/auth/welcome' : null;
	}
}

export default function Index() {
	const [checking, setChecking] = useState(true);

	// 홈 화면에서 앱을 열 때마다 역할 선택과 로그인을 다시 하지 않도록
	useEffect(() => {
		if (getTrial()) {
			setChecking(false);
			return;
		}

		let active = true;

		const start = async () => {
			const home = await findHome();
			// 이미 가입한 사람이 초대 링크를 눌렀으면 초대를 쓰지 않고 자기 홈으로 간다.
			const invited =
				(!home || home === '/auth/welcome') && (await openTeacherInvite());
			if (!active) return;

			if (home === '/auth/welcome' && invited) {
				router.replace({ pathname: home, params: { role: 'teacher' } });
			} else if (home) {
				router.replace(home);
			} else if (invited) {
				router.replace({ pathname: '/auth/signup', params: { role: 'teacher' } });
			} else {
				setChecking(false);
			}
		};

		void start();

		return () => {
			active = false;
		};
	}, []);

	if (checking) {
		return (
			<View style={styles.checking}>
				<ActivityIndicator color={P.teal} />
			</View>
		);
	}

	return (
		<OceanShell intro title="어떤 계정으로 시작하시나요?">
			<RoleCard
				role="teacher"
				icon="📋"
				title="선생님"
				text="학생을 관리하고 과제를 등록해요."
			/>
			<RoleCard
				role="student"
				icon="🤿"
				title="학생"
				text="수행과제를 확인하고 체크해요."
			/>

			<InstallCard />

			<Text style={styles.footer}>© {APP_NAME}</Text>
		</OceanShell>
	);
}

function RoleCard({
	role,
	icon,
	title,
	text,
}: {
	role: Role;
	icon: string;
	title: string;
	text: string;
}) {
	return (
		<View style={styles.card}>
			<View style={styles.cardTop}>
				<View style={styles.icon}>
					<Text style={styles.iconText}>{icon}</Text>
				</View>
				<View style={styles.cardTexts}>
					<Text style={styles.cardTitle}>{title}</Text>
					<Text style={styles.cardDesc}>{text}</Text>
				</View>
			</View>

			<Pressable
				role="button"
				aria-label={`${title}으로 가입하고 시작하기`}
				style={[
					styles.primaryButton,
					role === 'teacher' && styles.teacherButton,
				]}
				onPress={() => goAuth(role, 'signup')}>
				<Text style={styles.primaryText}>가입하고 시작하기</Text>
			</Pressable>

			<Pressable
				role="button"
				aria-label={`${title} 계정이 이미 있어요`}
				style={styles.textButton}
				onPress={() => goAuth(role, 'login')}>
				<Text style={styles.textButtonText}>이미 계정이 있어요</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	checking: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.mist,
	},
	card: {
		padding: 18,
		paddingBottom: 8,
		marginBottom: 14,
		borderRadius: 20,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
		shadowColor: P.ink,
		shadowOpacity: 0.05,
		shadowRadius: 12,
		shadowOffset: { width: 0, height: 4 },
		elevation: 2,
	},
	cardTop: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 14,
		marginBottom: 16,
	},
	icon: {
		width: 50,
		height: 50,
		borderRadius: 14,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	iconText: {
		fontSize: 26,
	},
	cardTexts: {
		flex: 1,
	},
	cardTitle: {
		fontSize: 20,
		fontWeight: '700',
		letterSpacing: -0.5,
		color: P.ink,
	},
	cardDesc: {
		marginTop: 4,
		fontSize: 14,
		color: P.muted,
	},
	primaryButton: {
		height: 50,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	teacherButton: {
		backgroundColor: P.ink,
	},
	primaryText: {
		fontSize: 16,
		fontWeight: '700',
		color: '#FFFFFF',
	},
	textButton: {
		height: 46,
		alignItems: 'center',
		justifyContent: 'center',
	},
	textButtonText: {
		fontSize: 14,
		fontWeight: '600',
		color: P.muted,
	},
	footer: {
		marginTop: 8,
		fontSize: 12,
		textAlign: 'center',
		color: P.muted,
	},
});
