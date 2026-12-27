import { P } from '@/constants/palette';
import { StyleSheet, TextInput } from 'react-native';

/** 금액 입력칸. 비우면 null(정하지 않음)이다. */
export function MoneyInput({
	label,
	value,
	onChange,
	placeholder = '원',
}: {
	label: string;
	value: number | null;
	onChange: (value: number | null) => void;
	placeholder?: string;
}) {
	return (
		<TextInput
			aria-label={label}
			style={styles.input}
			placeholder={placeholder}
			placeholderTextColor={P.placeholder}
			inputMode="numeric"
			maxLength={10}
			value={value === null ? '' : value.toLocaleString('ko-KR')}
			onChangeText={(text) => {
				const digits = text.replace(/\D/g, '');
				onChange(digits ? Number(digits) : null);
			}}
		/>
	);
}

const styles = StyleSheet.create({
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
});
