import { InstallSheet } from '@/components/install-sheet';
import { P } from '@/constants/palette';
import { useBrand } from '@/lib/brand';
import { useIsApp } from '@/lib/install';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/**
 * 웹 브라우저로 보고 있을 때만 나오는 설치 카드. 누르면 기기에 맞는 안내가 열린다.
 * 단체가 있으면 그 이름과 아이콘으로 설치되는 화면(/o/<code>)으로 보낸다. here: 지금이 그 화면
 */
export function InstallCard({
	here = false,
	open: openFirst = false,
}: {
	here?: boolean;
	/** 처음부터 안내를 열어 둔다 */
	open?: boolean;
}) {
	const brand = useBrand();
	const isApp = useIsApp();
	const [open, setOpen] = useState(openFirst);
	const close = useCallback(() => setOpen(false), []);

	if (isApp) return null;

	const start = () => {
		// 브라우저가 단체의 이름과 아이콘을 읽도록 페이지를 새로 연다
		if (brand && !here) window.location.assign(`/o/${brand.code}?install=1`);
		else setOpen(true);
	};

	return (
		<View style={styles.card}>
			<Text style={styles.title}>📲 앱으로 설치하기</Text>
			<Text style={styles.text}>
				{brand
					? `${brand.name} 아이콘을 홈 화면에 추가해요.`
					: '홈 화면에서 앱처럼 바로 열 수 있어요.'}
			</Text>

			<Pressable role="button" style={styles.button} onPress={start}>
				<Text style={styles.buttonText}>설치하기</Text>
			</Pressable>

			{open ? <InstallSheet branded={here} onClose={close} /> : null}
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 14,
		padding: 18,
		marginBottom: 12,
		borderWidth: 1,
		borderColor: P.line,
	},
	title: {
		fontSize: 16,
		fontWeight: '600',
		color: P.ink,
	},
	text: {
		marginTop: 6,
		fontSize: 14,
		lineHeight: 21,
		fontWeight: '400',
		color: P.muted,
	},
	button: {
		height: 44,
		marginTop: 12,
		borderRadius: 12,
		backgroundColor: P.teal,
		alignItems: 'center',
		justifyContent: 'center',
	},
	buttonText: {
		color: '#FFFFFF',
		fontSize: 14,
		fontWeight: '700',
	},
});
