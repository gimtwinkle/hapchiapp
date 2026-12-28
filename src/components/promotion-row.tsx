import { ChatLink } from '@/components/chat-link';
import { P } from '@/constants/palette';
import { dayName } from '@/lib/lesson';
import { discount, period, photoUrl, type Promotion } from '@/lib/promotion';
import { won } from '@/lib/request';
import { useState } from 'react';
import {
	Image,
	Modal,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
	type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const GAP = 10;

/** 학생 홈의 특가 상품이나 투어 공지. 두 개가 보이고 옆으로 밀면 더 나온다. 없으면 아무것도 그리지 않는다. */
export function PromotionRow({
	title,
	items,
	chatUrl,
}: {
	title: string;
	items: Promotion[];
	/** 상세에서 문의할 오픈채팅 */
	chatUrl: string | null;
}) {
	const [width, setWidth] = useState(0);
	const [opened, setOpened] = useState<Promotion | null>(null);

	if (!items.length) return null;

	// 셋부터는 다음 카드를 조금 보여서 밀 수 있다는 것을 알린다.
	const card =
		items.length === 1
			? width
			: items.length === 2
				? (width - GAP) / 2
				: (width - GAP * 2) / 2.15;

	return (
		<View
			style={styles.section}
			onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
			<Text role="heading" style={styles.heading}>
				{title}
			</Text>
			<ScrollView
				horizontal
				style={snapRow}
				contentContainerStyle={styles.row}
				showsHorizontalScrollIndicator={Platform.OS === 'web'}
				decelerationRate="fast"
				snapToInterval={card + GAP}>
				{width
					? items.map((item) => (
							<Pressable
								key={item.id}
								role="button"
								style={[styles.card, snapCard, { width: card }]}
								onPress={() => setOpened(item)}>
								{item.photo_id ? (
									<Image
										source={{ uri: photoUrl(item.photo_id) }}
										style={[styles.photo, items.length === 1 && styles.widePhoto]}
										resizeMode="cover"
										alt=""
									/>
								) : null}
								<Text style={styles.name} numberOfLines={2}>
									{item.title}
								</Text>
								<View style={styles.bottom}>
									{item.kind === 'tour' ? (
										<Text style={styles.date}>
											{period(item.start_date, item.end_date)}
										</Text>
									) : null}
									<Price item={item} />
									{item.kind === 'deal' ? (
										<Text style={styles.until}>
											{period(item.end_date, item.end_date)}까지
										</Text>
									) : null}
								</View>
							</Pressable>
						))
					: null}
			</ScrollView>
			{opened ? (
				<Detail item={opened} chatUrl={chatUrl} onClose={() => setOpened(null)} />
			) : null}
		</View>
	);
}

/** 정가와 할인율, 받을 금액 */
export function Price({ item }: { item: Pick<Promotion, 'list_price' | 'price'> }) {
	const percent = discount(item.list_price, item.price);

	return (
		<>
			{item.list_price ? (
				<View style={styles.priceLine}>
					{percent ? (
						<Text style={styles.percent} aria-label={`${percent}% 할인`}>
							{percent}%
						</Text>
					) : null}
					<Text style={styles.listPrice} aria-label={`정가 ${won(item.list_price)}`}>
						{won(item.list_price)}
					</Text>
				</View>
			) : null}
			<Text style={styles.price}>{won(item.price)}</Text>
		</>
	);
}

function Detail({
	item,
	chatUrl,
	onClose,
}: {
	item: Promotion;
	chatUrl: string | null;
	onClose: () => void;
}) {
	const { bottom } = useSafeAreaInsets();
	const tour = item.kind === 'tour';
	const dates =
		item.start_date === item.end_date
			? dayName(item.start_date)
			: `${dayName(item.start_date)} ~ ${dayName(item.end_date)}`;

	return (
		<Modal transparent visible animationType="fade" onRequestClose={onClose}>
			<View style={styles.backdrop}>
				<Pressable
					style={StyleSheet.absoluteFill}
					aria-hidden
					tabIndex={-1}
					onPress={onClose}
				/>
				<View style={[styles.sheet, { paddingBottom: bottom + 20 }]}>
					<ScrollView style={styles.sheetScroll}>
						{item.photo_id ? (
							<Image
								source={{ uri: photoUrl(item.photo_id) }}
								style={styles.sheetPhoto}
								resizeMode="contain"
								alt={`${item.title} 사진`}
							/>
						) : null}
						<Text role="heading" style={styles.sheetTitle}>
							{item.title}
						</Text>
						<Text style={styles.sheetDate}>
							{tour ? `📅 ${dates}` : `${dayName(item.end_date)}까지`}
						</Text>
						<Price item={item} />
						{item.detail ? (
							<Text selectable style={styles.detail}>
								{item.detail}
							</Text>
						) : null}
					</ScrollView>
					<ChatLink url={chatUrl} />
					<Pressable role="button" style={styles.close} onPress={onClose}>
						<Text style={styles.closeText}>닫기</Text>
					</Pressable>
				</View>
			</View>
		</Modal>
	);
}

// 웹의 ScrollView에는 snapToInterval이 없어서 CSS로 카드에 맞춰 멈춘다.
const web = (css: object) => (Platform.OS === 'web' ? css : {}) as ViewStyle;
const snapRow = web({ scrollSnapType: 'x proximity' });
const snapCard = web({ scrollSnapAlign: 'start' });

const styles = StyleSheet.create({
	section: { marginBottom: 16 },
	heading: { marginBottom: 10, fontSize: 18, fontWeight: '700', color: P.ink },
	row: { gap: GAP, paddingBottom: 6 },
	card: {
		padding: 14,
		gap: 10,
		borderRadius: 16,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	photo: { width: '100%', height: 116, borderRadius: 10, backgroundColor: P.mist },
	widePhoto: { height: 190 },
	bottom: { marginTop: 'auto' },
	name: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: P.ink },
	date: { marginBottom: 4, fontSize: 13, fontWeight: '600', color: P.teal },
	until: { marginTop: 4, fontSize: 12, color: P.muted },
	listPrice: {
		fontSize: 13,
		color: P.muted,
		textDecorationLine: 'line-through',
	},
	priceLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
	percent: { fontSize: 15, fontWeight: '700', color: P.teal },
	price: { fontSize: 17, fontWeight: '700', color: P.ink },
	backdrop: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'flex-end',
		backgroundColor: 'rgba(4,28,42,0.5)',
	},
	sheet: {
		width: '100%',
		maxWidth: 640,
		maxHeight: '85%',
		padding: 24,
		borderTopLeftRadius: 24,
		borderTopRightRadius: 24,
		backgroundColor: '#FFFFFF',
	},
	sheetScroll: { flexGrow: 0, flexShrink: 1 },
	sheetPhoto: {
		width: '100%',
		height: 260,
		marginBottom: 16,
		borderRadius: 14,
		backgroundColor: P.mist,
	},
	sheetTitle: { fontSize: 22, lineHeight: 30, fontWeight: '700', color: P.ink },
	sheetDate: { marginTop: 6, marginBottom: 12, fontSize: 14, fontWeight: '600', color: P.muted },
	detail: { marginTop: 16, marginBottom: 8, fontSize: 15, lineHeight: 24, color: P.ink },
	close: {
		height: 50,
		marginTop: 10,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.ink,
	},
	closeText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
});
