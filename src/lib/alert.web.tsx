import { P } from '@/constants/palette';
import { useSyncExternalStore } from 'react';
import {
	Modal,
	Pressable,
	StyleSheet,
	Text,
	View,
	type AlertButton,
} from 'react-native';

/**
 * react-native-web의 Alert.alert는 아무 일도 하지 않는다.
 * 같은 모양의 함수로 직접 만든 창을 띄운다. 여러 개가 겹치면 차례대로 보여준다.
 */
type Item = { title: string; message?: string; buttons: AlertButton[] };

const NONE: Item[] = [];
let queue: Item[] = NONE;
const listeners = new Set<() => void>();

const change = (next: Item[]) => {
	queue = next;
	listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => void listeners.delete(listener);
};

export const Alert = {
	alert(title: string, message?: string, buttons?: AlertButton[]) {
		change([
			...queue,
			{ title, message, buttons: buttons?.length ? buttons : [{ text: '확인' }] },
		]);
	},
};

export function AlertHost() {
	const item = useSyncExternalStore(
		subscribe,
		() => queue,
		() => NONE,
	)[0];

	if (!item) return null;

	const press = (button?: AlertButton) => {
		change(queue.filter((other) => other !== item));
		button?.onPress?.();
	};

	// Esc: 취소 버튼이 있으면 취소, 버튼이 하나뿐이면 그 버튼을 누른 것으로 본다.
	const dismiss = () => {
		const button =
			item.buttons.find(({ style }) => style === 'cancel') ??
			(item.buttons.length === 1 ? item.buttons[0] : undefined);

		if (button) press(button);
	};

	return (
		<Modal transparent visible onRequestClose={dismiss}>
			<View style={styles.backdrop}>
				<View style={styles.box} role="alertdialog" aria-label={item.title}>
					<Text style={styles.title}>{item.title}</Text>
					{item.message ? (
						<Text style={styles.message}>{item.message}</Text>
					) : null}

					<View style={styles.buttons}>
						{item.buttons.map((button, index) => (
							<Pressable
								key={index}
								role="button"
								style={[
									styles.button,
									button.style === 'cancel' && styles.cancel,
									button.style === 'destructive' && styles.destructive,
								]}
								onPress={() => press(button)}>
								<Text
									style={[
										styles.buttonText,
										button.style === 'cancel' && styles.cancelText,
									]}>
									{button.text ?? '확인'}
								</Text>
							</Pressable>
						))}
					</View>
				</View>
			</View>
		</Modal>
	);
}

const styles = StyleSheet.create({
	backdrop: {
		flex: 1,
		padding: 24,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: 'rgba(7, 59, 76, 0.4)',
	},
	box: {
		width: '100%',
		maxWidth: 360,
		padding: 24,
		borderRadius: 20,
		backgroundColor: '#FFFFFF',
	},
	title: {
		fontSize: 18,
		fontWeight: '700',
		color: P.ink,
		textAlign: 'center',
	},
	message: {
		marginTop: 10,
		fontSize: 15,
		lineHeight: 22,
		fontWeight: '400',
		color: P.muted,
		textAlign: 'center',
	},
	buttons: {
		flexDirection: 'row',
		gap: 8,
		marginTop: 20,
	},
	button: {
		flex: 1,
		minHeight: 48,
		paddingHorizontal: 12,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	cancel: {
		backgroundColor: P.tint,
	},
	destructive: {
		backgroundColor: '#D94343',
	},
	buttonText: {
		fontSize: 15,
		fontWeight: '700',
		color: '#FFFFFF',
		textAlign: 'center',
	},
	cancelText: {
		color: P.ink,
	},
});
