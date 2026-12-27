import { P } from '@/constants/palette';
import { readTime } from '@/lib/time';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

/** 대충 적어도 24시간 표기로 바꿔 주는 시각 입력칸. 저장할 때는 timeToSave로 읽는다. */
export function TimeField({
	label,
	value,
	onChange,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
}) {
	const read = value.trim() ? readTime(value) : null;
	const time = read && 'time' in read ? read.time : null;

	return (
		<View style={styles.field}>
			<Text style={styles.label}>{label}</Text>
			<TextInput
				aria-label={label}
				style={styles.input}
				value={value}
				onChangeText={onChange}
				onBlur={() => time && onChange(time)}
				placeholder="예: 1750, 5시, 오전 9시"
				placeholderTextColor={P.placeholder}
				maxLength={12}
			/>
			{read && 'ask' in read ? (
				<View style={styles.choices}>
					{read.ask.map((choice, index) => (
						<Pressable
							key={choice}
							role="button"
							style={styles.choice}
							onPress={() => onChange(choice)}>
							<Text style={styles.choiceText}>
								{index ? '저녁' : '아침'} {choice}
							</Text>
						</Pressable>
					))}
				</View>
			) : (
				// 칸을 벗어날 때 아래 버튼이 움직이지 않도록 늘 한 줄을 차지한다.
				<Text style={styles.hint}>
					{!value.trim()
						? ' '
						: !time
							? '17:50처럼 적어 주세요'
							: time === value
								? ' '
								: `저장될 시각 ${time}`}
				</Text>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	field: { marginTop: 12 },
	label: { marginBottom: 6, fontSize: 13, fontWeight: '600', color: P.muted },
	input: {
		width: '100%',
		height: 48,
		paddingHorizontal: 12,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
		fontSize: 16,
		color: P.ink,
	},
	hint: { marginTop: 6, fontSize: 13, lineHeight: 18, fontWeight: '600', color: P.teal },
	choices: { flexDirection: 'row', gap: 8, marginTop: 8 },
	choice: {
		flex: 1,
		minHeight: 44,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	choiceText: { fontSize: 14, fontWeight: '700', color: P.ink },
});
