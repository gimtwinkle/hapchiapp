import { supabase } from '@/lib/supabase';
import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

export default function SettingsPage() {
	const logout = async () => {
		console.log('로그아웃 클릭');

		const { error } = await supabase.auth.signOut();

		console.log('LOGOUT ERROR:', error);

		if (error) {
			Alert.alert('오류', error.message);
			return;
		}

		router.replace('/');
	};
	return (
		<View style={styles.container}>
			<Text style={styles.title}>설정</Text>

			<Pressable style={styles.menuItem}>
				<Text style={styles.menuText}>🔔 푸시 알림 설정</Text>
			</Pressable>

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
