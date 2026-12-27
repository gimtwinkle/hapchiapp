import { InstallCard } from '@/components/install-card';
import { OceanShell } from '@/components/ocean';
import { P } from '@/constants/palette';
import { api, getMe, hasNoProfile, homeOf, messageOf } from '@/lib/api';
import { setBrand, type Brand } from '@/lib/brand';
import { runsAsApp } from '@/lib/install';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Pressable,
	StyleSheet,
	Text,
	View,
} from 'react-native';

export const generateStaticParams = () => [];

/**
 * 단체 앱을 설치하는 화면이자, 설치한 단체 앱이 처음 여는 화면.
 * 브라우저가 읽는 이름과 아이콘은 서버가 HTML에 넣는다 (server/brand.ts).
 */
export default function OrganizationScreen() {
	const { code } = useLocalSearchParams<{ code: string }>();
	const [brand, setShown] = useState<Brand | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		// 미리 만든 HTML에는 코드가 없어 [code] 그대로다. 실제 값이 오면 다시 실행된다.
		if (!code || code === '[code]') return;
		let active = true;

		const open = async () => {
			// 설치한 앱으로 열었고 이미 로그인했으면 바로 홈으로
			if (runsAsApp()) {
				const home = await getMe().then(homeOf, (e) =>
					hasNoProfile(e) ? ('/auth/welcome' as const) : null,
				);

				if (!active) return;
				if (home) {
					router.replace(home);
					return;
				}
			}

			const found = await api<Brand>(`/brand/${encodeURIComponent(code)}`);
			if (!active) return;
			setBrand(found);
			setShown(found);
		};

		open().catch((e) => active && setError(messageOf(e)));

		return () => {
			active = false;
		};
	}, [code]);

	if (!brand) {
		return (
			<View style={styles.center}>
				{error ? (
					<>
						<Text style={styles.text}>{error}</Text>
						<Pressable
							role="button"
							style={styles.link}
							onPress={() => router.replace('/')}>
							<Text style={styles.linkText}>처음으로</Text>
						</Pressable>
					</>
				) : (
					<ActivityIndicator color={P.teal} />
				)}
			</View>
		);
	}

	return (
		<OceanShell title={brand.name} subtitle="앱을 설치하고 함께 다이빙해요.">
			<InstallCard
				here
				open={new URLSearchParams(window.location.search).has('install')}
			/>

			<Pressable
				role="button"
				style={styles.button}
				onPress={() => router.push('/')}>
				<Text style={styles.buttonText}>시작하기</Text>
			</Pressable>
		</OceanShell>
	);
}

const styles = StyleSheet.create({
	center: {
		flex: 1,
		padding: 24,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.mist,
	},
	text: {
		fontSize: 15,
		color: P.muted,
	},
	link: {
		padding: 16,
	},
	linkText: {
		fontSize: 15,
		fontWeight: '600',
		color: P.teal,
	},
	button: {
		height: 52,
		borderRadius: 14,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.ink,
	},
	buttonText: {
		fontSize: 16,
		fontWeight: '700',
		color: '#FFFFFF',
	},
});
