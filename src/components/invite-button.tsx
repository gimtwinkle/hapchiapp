import { Alert } from '@/lib/alert';
import { API_ROOT } from '@/lib/api';
import { APP_NAME, useBrand } from '@/lib/brand';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';

/**
 * 앱 주소를 카카오톡으로 보낸다. 휴대폰의 공유 창에서 카카오톡을 고르고,
 * 공유 창이 없는 브라우저에서는 주소를 복사한다. 단체가 있으면 단체 앱 주소를 보낸다.
 */
export function InviteButton() {
	const brand = useBrand();

	const invite = async () => {
		const web = Platform.OS === 'web';
		const root = web ? window.location.origin : API_ROOT();
		const url = brand ? `${root}/o/${brand.code}` : root;
		const title = brand?.name ?? APP_NAME;
		const text = `${title}에서 다이빙 수업 일정과 과제를 함께 관리해요!`;

		if (!web) {
			await Share.share({ message: `${text}\n${url}` }).catch(() => {});
			return;
		}

		if (navigator.share) {
			try {
				await navigator.share({ title, text, url });
				return;
			} catch (error) {
				// 공유 창을 그냥 닫은 것
				if ((error as Error).name === 'AbortError') return;
			}
		}

		try {
			await navigator.clipboard.writeText(`${text}\n${url}`);
			Alert.alert(
				'초대 주소를 복사했어요',
				'카카오톡 대화방에 붙여 넣어 보내 주세요.',
			);
		} catch {
			Alert.alert('이 주소를 보내 주세요', url);
		}
	};

	return (
		<Pressable
			role="button"
			aria-label="카카오톡으로 초대하기"
			style={styles.button}
			onPress={() => void invite()}>
			<View style={styles.icon}>
				<View style={[styles.line, styles.up]} />
				<View style={[styles.line, styles.down]} />
				<View style={[styles.dot, { left: 1, top: 7.5 }]} />
				<View style={[styles.dot, { left: 14, top: 0.5 }]} />
				<View style={[styles.dot, { left: 14, top: 14.5 }]} />
			</View>
		</Pressable>
	);
}

// 바다 사진 위의 설정 버튼과 같은 모양. 아이콘은 점 세 개를 이은 공유 표시다.
const styles = StyleSheet.create({
	button: {
		width: 44,
		alignItems: 'center',
		justifyContent: 'center',
		borderRadius: 12,
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.35)',
		backgroundColor: 'rgba(255,255,255,0.16)',
	},
	icon: {
		width: 20,
		height: 20,
	},
	dot: {
		position: 'absolute',
		width: 5,
		height: 5,
		borderRadius: 2.5,
		backgroundColor: '#FFFFFF',
	},
	line: {
		position: 'absolute',
		left: 2.6,
		width: 14.8,
		height: 1.8,
		backgroundColor: '#FFFFFF',
	},
	up: {
		top: 5.6,
		transform: [{ rotate: '-28.3deg' }],
	},
	down: {
		top: 12.6,
		transform: [{ rotate: '28.3deg' }],
	},
});
