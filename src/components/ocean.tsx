import { APP_NAME, useBrand } from '@/lib/brand';
import { API_ROOT } from '@/lib/api';
import { P } from '@/constants/palette';
import { useHydrated } from '@/hooks/use-hydrated';
import type { ReactNode } from 'react';
import {
	Image,
	Platform,
	ScrollView,
	StyleSheet,
	Text,
	useWindowDimensions,
	View,
	type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** 부모를 가득 채우는 바다 사진. 위에 올린 흰 글자가 읽히도록 어둡게 덮는다. */
function OceanPhoto() {
	return (
		<View style={StyleSheet.absoluteFill}>
			<Image
				source={require('@/assets/images/ocean.jpg')}
				style={styles.photo}
				resizeMode="cover"
				alt=""
			/>
			<View style={[StyleSheet.absoluteFill, styles.shade]} />
		</View>
	);
}

function BrandMark() {
	const brand = useBrand();

	return (
		<View style={styles.brand}>
			<View style={styles.mark}>
				<Image
					source={
						brand?.icon
							? { uri: API_ROOT() + brand.icon }
							: require('@/assets/images/logo.png')
					}
					style={styles.markImage}
					alt=""
				/>
			</View>
			<Text style={styles.brandName} numberOfLines={1}>
				{brand?.name ?? APP_NAME}
			</Text>
		</View>
	);
}

const HEADLINE = '더 깊이 배우고\n더 멀리 나아가요.';
const TAGLINE = '다이빙의 모든 배움과 성장을 한곳에서.';

/**
 * 로그인하기 전 화면의 틀. 좁으면 사진이 위에, 넓으면 왼쪽 절반에 온다.
 * intro: 첫 화면. 좁은 화면의 사진에 제목 대신 소개 문구를 넣는다.
 */
export function OceanShell({
	title,
	subtitle,
	intro = false,
	children,
}: {
	title: string;
	subtitle?: string;
	intro?: boolean;
	children: ReactNode;
}) {
	const { width } = useWindowDimensions();
	const { top, bottom } = useSafeAreaInsets();
	// 미리 만든 HTML은 화면 크기를 모르므로 첫 렌더는 항상 좁은 모양이다.
	const wide = useHydrated() && width >= 900;

	if (wide) {
		return (
			<View style={styles.split}>
				<View style={styles.left}>
					<OceanPhoto />
					<BrandMark />
					<View>
						<Text style={styles.eyebrowLight}>DIVE · LEARN · GROW</Text>
						<Text style={styles.headlineWide}>{HEADLINE}</Text>
						<Text style={styles.taglineWide}>{TAGLINE}</Text>
					</View>
				</View>

				<ScrollView
					style={styles.right}
					contentContainerStyle={styles.rightContent}
					keyboardShouldPersistTaps="handled">
					<View style={styles.column}>
						<Text role="heading" style={styles.titleWide}>
							{intro ? '함께 다이빙을\n시작해 볼까요?' : title}
						</Text>
						<Text style={styles.subtitleWide}>{intro ? title : subtitle}</Text>
						{children}
					</View>
				</ScrollView>
			</View>
		);
	}

	return (
		<ScrollView
			style={styles.right}
			contentContainerStyle={{ paddingBottom: bottom + 24 }}
			keyboardShouldPersistTaps="handled">
			<View style={[styles.band, { paddingTop: top + 24 }]}>
				<OceanPhoto />
				<BrandMark />
				<Text role={intro ? undefined : 'heading'} style={styles.headline}>
					{intro ? HEADLINE : title}
				</Text>
				{intro || subtitle ? (
					<Text style={styles.tagline}>{intro ? TAGLINE : subtitle}</Text>
				) : null}
			</View>

			<View style={styles.body}>
				{intro ? (
					<Text role="heading" style={styles.title}>
						{title}
					</Text>
				) : null}
				{children}
			</View>
		</ScrollView>
	);
}

/** 학생 홈과 선생님 홈의 윗부분. 좌우 여백이 24인 화면 안에 놓는다. */
export function OceanHeader({
	title,
	text,
	children,
}: {
	title: string;
	text: string;
	/** 오른쪽 위 버튼들 */
	children?: ReactNode;
}) {
	const { top } = useSafeAreaInsets();

	return (
		<View style={[styles.band, styles.homeBand, { paddingTop: top + 24 }]}>
			<OceanPhoto />
			<View style={styles.homeTop}>
				<BrandMark />
				<View style={styles.actions}>{children}</View>
			</View>
			<Text role="heading" style={styles.headline}>
				{title}
			</Text>
			<Text style={styles.tagline}>{text}</Text>
		</View>
	);
}

const shade = (css: string, plain: string) =>
	(Platform.OS === 'web'
		? { backgroundImage: css }
		: { backgroundColor: plain }) as ViewStyle;

const styles = StyleSheet.create({
	photo: {
		width: '100%',
		height: '100%',
	},
	shade: shade(
		'linear-gradient(100deg, rgba(4,28,42,0.72), rgba(4,28,42,0.28) 60%, rgba(4,28,42,0.12)), linear-gradient(to top, rgba(4,28,42,0.6), rgba(4,28,42,0) 55%)',
		'rgba(4,28,42,0.45)',
	),
	brand: {
		flexShrink: 1,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
	},
	mark: {
		width: 42,
		height: 42,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.35)',
		overflow: 'hidden',
	},
	markImage: {
		width: 40,
		height: 40,
	},
	brandName: {
		flexShrink: 1,
		fontSize: 19,
		fontWeight: '700',
		letterSpacing: -0.4,
		color: '#FFFFFF',
	},

	band: {
		paddingHorizontal: 24,
		paddingBottom: 26,
		backgroundColor: P.ink,
		overflow: 'hidden',
	},
	headline: {
		marginTop: 16,
		fontSize: 27,
		lineHeight: 34,
		fontWeight: '700',
		letterSpacing: -0.8,
		color: '#FFFFFF',
	},
	tagline: {
		marginTop: 8,
		fontSize: 14,
		lineHeight: 21,
		color: '#E3EFF2',
	},
	body: {
		padding: 20,
		paddingTop: 24,
	},
	title: {
		marginBottom: 18,
		fontSize: 24,
		fontWeight: '700',
		letterSpacing: -0.8,
		color: P.ink,
	},

	homeBand: {
		marginHorizontal: -24,
		marginBottom: 20,
	},
	homeTop: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 12,
	},
	actions: {
		flexDirection: 'row',
		gap: 8,
	},

	split: {
		flex: 1,
		flexDirection: 'row',
		backgroundColor: P.mist,
	},
	left: {
		width: '51%',
		padding: 54,
		paddingTop: 48,
		justifyContent: 'space-between',
		backgroundColor: P.ink,
		overflow: 'hidden',
	},
	eyebrowLight: {
		fontSize: 13,
		fontWeight: '700',
		letterSpacing: 1.8,
		color: '#A9EDEA',
	},
	headlineWide: {
		marginTop: 14,
		fontSize: 54,
		lineHeight: 70,
		fontWeight: '700',
		letterSpacing: -2.5,
		color: '#FFFFFF',
	},
	taglineWide: {
		marginTop: 18,
		fontSize: 17,
		color: '#E3EFF2',
	},
	right: {
		flex: 1,
		backgroundColor: P.mist,
	},
	rightContent: {
		flexGrow: 1,
		padding: 40,
		alignItems: 'center',
		justifyContent: 'center',
	},
	column: {
		width: '100%',
		maxWidth: 460,
	},
	titleWide: {
		fontSize: 35,
		lineHeight: 45,
		fontWeight: '700',
		letterSpacing: -1.4,
		color: P.ink,
	},
	subtitleWide: {
		marginTop: 10,
		marginBottom: 30,
		fontSize: 16,
		lineHeight: 24,
		color: P.muted,
	},
});
