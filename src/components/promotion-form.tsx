import { MoneyInput } from '@/components/money-input';
import { WebDateInput } from '@/components/web-date-input';
import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, messageOf } from '@/lib/api';
import { pickPhoto } from '@/lib/pickIcon';
import { discount, photoUrl, type Promotion } from '@/lib/promotion';
import { won } from '@/lib/request';
import { useState, type ReactNode } from 'react';
import {
	Image,
	Platform,
	Pressable,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

/** 이번 주 일요일 */
function endOfWeek(today: string) {
	const day = new Date(`${today}T00:00:00Z`);
	day.setUTCDate(day.getUTCDate() + ((7 - day.getUTCDay()) % 7));
	return day.toISOString().slice(0, 10);
}

/** 특가 상품이나 투어 공지를 등록하거나 고친다. */
export function PromotionForm({
	kind,
	today,
	item,
	onSaved,
	onClose,
}: {
	kind: Promotion['kind'];
	today: string;
	/** 고칠 것. 없으면 새로 등록한다 */
	item?: Promotion;
	onSaved: () => Promise<void>;
	onClose: () => void;
}) {
	const deal = kind === 'deal';
	const [title, setTitle] = useState(item?.title ?? '');
	const [listPrice, setListPrice] = useState(item?.list_price ?? null);
	const [price, setPrice] = useState(item?.price ?? null);
	// 특가는 이번 주 동안 보이는 것이 기본이다.
	const [start, setStart] = useState(item?.start_date ?? (deal ? today : ''));
	const [end, setEnd] = useState(
		item?.end_date ?? (deal ? endOfWeek(today) : ''),
	);
	const [detail, setDetail] = useState(item?.detail ?? '');
	/** 새로 고른 사진(base64). undefined: 그대로, null: 지우기 */
	const [photo, setPhoto] = useState<string | null>();
	const [busy, setBusy] = useState(false);

	const percent = discount(listPrice, price);

	const shown =
		photo === undefined
			? item?.photo_id && photoUrl(item.photo_id)
			: photo && `data:image/jpeg;base64,${photo}`;

	const choose = async () => {
		try {
			const picked = await pickPhoto(700_000);
			if (picked) setPhoto(picked);
		} catch (error) {
			Alert.alert('사진 확인', messageOf(error));
		}
	};

	const save = async () => {
		const missing = !title.trim()
			? deal
				? '상품 이름을 적어 주세요.'
				: '가는 곳을 적어 주세요.'
			: deal && !listPrice
				? '정가를 적어 주세요.'
				: !price
					? deal
						? '할인가를 적어 주세요.'
						: '가격을 적어 주세요.'
					: !start || !end
						? '날짜를 골라 주세요.'
						: null;
		if (missing) {
			Alert.alert('입력 확인', missing);
			return;
		}

		setBusy(true);
		try {
			await api(
				item ? `/teacher/promotions/${item.id}` : '/teacher/promotions',
				{
					method: item ? 'PUT' : 'POST',
					body: { kind, title, detail, listPrice, price, startDate: start, endDate: end, photo },
				},
			);
			await onSaved();
			onClose();
		} catch (error) {
			Alert.alert('저장 실패', messageOf(error));
			setBusy(false);
		}
	};

	const date = (label: string, value: string, onChange: (value: string) => void, min?: string) => (
		<Field label={label}>
			{Platform.OS === 'web' ? (
				<WebDateInput label={label} value={value} min={min} onChange={onChange} />
			) : (
				<TextInput
					aria-label={label}
					style={styles.input}
					value={value}
					onChangeText={onChange}
					placeholder="2027-01-09"
					placeholderTextColor={P.placeholder}
					maxLength={10}
				/>
			)}
		</Field>
	);

	return (
		<View style={styles.card}>
			<Text style={styles.title}>
				{deal ? '특가 상품' : '투어 공지'} {item ? '수정' : '등록'}
			</Text>

			<Field label={deal ? '상품 이름' : '가는 곳'}>
				<TextInput
					aria-label={deal ? '상품 이름' : '가는 곳'}
					style={styles.input}
					value={title}
					onChangeText={setTitle}
					placeholder={deal ? '예: 카본 롱핀' : '예: 필리핀 보홀'}
					placeholderTextColor={P.placeholder}
					maxLength={60}
				/>
			</Field>

			<Field label={deal ? '상품 사진 (선택)' : '투어 사진 (선택)'}>
				{shown ? (
					<Image
						source={{ uri: shown }}
						style={styles.photo}
						resizeMode="contain"
						alt="고른 사진 미리보기"
					/>
				) : null}
				{Platform.OS === 'web' ? (
					<View style={styles.photoButtons}>
						<Pressable
							role="button"
							style={styles.photoButton}
							disabled={busy}
							onPress={() => void choose()}>
							<Text style={styles.photoText}>
								{shown ? '사진 바꾸기' : '📷 사진 고르기'}
							</Text>
						</Pressable>
						{shown ? (
							<Pressable
								role="button"
								style={styles.photoButton}
								disabled={busy}
								onPress={() => setPhoto(null)}>
								<Text style={[styles.photoText, styles.warning]}>사진 지우기</Text>
							</Pressable>
						) : null}
					</View>
				) : (
					<Text style={styles.help}>사진은 웹에서 열면 올릴 수 있어요.</Text>
				)}
			</Field>

			<View style={styles.row}>
				{deal ? (
					<Field label="정가">
						<MoneyInput label="정가" value={listPrice} onChange={setListPrice} />
					</Field>
				) : null}
				<Field label={deal ? '할인가' : '가격'}>
					<MoneyInput
						label={deal ? '할인가' : '가격'}
						value={price}
						onChange={setPrice}
					/>
				</Field>
			</View>
			{deal && listPrice && price ? (
				<Text style={[styles.percent, price >= listPrice && styles.warning]}>
					{price >= listPrice
						? '할인가가 정가보다 작아야 해요.'
						: `할인율 ${percent}% · ${won(listPrice - price)} 할인`}
				</Text>
			) : null}

			<View style={styles.row}>
				{date(deal ? '노출 시작' : '출발', start, (value) => {
					setStart(value);
					if (end < value) setEnd(value);
				})}
				{date(deal ? '노출 종료' : '도착', end, setEnd, start || undefined)}
			</View>
			<Text style={styles.help}>
				{deal
					? '종료일까지 학생 홈에 보여요. 그 전에도 언제든 내릴 수 있어요.'
					: '도착하는 날까지 학생 홈에 보여요. 그 전에도 언제든 내릴 수 있어요.'}
			</Text>

			<Field label={deal ? '설명 (선택)' : '상세 내용 (선택)'}>
				<TextInput
					aria-label={deal ? '설명' : '상세 내용'}
					style={[styles.input, styles.long]}
					value={detail}
					onChangeText={setDetail}
					multiline
					placeholder={
						deal
							? '색상, 사이즈, 주문 방법 등'
							: '일정, 숙소, 포함과 불포함 내용, 신청 방법 등'
					}
					placeholderTextColor={P.placeholder}
					maxLength={2000}
				/>
			</Field>

			<View style={styles.row}>
				<Pressable
					role="button"
					style={[styles.button, styles.quiet]}
					disabled={busy}
					onPress={onClose}>
					<Text style={[styles.buttonText, styles.quietText]}>취소</Text>
				</Pressable>
				<Pressable
					role="button"
					style={[styles.button, busy && styles.busy]}
					disabled={busy}
					onPress={() => void save()}>
					<Text style={styles.buttonText}>{busy ? '저장 중...' : '저장'}</Text>
				</Pressable>
			</View>
		</View>
	);
}

function Field({ label, children }: { label: string; children: ReactNode }) {
	return (
		<View style={styles.field}>
			<Text style={styles.label}>{label}</Text>
			{children}
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		padding: 16,
		marginBottom: 12,
		borderRadius: 16,
		borderWidth: 1,
		borderColor: P.teal,
		backgroundColor: '#FFFFFF',
	},
	title: { fontSize: 16, fontWeight: '700', color: P.ink },
	row: { flexDirection: 'row', gap: 10 },
	field: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, marginTop: 12 },
	label: { marginBottom: 6, fontSize: 13, fontWeight: '600', color: P.muted },
	input: {
		width: '100%',
		height: 48,
		paddingHorizontal: 12,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: P.mist,
		fontSize: 16,
		color: P.ink,
	},
	photo: {
		width: '100%',
		height: 200,
		marginBottom: 8,
		borderRadius: 12,
		backgroundColor: P.mist,
	},
	photoButtons: { flexDirection: 'row', gap: 10 },
	photoButton: {
		flex: 1,
		height: 48,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	photoText: { fontSize: 14, fontWeight: '700', color: P.ink },
	long: { height: 140, paddingVertical: 12, textAlignVertical: 'top' },
	percent: { marginTop: 10, fontSize: 15, fontWeight: '700', color: P.teal },
	warning: { color: '#B42318' },
	help: { marginTop: 8, fontSize: 13, lineHeight: 19, color: P.muted },
	button: {
		flex: 1,
		height: 48,
		marginTop: 14,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	quiet: { backgroundColor: P.tint },
	busy: { opacity: 0.5 },
	buttonText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
	quietText: { color: P.ink },
});
