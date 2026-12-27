import { InstallCard } from '@/components/install-card';
import { getMe, hasNoProfile } from '@/lib/api';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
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
		const { role } = await getMe();

		return role === 'teacher' ? '/teacher' : '/student';
	} catch (error) {
		return hasNoProfile(error) ? '/auth/welcome' : null;
	}
}

export default function Index() {
	const [checking, setChecking] = useState(true);

	// 홈 화면에서 앱을 열 때마다 역할 선택과 로그인을 다시 하지 않도록
	useEffect(() => {
		let active = true;

		void findHome().then((home) => {
			if (!active) return;

			if (home) {
				router.replace(home);
			} else {
				setChecking(false);
			}
		});

		return () => {
			active = false;
		};
	}, []);

	if (checking) {
		return (
			<View style={styles.checking}>
				<ActivityIndicator color="#00A8E8" />
			</View>
		);
	}

	return (
		<ScrollView style={styles.container} contentContainerStyle={styles.content}>
			<View style={styles.bgCircleOne} />
			<View style={styles.bgCircleTwo} />

			<Text style={styles.emoji}>🌊</Text>
			<Text style={styles.title}>DTOD Dive</Text>
			<Text style={styles.subtitle}>어떤 계정으로 시작하시나요?</Text>

			<View style={styles.card}>
				<Text style={styles.icon}>🧑‍🏫</Text>
				<Text style={styles.cardTitle}>선생님</Text>
				<Text style={styles.cardDesc}>학생을 관리하고 과제를 등록해요.</Text>

				<Pressable
					style={styles.primaryButton}
					onPress={() => goAuth('teacher', 'signup')}>
					<Text style={styles.primaryText}>가입하고 시작하기</Text>
				</Pressable>

				<Pressable
					style={styles.textButton}
					onPress={() => goAuth('teacher', 'login')}>
					<Text style={styles.textButtonText}>이미 계정이 있어요</Text>
				</Pressable>
			</View>

			<View style={styles.card}>
				<Text style={styles.icon}>🤿</Text>
				<Text style={styles.cardTitle}>학생</Text>
				<Text style={styles.cardDesc}>수행과제를 확인하고 체크해요.</Text>

				<Pressable
					style={styles.primaryButton}
					onPress={() => goAuth('student', 'signup')}>
					<Text style={styles.primaryText}>가입하고 시작하기</Text>
				</Pressable>

				<Pressable
					style={styles.textButton}
					onPress={() => goAuth('student', 'login')}>
					<Text style={styles.textButtonText}>이미 계정이 있어요</Text>
				</Pressable>
			</View>

			<InstallCard />
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	checking: {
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
	},
	bgCircleTwo: {
		position: 'absolute',
		width: 220,
		height: 220,
		borderRadius: 110,
		backgroundColor: '#BDEED8',
		bottom: -70,
		left: -80,
	},
	emoji: {
		fontSize: 56,
		textAlign: 'center',
		marginBottom: 8,
	},
	title: {
		fontSize: 34,
		fontWeight: '900',
		color: '#073B4C',
		textAlign: 'center',
	},
	subtitle: {
		marginTop: 8,
		marginBottom: 24,
		fontSize: 15,
		color: '#4F7180',
		textAlign: 'center',
		fontWeight: '700',
	},
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 28,
		padding: 22,
		marginBottom: 16,
		shadowColor: '#0A3D62',
		shadowOpacity: 0.1,
		shadowRadius: 18,
		shadowOffset: { width: 0, height: 10 },
		elevation: 6,
	},
	icon: {
		fontSize: 34,
	},
	cardTitle: {
		marginTop: 8,
		fontSize: 22,
		fontWeight: '900',
		color: '#073B4C',
	},
	cardDesc: {
		marginTop: 6,
		marginBottom: 16,
		fontSize: 14,
		color: '#5F7F8C',
		fontWeight: '600',
	},
	primaryButton: {
		height: 50,
		borderRadius: 18,
		backgroundColor: '#00A8E8',
		justifyContent: 'center',
		alignItems: 'center',
	},
	primaryText: {
		color: '#FFFFFF',
		fontSize: 15,
		fontWeight: '900',
	},
	textButton: {
		marginTop: 12,
		alignItems: 'center',
	},
	textButtonText: {
		color: '#008AC0',
		fontSize: 14,
		fontWeight: '800',
	},
});
