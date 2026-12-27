import { Alert } from '@/lib/alert';
import { InstallCard } from '@/components/install-card';
import { WebPushCard } from '@/components/web-push-card';
import { goBack } from '@/lib/navigation';
import { messageOf, signOut } from '@/lib/api';
import { removePushToken } from '@/lib/pushNotifications';
import { turnOffWebPush } from '@/lib/webPush';
import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

export default function SettingsPage() {
	const logout = async () => {
		try {
			// 로그아웃한 기기로 알림이 가지 않도록 먼저 끈다.
			await Promise.all([removePushToken(), turnOffWebPush()]);
			await signOut();
		} catch (error) {
			Alert.alert('오류', messageOf(error));
			return;
		}

		router.replace('/');
	};
	return (
		<View style={styles.container}>
			<Pressable style={styles.backButton} onPress={() => goBack('/')}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text style={styles.title}>설정</Text>

			<InstallCard />

			{Platform.OS === 'web' ? (
				<WebPushCard />
			) : (
				<Pressable style={styles.menuItem}>
					<Text style={styles.menuText}>🔔 푸시 알림 설정</Text>
				</Pressable>
			)}

			<Pressable style={styles.menuItem}>
				<Text style={styles.menuText}>👤 개인정보 수정</Text>
			</Pressable>

			<Pressable style={styles.logoutButton} onPress={logout}>
				<Text style={styles.logoutText}>로그아웃</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: '#EAF9FF',
		padding: 24,
		paddingTop: 64,
	},
	backButton: {
		alignSelf: 'flex-start',
		backgroundColor: '#FFFFFF',
		paddingHorizontal: 14,
		paddingVertical: 9,
		borderRadius: 14,
		marginBottom: 18,
	},
	backText: {
		color: '#31515C',
		fontWeight: '800',
	},
	title: {
		fontSize: 30,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 24,
	},
	menuItem: {
		backgroundColor: '#fff',
		borderRadius: 18,
		padding: 18,
		marginBottom: 12,
	},
	menuText: {
		fontSize: 16,
		fontWeight: '800',
		color: '#31515C',
	},
	logoutButton: {
		marginTop: 20,
		backgroundColor: '#FFE7E7',
		borderRadius: 18,
		padding: 18,
		alignItems: 'center',
	},
	logoutText: {
		color: '#D94343',
		fontSize: 16,
		fontWeight: '900',
	},
});
