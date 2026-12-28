import { API_ROOT } from '@/lib/api';

/** 선생님이 등록해서 학생 홈에 보이는 것 */
export type Promotion = {
	id: string;
	/** deal: 할인 특가 상품, tour: 투어 공지 */
	kind: 'deal' | 'tour';
	/** 상품 이름 또는 투어로 가는 곳 */
	title: string;
	detail: string | null;
	/** 정가. 투어에는 없다 */
	list_price: number | null;
	/** 할인가 또는 투어 가격 */
	price: number;
	/** 특가는 노출 기간, 투어는 여행 기간 */
	start_date: string;
	end_date: string;
	/** 상품이나 투어 사진. 없으면 null */
	photo_id: string | null;
};

export const photoUrl = (photoId: string) =>
	`${API_ROOT()}/api/promotion-photos/${photoId}`;

/** 할인율(%). 부풀려 보이지 않도록 소수점은 버린다. */
export const discount = (list: number | null, price: number | null) =>
	list && price && price < list ? Math.floor(((list - price) * 100) / list) : 0;

const monthDay = (date: string) => {
	const [, month, day] = date.split('-').map(Number);
	return { month, day };
};

/** 1월 3일 / 1월 3일~5일 / 1월 30일~2월 2일 */
export function period(start: string, end: string) {
	const from = monthDay(start);
	const to = monthDay(end);
	const first = `${from.month}월 ${from.day}일`;
	if (start === end) return first;
	return start.slice(0, 7) === end.slice(0, 7)
		? `${first}~${to.day}일`
		: `${first}~${to.month}월 ${to.day}일`;
}
