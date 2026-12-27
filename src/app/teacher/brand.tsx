import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, isSignedOut, messageOf } from '@/lib/api';
import { APP_NAME, setBrand, type Brand } from '@/lib/brand';
import { goBack } from '@/lib/navigation';
import { pickIcon } from '@/lib/pickIcon';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Image,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

/** 단체 이름과 로고를 정한다. 저장하면 학생에게 보낼 설치 주소가 생긴다. */
export default function BrandScreen() {
	const [ready, setReady] = useState(false);
	const [saved, setSaved] = useState<Brand | null>(null);
	const [name, setName] = useState('');
	/** 새로 고른 아이콘(base64). undefined: 그대로, null: 기본 아이콘으로 */
	const [icon, setIcon] = useState<string | null>();
	const [busy, setBusy] = useState(false);
	const web = Platform.OS === 'web';

	useEffect(() => {
		api<{ brand: Brand | null }>('/teacher/brand')
			.then(({ brand }) => {
				setSaved(brand);
				setName(brand?.name ?? '');
				setReady(true);
			})
			.catch((error) => {
				if (isSignedOut(error)) {
					router.replace('/auth/login');
					return;
				}

				Alert.alert('불러오지 못했어요', messageOf(error));
				router.replace('/teacher');
			});
	}, []);

	const choose = async () => {
		try {
			const picked = await pickIcon();
			if (picked) setIcon(picked);
		} catch (error) {
			Alert.alert('이미지 확인', messageOf(error));
		}
	};

	const save = async () => {
		if (!name.trim()) {
			Alert.alert('입력 확인', '단체 이름을 입력해 주세요.');
			return;
		}

		setBusy(true);

		try {
			const { brand } = await api<{ brand: Brand }>('/teacher/brand', {
				method: 'PUT',
				body: { name, icon },
			});
			setSaved(brand);
			setBrand(brand);
			setName(brand.name);
			setIcon(undefined);
			Alert.alert(
				'저장 완료',
				'이제 설치 주소를 학생에게 보내 주세요. 이미 설치한 앱은 지우고 다시 설치해야 바뀔 수 있어요.',
			);
		} catch (error) {
			Alert.alert('저장 실패', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	const link = saved && web ? `${window.location.origin}/o/${saved.code}` : '';

	const share = async () => {
		if (navigator.share) {
			// 공유 창을 그냥 닫아도 오류로 온다
			await navigator.share({ title: saved?.name, url: link }).catch(() => {});
			return;
		}

		try {
			await navigator.clipboard.writeText(link);
			Alert.alert('복사 완료', '설치 주소를 복사했어요.');
		} catch {
			Alert.alert('복사하지 못했어요', '주소를 길게 눌러 직접 복사해 주세요.');
		}
	};

	if (!ready) {
		return (
			<View style={styles.center}>
				<ActivityIndicator color={P.teal} />
			</View>
		);
	}

	const shown =
		icon === undefined
			? saved?.icon
			: icon && `data:image/png;base64,${icon}`;

	return (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			keyboardShouldPersistTaps="handled">
			<Pressable
				role="button"
				style={styles.backButton}
				onPress={() => goBack('/teacher')}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text role="heading" style={styles.title}>
				우리 단체 앱
			</Text>
			<Text style={styles.desc}>
				단체 이름과 로고를 정하면 그 이름과 아이콘으로 앱을 설치할 수 있어요.
			</Text>

			{web ? (
				<>
					<View style={styles.card}>
						<View style={styles.preview}>
							<Image
								source={
									shown ? { uri: shown } : require('@/assets/images/logo.png')
								}
								style={styles.icon}
								alt="앱 아이콘 미리보기"
							/>
							<Text style={styles.iconName} numberOfLines={1}>
								{name.trim() || APP_NAME}
							</Text>
						</View>

						<Pressable
							role="button"
							style={[styles.button, styles.quiet]}
							onPress={() => void choose()}>
							<Text style={[styles.buttonText, styles.quietText]}>
								로고 이미지 고르기
							</Text>
						</Pressable>
						{shown ? (
							<Pressable
								role="button"
								style={styles.textButton}
								onPress={() => setIcon(null)}>
								<Text style={styles.textButtonText}>기본 아이콘 쓰기</Text>
							</Pressable>
						) : null}
						<Text style={styles.help}>
							정사각형 이미지가 가장 예쁘게 보여요. 아니면 흰 바탕 가운데에
							놓아요.
						</Text>

						<Text style={styles.label}>단체 이름</Text>
						<TextInput
							aria-label="단체 이름"
							style={styles.input}
							placeholder="예: 합치 프리다이빙"
							placeholderTextColor={P.placeholder}
							maxLength={30}
							value={name}
							onChangeText={setName}
						/>
						<Text style={styles.help}>
							홈 화면에서는 긴 이름의 뒷부분이 잘릴 수 있어요.
						</Text>

						<Pressable
							role="button"
							style={[styles.button, busy && styles.disabled]}
							disabled={busy}
							onPress={() => void save()}>
							<Text style={styles.buttonText}>
								{busy ? '저장 중...' : '저장하기'}
							</Text>
						</Pressable>
					</View>

					{saved ? (
						<View style={styles.card}>
							<Text style={styles.cardTitle}>설치 주소</Text>
							<Text style={styles.help}>
								나와 학생이 이 주소에서 설치하면 {saved.name} 앱이 돼요.
							</Text>
							<Text selectable style={styles.link}>
								{link}
							</Text>
							<Pressable
								role="button"
								style={styles.button}
								onPress={() => void share()}>
								<Text style={styles.buttonText}>주소 보내기</Text>
							</Pressable>
							<Pressable
								role="button"
								style={styles.textButton}
								onPress={() => window.location.assign(`${link}?install=1`)}>
								<Text style={styles.textButtonText}>내 기기에 설치하기</Text>
							</Pressable>
						</View>
					) : null}
				</>
			) : (
				<View style={styles.card}>
					<Text style={styles.help}>웹에서 열면 정할 수 있어요.</Text>
				</View>
			)}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	center: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.mist,
	},
	container: {
		flex: 1,
		backgroundColor: P.mist,
	},
	content: {
		padding: 24,
		paddingTop: 64,
	},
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
	backText: {
		fontWeight: '600',
		color: P.ink,
	},
	title: {
		fontSize: 30,
		fontWeight: '700',
		color: P.ink,
	},
	desc: {
		marginTop: 8,
		marginBottom: 24,
		fontSize: 15,
		lineHeight: 22,
		color: P.muted,
	},
	card: {
		padding: 20,
		marginBottom: 14,
		borderRadius: 20,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	cardTitle: {
		fontSize: 18,
		fontWeight: '700',
		color: P.ink,
	},
	preview: {
		alignItems: 'center',
		paddingVertical: 20,
		marginBottom: 14,
		borderRadius: 14,
		backgroundColor: P.tint,
	},
	icon: {
		width: 76,
		height: 76,
		borderRadius: 18,
	},
	iconName: {
		maxWidth: 200,
		marginTop: 8,
		fontSize: 13,
		fontWeight: '500',
		color: P.ink,
	},
	label: {
		marginTop: 20,
		marginBottom: 8,
		fontSize: 13,
		fontWeight: '600',
		color: P.muted,
	},
	input: {
		height: 54,
		paddingHorizontal: 16,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: P.mist,
		fontSize: 16,
		color: P.ink,
	},
	help: {
		marginTop: 8,
		fontSize: 13,
		lineHeight: 20,
		color: P.muted,
	},
	link: {
		marginTop: 12,
		padding: 14,
		borderRadius: 12,
		backgroundColor: P.mist,
		fontSize: 14,
		color: P.ink,
	},
	button: {
		height: 50,
		marginTop: 14,
		borderRadius: 14,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	quiet: {
		marginTop: 0,
		backgroundColor: P.tint,
	},
	disabled: {
		opacity: 0.65,
	},
	buttonText: {
		fontSize: 16,
		fontWeight: '700',
		color: '#FFFFFF',
	},
	quietText: {
		color: P.ink,
	},
	textButton: {
		height: 44,
		alignItems: 'center',
		justifyContent: 'center',
	},
	textButtonText: {
		fontSize: 14,
		fontWeight: '600',
		color: P.muted,
	},
});
