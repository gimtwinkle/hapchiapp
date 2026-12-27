import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, messageOf } from '@/lib/api';
import { dateTime, requestWhen, won, type RequestRow } from '@/lib/request';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** 선생님 홈의 진행 중인 신청. 서버의 /teacher/home과 같다. */
export type Progress = RequestRow & {
	pool_id: string;
	/** 풀장 입장료. 정하지 않았으면 null */
	fee: number | null;
};

const nameOf = (row: Progress) => row.other_name ?? '이름 없음';

/** 같은 날짜, 시각, 풀장끼리 묶는다. 풀장은 이 묶음마다 한 번 예약한다. */
function groupsOf(rows: Progress[]) {
	const groups = new Map<string, Progress[]>();
	for (const row of rows) {
		const key = [
			row.requested_date,
			row.requested_start_time,
			row.requested_end_time,
			row.pool_id,
		].join('|');
		groups.set(key, [...(groups.get(key) ?? []), row]);
	}
	return [...groups];
}

/** 여러 명을 골라 한 번에 입금 확인(paid)하거나 풀장 예약을 마친다(confirmed). */
export function StepList({
	rows,
	to,
	onDone,
}: {
	rows: Progress[];
	to: 'paid' | 'confirmed';
	onDone: () => Promise<unknown>;
}) {
	const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
	const [busy, setBusy] = useState(false);

	// 그 사이 목록에서 빠진 신청은 세지 않는다.
	const chosen = rows.filter(({ id }) => checked.has(id));
	const action = to === 'paid' ? '입금 확인' : '풀장 예약 완료';

	const save = async () => {
		setBusy(true);
		try {
			const { done } = await api<{ done: number }>('/teacher/request-stages', {
				body: { to, ids: chosen.map(({ id }) => id) },
			});
			setChecked(new Set());
			if (done < chosen.length) {
				Alert.alert(
					`${done}명만 처리했어요`,
					'나머지는 그 사이 바뀐 신청이에요. 목록을 다시 확인해 주세요.',
				);
			}
		} catch (error) {
			Alert.alert('처리 실패', messageOf(error));
		}
		await onDone();
		setBusy(false);
	};

	const ask = () => {
		const names = chosen.map(nameOf).join(', ');
		const unknown = chosen.filter(({ fee }) => fee === null).length;
		const total = chosen.reduce((sum, { fee }) => sum + (fee ?? 0), 0);
		Alert.alert(
			to === 'paid'
				? `${chosen.length}명의 입금을 확인했나요?`
				: `${chosen.length}명의 풀장 예약을 마쳤나요?`,
			to === 'paid'
				? `${names}\n합계 ${won(total)}${unknown ? ` (금액 미정 ${unknown}명 제외)` : ''}`
				: `${names}\n수업이 확정되고 학생에게 알림이 가요.`,
			[
				{ text: '아니요', style: 'cancel' },
				{ text: action, onPress: () => void save() },
			],
		);
	};

	/** 모두 골라져 있으면 풀고, 아니면 모두 고른다. */
	const toggle = (ids: string[]) => {
		const next = new Set(checked);
		const all = ids.every((id) => next.has(id));
		for (const id of ids) {
			if (all) next.delete(id);
			else next.add(id);
		}
		setChecked(next);
	};

	const box = (label: string, ids: string[], text?: string) => {
		const count = ids.filter((id) => checked.has(id)).length;
		const state = count === ids.length ? true : count ? 'mixed' : false;
		return (
			<Pressable
				role="checkbox"
				aria-label={label}
				aria-checked={state}
				style={styles.check}
				disabled={busy}
				onPress={() => toggle(ids)}>
				<View style={[styles.square, !!state && styles.squareOn]}>
					<Text style={styles.mark}>
						{state === true ? '✓' : state === 'mixed' ? '–' : ''}
					</Text>
				</View>
				{text ? <Text style={styles.all}>{text}</Text> : null}
			</Pressable>
		);
	};

	const line = (row: Progress) => (
		<View key={row.id} style={styles.row}>
			{box(`${nameOf(row)} ${requestWhen(row)} 선택`, [row.id])}
			<Pressable
				role="link"
				aria-label={`${nameOf(row)} 신청 내용`}
				style={styles.body}
				onPress={() => router.push(`/request?id=${row.id}&as=teacher`)}>
				<View style={styles.grow}>
					<View style={styles.line}>
						<Text style={styles.name}>{nameOf(row)}</Text>
						{to === 'paid' ? (
							<Text style={styles.fee}>
								{row.fee === null ? '금액 미정' : won(row.fee)}
							</Text>
						) : null}
					</View>
					{to === 'paid' ? (
						<>
							{row.sent_at ? (
								<Text style={styles.text}>
									{dateTime(row.sent_at)}에 입금했다고 알림
								</Text>
							) : null}
							<Text style={styles.text}>
								{requestWhen(row)} · {row.pool_name}
							</Text>
						</>
					) : null}
					{row.memos ? <Text style={styles.text}>💬 {row.memos}</Text> : null}
				</View>
				<Text style={styles.arrow}>›</Text>
			</Pressable>
		</View>
	);

	return (
		<View>
			{rows.length > 1
				? box(
						`${action} 모두 선택`,
						rows.map(({ id }) => id),
						'모두 선택',
					)
				: null}

			{to === 'paid'
				? rows.map(line)
				: groupsOf(rows).map(([key, group]) => (
						<View key={key} style={styles.group}>
							<View style={styles.groupHead}>
								{box(
									`${requestWhen(group[0])} ${group[0].pool_name} 모두 선택`,
									group.map(({ id }) => id),
								)}
								<View style={styles.grow}>
									<Text style={styles.name}>{requestWhen(group[0])}</Text>
									<Text style={styles.text}>{group[0].pool_name}</Text>
								</View>
								<Text style={styles.count}>{group.length}명</Text>
							</View>
							{group.map(line)}
						</View>
					))}

			<Pressable
				role="button"
				style={[styles.button, (!chosen.length || busy) && styles.off]}
				disabled={!chosen.length || busy}
				onPress={ask}>
				<Text style={styles.buttonText}>
					{busy
						? '처리 중...'
						: chosen.length
							? `${chosen.length}명 ${action}`
							: `${action}할 학생을 선택해 주세요`}
				</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	grow: { flex: 1, minWidth: 0 },
	check: { minWidth: 44, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
	square: {
		width: 24,
		height: 24,
		borderRadius: 7,
		borderWidth: 2,
		borderColor: P.placeholder,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: '#FFFFFF',
	},
	squareOn: { borderColor: P.teal, backgroundColor: P.teal },
	mark: { fontSize: 14, lineHeight: 18, fontWeight: '800', color: '#FFFFFF' },
	all: { fontSize: 14, fontWeight: '600', color: P.ink },
	row: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderColor: P.line },
	body: {
		flex: 1,
		minWidth: 0,
		minHeight: 48,
		paddingVertical: 10,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
	},
	line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
	name: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: P.ink },
	fee: { fontSize: 15, fontWeight: '700', color: P.teal },
	text: { marginTop: 3, fontSize: 13, lineHeight: 18, color: P.muted },
	arrow: { fontSize: 20, color: P.teal },
	group: {
		paddingHorizontal: 12,
		marginTop: 8,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		overflow: 'hidden',
	},
	groupHead: { minHeight: 60, flexDirection: 'row', alignItems: 'center' },
	count: { fontSize: 16, fontWeight: '800', color: P.teal },
	button: {
		minHeight: 48,
		marginTop: 10,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	off: { opacity: 0.45 },
	buttonText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
});
