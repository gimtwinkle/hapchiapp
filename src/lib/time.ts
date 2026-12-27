/**
 * 대충 적은 시각을 24시간 표기로 읽는다.
 * time: 읽은 시각, ask: 아침인지 저녁인지 물어봐야 하는 두 시각, null: 읽을 수 없음
 *
 * 오전·오후를 적지 않았으면 1~6시는 오후, 10~12시는 적은 그대로로 보고 7~9시는 묻는다.
 * 08:00이나 0800처럼 0으로 시작하면 이미 24시간 표기다.
 */
export type ReadTime = { time: string } | { ask: [string, string] } | null;

const two = (n: number) => String(n).padStart(2, '0');

export function readTime(input: string): ReadTime {
	const text = input.toLowerCase().replace(/\s/g, '').replace(/[：.]/g, ':');
	const morning = /오전|아침|새벽|am/.test(text);
	const evening = /오후|저녁|낮|밤|pm/.test(text);
	if (morning && evening) return null;

	const rest = text.replace(/오전|아침|새벽|오후|저녁|낮|밤|am|pm/g, '');
	const found =
		/^(\d{1,2})(?:시|:)?$/.exec(rest) ??
		/^(\d{1,2}):(\d{2})$/.exec(rest) ??
		/^(\d{1,2})시(\d{1,2})분?$/.exec(rest) ??
		/^(\d{1,2})시(반)$/.exec(rest) ??
		/^(\d{1,2})(\d{2})$/.exec(rest);
	if (!found) return null;

	let hour = Number(found[1]);
	const minute = found[2] === '반' ? 30 : Number(found[2] ?? 0);
	if (hour > 23 || minute > 59) return null;

	const at = (h: number) => `${two(h)}:${two(minute)}`;
	if (morning || evening) {
		if (hour === 12) hour = morning || text.includes('밤') ? 0 : 12;
		else if (evening && hour > 0 && hour < 12) hour += 12;
		return { time: at(hour) };
	}

	if (found[1].startsWith('0') || hour >= 10) return { time: at(hour) };
	return hour <= 6 ? { time: at(hour + 12) } : { ask: [at(hour), at(hour + 12)] };
}

/** 저장할 시각. 비어 있으면 "", 다시 적어야 하면 이유를 던진다. */
export function timeToSave(input: string): string {
	if (!input.trim()) return '';
	const read = readTime(input);
	if (!read) throw new Error('시각을 읽을 수 없어요. 17:50처럼 적어 주세요.');
	if ('ask' in read) throw new Error('아침인지 저녁인지 골라 주세요.');
	return read.time;
}
