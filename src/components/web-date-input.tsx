import { P } from '@/constants/palette';
/** 웹 전용 날짜 입력. @react-native-community/datetimepicker는 웹을 지원하지 않는다. */
export function WebDateInput({
	value,
	min,
	label = '수업 날짜',
	onChange,
}: {
	/** YYYY-MM-DD, 아직 고르지 않았으면 빈 문자열 */
	value: string;
	min?: string;
	label?: string;
	onChange: (value: string) => void;
}) {
	return (
		<input
			type="date"
			aria-label={label}
			value={value}
			min={min}
			onChange={(event) => onChange(event.target.value)}
			style={{
				boxSizing: 'border-box',
				width: '100%',
				minWidth: 0,
				height: 54,
				padding: '0 16px',
				border: `1px solid ${P.line}`,
				borderRadius: 18,
				backgroundColor: '#FFFFFF',
				color: P.ink,
				fontFamily: 'inherit',
				fontSize: 16,
				fontWeight: 800,
			}}
		/>
	);
}
