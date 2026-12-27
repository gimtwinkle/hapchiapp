import { Alert } from '@/lib/alert';
import { API_ROOT } from '@/lib/api';
import { APP_NAME, useBrand } from '@/lib/brand';
import { Platform, Pressable, Share, StyleSheet, Text } from 'react-native';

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
			style={styles.button}
			onPress={() => void invite()}>
			<Text style={styles.text}>💬 카카오톡으로 초대하기</Text>
		</Pressable>
	);
}

// 카카오의 노란색 (components/kakao-button.tsx와 같다)
const styles = StyleSheet.create({
	button: {
		height: 48,
		marginBottom: 12,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: '#FEE500',
	},
	text: {
		fontSize: 15,
		fontWeight: '700',
		color: '#191919',
	},
});
