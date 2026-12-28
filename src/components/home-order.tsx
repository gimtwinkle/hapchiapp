import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, messageOf } from '@/lib/api';
import { DEFAULT_ORDER, SECTIONS, type Section } from '@/lib/homeOrder';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
	Gesture,
	GestureDetector,
	GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
	useAnimatedStyle,
	useSharedValue,
	withTiming,
} from 'react-native-reanimated';

const HEIGHT = 56;
/** 한 줄의 높이와 줄 사이 */
const STEP = HEIGHT + 8;

/** 학생 홈의 영역을 끌어서 순서를 바꾼다. 긴 영역도 쉽게 옮기도록 이름만 한 줄씩 보여준다. */
export function HomeOrder({
	order: first,
	onSaved,
	onClose,
	onHold,
}: {
	order: Section[];
	onSaved: (order: Section[]) => void;
	onClose: () => void;
	/** 줄을 잡고 있는 동안 true. 그동안 화면이 같이 스크롤되지 않게 한다. */
	onHold: (holding: boolean) => void;
}) {
	const [order, setOrder] = useState(first);
	const [busy, setBusy] = useState(false);

	const move = (name: Section, to: number) =>
		setOrder((now) => {
			if (now[to] === name || to < 0 || to >= now.length) return now;
			const next = now.filter((other) => other !== name);
			next.splice(to, 0, name);
			return next;
		});

	const save = async () => {
		setBusy(true);
		try {
			await api('/student/home-order', { method: 'PUT', body: { order } });
			onSaved(order);
		} catch (error) {
			Alert.alert('저장 실패', messageOf(error));
			setBusy(false);
		}
	};

	return (
		<GestureHandlerRootView style={styles.box}>
			<Text role="heading" style={styles.title}>
				홈 화면 순서 바꾸기
			</Text>
			<Text style={styles.help}>
				끌어서 원하는 자리에 놓아 주세요. 내용이 없는 영역은 홈에 보이지 않아요.
			</Text>

			<View style={{ height: first.length * STEP }}>
				{/* 끄는 중에 요소의 순서가 바뀌면 손을 놓친 것으로 되므로 그리는 순서는 그대로 두고 자리만 옮긴다. */}
				{first.map((name) => (
					<Row
						key={name}
						name={name}
						index={order.indexOf(name)}
						count={order.length}
						onMove={move}
						onHold={onHold}
					/>
				))}
			</View>

			<View style={styles.buttons}>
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
			<Pressable
				role="button"
				style={styles.reset}
				onPress={() => setOrder(DEFAULT_ORDER)}>
				<Text style={styles.resetText}>기본 순서로 되돌리기</Text>
			</Pressable>
		</GestureHandlerRootView>
	);
}

function Row({
	name,
	index,
	count,
	onMove,
	onHold,
}: {
	name: Section;
	index: number;
	count: number;
	onMove: (name: Section, to: number) => void;
	onHold: (holding: boolean) => void;
}) {
	const y = useSharedValue(index * STEP);
	const [held, setHeld] = useState(false);
	const start = useRef(0);

	// 잡고 있지 않은 줄은 새 자리로 미끄러진다. 놓은 줄도 여기서 제자리를 찾는다.
	useEffect(() => {
		if (!held) y.value = withTiming(index * STEP, { duration: 160 });
	}, [held, index, y]);

	const pan = Gesture.Pan()
		.runOnJS(true)
		.onBegin(() => onHold(true))
		.onStart(() => {
			start.current = index * STEP;
			setHeld(true);
		})
		.onUpdate(({ translationY }) => {
			const top = Math.min(
				Math.max(start.current + translationY, 0),
				(count - 1) * STEP,
			);
			y.value = top;
			onMove(name, Math.round(top / STEP));
		})
		.onFinalize(() => {
			setHeld(false);
			onHold(false);
		});

	const place = useAnimatedStyle(() => ({
		transform: [{ translateY: y.value }],
	}));

	const arrow = (label: string, text: string, to: number) => {
		const off = to < 0 || to >= count;
		return (
			<Pressable
				role="button"
				aria-label={`${SECTIONS[name]} ${label}`}
				style={[styles.arrow, off && styles.off]}
				disabled={off}
				onPress={() => onMove(name, to)}>
				<Text style={styles.arrowText}>{text}</Text>
			</Pressable>
		);
	};

	return (
		<Animated.View style={[styles.row, held && styles.held, place]}>
			<GestureDetector gesture={pan}>
				<View style={styles.grip} collapsable={false}>
					<Text style={styles.gripIcon} aria-hidden>
						☰
					</Text>
					<Text style={styles.name} numberOfLines={1}>
						{SECTIONS[name]}
					</Text>
				</View>
			</GestureDetector>
			{arrow('위로', '↑', index - 1)}
			{arrow('아래로', '↓', index + 1)}
		</Animated.View>
	);
}

const styles = StyleSheet.create({
	box: { flex: 0 },
	title: { fontSize: 20, fontWeight: '700', color: P.ink },
	help: {
		marginTop: 6,
		marginBottom: 16,
		fontSize: 14,
		lineHeight: 21,
		color: P.muted,
	},
	row: {
		position: 'absolute',
		top: 0,
		left: 0,
		right: 0,
		height: HEIGHT,
		flexDirection: 'row',
		alignItems: 'center',
		paddingRight: 6,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	held: {
		zIndex: 1,
		borderColor: P.teal,
		boxShadow: '0 6px 16px rgba(7,46,66,0.18)',
	},
	grip: {
		flex: 1,
		height: '100%',
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
		paddingLeft: 16,
	},
	gripIcon: { fontSize: 18, color: P.muted },
	name: { flex: 1, fontSize: 15, fontWeight: '700', color: P.ink },
	arrow: {
		width: 44,
		height: 44,
		alignItems: 'center',
		justifyContent: 'center',
	},
	off: { opacity: 0.25 },
	arrowText: { fontSize: 18, fontWeight: '700', color: P.teal },
	buttons: { flexDirection: 'row', gap: 10, marginTop: 8 },
	button: {
		flex: 1,
		height: 50,
		borderRadius: 14,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	quiet: { backgroundColor: P.tint },
	busy: { opacity: 0.5 },
	buttonText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
	quietText: { color: P.ink },
	reset: { height: 48, alignItems: 'center', justifyContent: 'center' },
	resetText: { fontSize: 14, fontWeight: '600', color: P.muted },
});
