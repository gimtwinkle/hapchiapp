/** 웹 전용 날짜 입력. @react-native-community/datetimepicker는 웹을 지원하지 않는다. */
export function WebDateInput({
	value,
	min,
	onChange,
}: {
	/** YYYY-MM-DD, 아직 고르지 않았으면 빈 문자열 */
	value: string;
	min: string;
	onChange: (value: string) => void;
}) {
	return (
		<input
			type="date"
			aria-label="수업 날짜"
			value={value}
			min={min}
			onChange={(event) => onChange(event.target.value)}
			style={{
				boxSizing: 'border-box',
				width: '100%',
				minWidth: 0,
				height: 54,
				padding: '0 16px',
				border: '1px solid #D7EEF7',
				borderRadius: 18,
				backgroundColor: '#FFFFFF',
				color: '#31515C',
				fontFamily: 'inherit',
				fontSize: 16,
				fontWeight: 800,
			}}
		/>
	);
}
