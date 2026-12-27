import { Alert } from '@/lib/alert';
import { api, API_ROOT, messageOf } from '@/lib/api';
import { APP_NAME, useBrand } from '@/lib/brand';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';

/**
 * 주소를 카카오톡으로 보낸다. 휴대폰의 공유 창에서 카카오톡을 고르고,
 * 공유 창이 없는 브라우저에서는 주소를 복사한다. 꼭 버튼을 누른 바로 그때 불러야 공유 창이 열린다.
 */
async function send(title: string, text: string, url: string) {
	if (Platform.OS !== 'web') {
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
}

/** 앱 초대. 단체가 있으면 단체 앱 주소를 보낸다. admin: 승인 없이 가입하는 강사 초대도 고를 수 있다. */
export function InviteButton({ admin = false }: { admin?: boolean }) {
	const brand = useBrand();
	const root = () =>
		Platform.OS === 'web' ? window.location.origin : API_ROOT();
	const title = brand?.name ?? APP_NAME;

	const inviteAnyone = () =>
		void send(
			title,
			`${title}에서 다이빙 수업 일정과 과제를 함께 관리해요!`,
			brand ? `${root()}/o/${brand.code}` : root(),
		);

	const inviteTeacher = async () => {
		try {
			const { token } = await api<{ token: string }>('/admin/teacher-invites', {
				method: 'POST',
			});

			// 링크를 만드느라 기다린 뒤에는 공유 창이 막힐 수 있어서 한 번 더 누르게 한다.
			Alert.alert(
				'강사 초대 링크를 만들었어요',
				'강사 1명만 쓸 수 있어요. 그 사람이 가입하면 링크는 사라져요.',
				[
					{ text: '취소', style: 'cancel' },
					{
						text: '보내기',
						onPress: () =>
							void send(
								title,
								`${title}에 강사로 초대해요! 이 링크로 가입하면 바로 시작할 수 있어요. (1명만 사용 가능)`,
								`${root()}/?invite=${token}`,
							),
					},
				],
			);
		} catch (error) {
			Alert.alert('링크를 만들지 못했어요', messageOf(error));
		}
	};

	const invite = () => {
		if (!admin) {
			inviteAnyone();
			return;
		}

		Alert.alert(
			'누구를 초대할까요?',
			'강사 초대 링크로 가입한 강사는 승인 없이 바로 시작해요.',
			[
				{ text: '취소', style: 'cancel' },
				{ text: '일반 초대', onPress: inviteAnyone },
				{ text: '강사 초대', onPress: () => void inviteTeacher() },
			],
		);
	};

	return (
		<Pressable
			role="button"
			aria-label="카카오톡으로 초대하기"
			style={styles.button}
			onPress={invite}>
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
