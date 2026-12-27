import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { messageOf } from '@/lib/api';
import { AGENCIES, type Credential } from '@/lib/credentials';
import { pickPhoto } from '@/lib/pickIcon';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

/** 서버가 받는 사진 한 장의 크기(base64) */
const MAX_PHOTO = 800_000;

/** 강사 자격: 협회를 여러 개 고르고, 고른 협회마다 강사번호와 자격증 사진을 넣는다. */
export function CredentialFields({
	value,
	onChange,
	withPhoto = true,
	except = [],
}: {
	value: Credential[];
	onChange: (update: (list: Credential[]) => Credential[]) => void;
	/** 초대받은 강사는 확인을 거치지 않아서 사진을 받지 않는다 */
	withPhoto?: boolean;
	/** 이미 승인받아 고를 수 없는 협회 */
	except?: string[];
}) {
	const [picking, setPicking] = useState<string | null>(null);

	const toggle = (agency: string) =>
		onChange((list) =>
			list.some((item) => item.agency === agency)
				? list.filter((item) => item.agency !== agency)
				: [...list, { agency, no: '' }],
		);

	const change = (agency: string, next: Partial<Credential>) =>
		onChange((list) =>
			list.map((item) => (item.agency === agency ? { ...item, ...next } : item)),
		);

	const choose = async (agency: string) => {
		setPicking(agency);
		try {
			const photo = await pickPhoto(MAX_PHOTO);
			if (photo) change(agency, { photo });
		} catch (error) {
			Alert.alert('사진을 넣지 못했어요', messageOf(error));
		} finally {
			setPicking(null);
		}
	};

	// 예전에 직접 적은 협회 이름도 고른 채로 보여준다.
	const names = [
		...AGENCIES,
		...value.map(({ agency }) => agency).filter((name) => !AGENCIES.includes(name)),
	].filter((name) => !except.includes(name));

	return (
		<View>
			<Text style={styles.label}>협회 (여러 개 고를 수 있어요)</Text>
			<View style={styles.row}>
				{names.map((name) => {
					const selected = value.some(({ agency }) => agency === name);
					return (
						<Pressable
							key={name}
							role="checkbox"
							aria-checked={selected}
							style={[styles.chip, selected && styles.chipSelected]}
							onPress={() => toggle(name)}>
							<Text style={[styles.chipText, selected && styles.chipTextSelected]}>
								{selected ? `✓ ${name}` : name}
							</Text>
						</Pressable>
					);
				})}
			</View>

			{value.map(({ agency, no, photo }) => (
				<View key={agency} style={styles.item}>
					<Text style={styles.name}>{agency}</Text>
					<TextInput
						aria-label={`${agency} 강사번호`}
						style={styles.input}
						placeholder={
							agency === '기타' ? '협회 이름과 강사번호' : `${agency} 강사번호`
						}
						placeholderTextColor={P.placeholder}
						autoCapitalize="characters"
						maxLength={60}
						value={no}
						onChangeText={(text) => change(agency, { no: text })}
					/>
					{withPhoto ? (
						<>
							{photo ? (
								<Image
									source={{ uri: `data:image/jpeg;base64,${photo}` }}
									style={styles.photo}
									resizeMode="contain"
									alt={`${agency} 자격증`}
								/>
							) : null}
							<Pressable
								role="button"
								style={styles.button}
								disabled={picking !== null}
								onPress={() => void choose(agency)}>
								<Text style={styles.buttonText}>
									{picking === agency
										? '사진 여는 중...'
										: photo
											? '다른 사진으로 바꾸기'
											: `📷 ${agency} 자격증 사진 올리기`}
								</Text>
							</Pressable>
						</>
					) : null}
				</View>
			))}

			{withPhoto ? (
				<Text style={styles.helper}>
					이름, 협회, 강사번호가 보이게 찍어 주세요. 사진은 관리자만 볼 수 있고,
					확인이 끝나면 삭제돼요.
				</Text>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	label: { marginBottom: 8, fontSize: 13, fontWeight: '600', color: P.muted },
	row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
	chip: {
		minHeight: 44,
		paddingHorizontal: 14,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.mist,
	},
	chipSelected: { borderColor: P.teal, backgroundColor: P.teal },
	chipText: { fontSize: 14, fontWeight: '700', color: P.teal },
	chipTextSelected: { color: '#FFFFFF' },
	item: {
		padding: 14,
		marginBottom: 12,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: P.line,
	},
	name: { marginBottom: 8, fontSize: 15, fontWeight: '700', color: P.ink },
	input: {
		height: 50,
		paddingHorizontal: 14,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: P.mist,
		fontSize: 16,
		color: P.ink,
	},
	photo: {
		width: '100%',
		height: 180,
		marginTop: 10,
		borderRadius: 12,
		backgroundColor: P.mist,
	},
	button: {
		minHeight: 46,
		marginTop: 10,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	buttonText: { fontSize: 14, fontWeight: '700', color: P.ink },
	helper: { marginBottom: 14, fontSize: 13, lineHeight: 19, color: P.muted },
});
