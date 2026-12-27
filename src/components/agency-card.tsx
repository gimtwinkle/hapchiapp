import { CredentialFields } from '@/components/credential-fields';
import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, getMe, messageOf, type Me } from '@/lib/api';
import {
	missingCredential,
	splitCredentials,
	type Credential,
} from '@/lib/credentials';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** 개인정보 수정: 승인받은 강사가 자기 협회를 보고 다른 협회를 더 신청한다. */
export function AgencyCard() {
	const [me, setMe] = useState<Me | null>(null);
	const [adding, setAdding] = useState<Credential[] | null>(null);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		getMe()
			.then(setMe)
			.catch(() => {});
	}, []);

	if (!me || me.role !== 'teacher' || me.teacher_status !== 'approved') return null;

	const mine = splitCredentials(me.instructor_agency, me.instructor_no);
	const waiting = me.waiting_agencies;

	const run = async (job: () => Promise<unknown>) => {
		if (busy) return;
		setBusy(true);
		try {
			await job();
			setAdding(null);
			setMe(await getMe());
		} catch (error) {
			Alert.alert('처리 실패', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	const apply = (credentials: Credential[]) => {
		const missing = missingCredential(credentials);
		if (missing) {
			Alert.alert('입력 확인', missing);
			return;
		}
		void run(() => api('/credentials', { body: { credentials } }));
	};

	return (
		<View style={styles.card}>
			<Text style={styles.title}>🎓 강사 협회</Text>
			{mine.map(({ agency, no }) => (
				<Text key={agency} style={styles.text}>
					{agency} {no}
				</Text>
			))}
			{waiting ? (
				<Text style={styles.text}>
					{waiting} 추가를 관리자가 확인하고 있어요.
				</Text>
			) : null}

			{adding && !waiting ? (
				<View style={styles.form}>
					<CredentialFields
						value={adding}
						onChange={(update) => setAdding((list) => update(list ?? []))}
						except={mine.map(({ agency }) => agency)}
					/>
				</View>
			) : null}

			<Pressable
				role="button"
				style={[styles.button, !!adding && !waiting && styles.strong]}
				disabled={busy}
				onPress={() => {
					if (waiting) void run(() => api('/credentials', { method: 'DELETE' }));
					else if (adding) apply(adding);
					else setAdding([]);
				}}>
				<Text
					style={[styles.buttonText, !!adding && !waiting && styles.strongText]}>
					{busy
						? '처리 중...'
						: waiting
							? '협회 추가 취소'
							: adding
								? '추가 신청하기'
								: '협회 추가하기'}
				</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		padding: 18,
		marginBottom: 12,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	title: { fontSize: 16, fontWeight: '600', color: P.ink },
	text: { marginTop: 6, fontSize: 14, lineHeight: 21, color: P.muted },
	form: { marginTop: 14 },
	button: {
		height: 44,
		marginTop: 12,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	strong: { backgroundColor: P.teal },
	buttonText: { fontSize: 14, fontWeight: '700', color: P.ink },
	strongText: { color: '#FFFFFF' },
});
