import { supabase } from '@/lib/supabase';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
	ActivityIndicator,
	Alert,
	FlatList,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

type Pool = {
	id: string;
	area: string;
	city: string | null;
	name: string;
	max_depth: number | null;
};

type TeacherPool = {
	id: string;
	pool_id: string;
	is_main: boolean;
	can_freediving: boolean;
	can_mermaid: boolean;
	can_scuba: boolean;
};

export default function TeacherPoolsPage() {
	const [loading, setLoading] = useState(true);
	const [savingPoolId, setSavingPoolId] = useState<string | null>(null);
	const [settingMainPoolId, setSettingMainPoolId] = useState<string | null>(
		null,
	);

	const [pools, setPools] = useState<Pool[]>([]);
	const [teacherPools, setTeacherPools] = useState<TeacherPool[]>([]);
	const [keyword, setKeyword] = useState('');

	useEffect(() => {
		void loadData();
	}, []);

	const selectedPoolIds = useMemo(() => {
		return new Set(teacherPools.map((item) => item.pool_id));
	}, [teacherPools]);

	const selectedPools = useMemo(() => {
		return pools.filter((pool) => selectedPoolIds.has(pool.id));
	}, [pools, selectedPoolIds]);

	const filteredPools = useMemo(() => {
		const normalizedKeyword = keyword.trim().toLowerCase();

		if (!normalizedKeyword) {
			return [];
		}

		return pools.filter((pool) => {
			const searchableText = [
				pool.area,
				pool.city ?? '',
				pool.name,
				pool.max_depth ? `${pool.max_depth}m` : '',
			]
				.join(' ')
				.toLowerCase();

			return searchableText.includes(normalizedKeyword);
		});
	}, [keyword, pools]);

	const getCurrentUser = async () => {
		const {
			data: { user },
			error,
		} = await supabase.auth.getUser();

		if (error) {
			console.log('GET USER ERROR:', error);
		}

		return user;
	};

	const loadData = async () => {
		try {
			setLoading(true);

			const user = await getCurrentUser();

			if (!user) {
				router.replace('/auth/login');
				return;
			}

			const [
				{ data: poolData, error: poolError },
				{ data: teacherPoolData, error: teacherPoolError },
			] = await Promise.all([
				supabase
					.from('pools')
					.select('id, area, city, name, max_depth')
					.order('area', { ascending: true })
					.order('city', { ascending: true })
					.order('name', { ascending: true }),

				supabase
					.from('teacher_pools')
					.select(
						'id, pool_id, is_main, can_freediving, can_mermaid, can_scuba',
					)
					.eq('teacher_id', user.id),
			]);

			console.log('POOL DATA:', poolData);
			console.log('POOL ERROR:', poolError);
			console.log('POOLS LENGTH:', poolData?.length);
			console.log('TEACHER POOL DATA:', teacherPoolData);
			console.log('TEACHER POOL ERROR:', teacherPoolError);

			if (poolError) {
				Alert.alert('풀장 조회 실패', poolError.message);
				return;
			}

			if (teacherPoolError) {
				Alert.alert('등록된 풀장 조회 실패', teacherPoolError.message);
				return;
			}

			setPools((poolData ?? []) as Pool[]);
			setTeacherPools((teacherPoolData ?? []) as TeacherPool[]);
		} catch (error) {
			console.log('LOAD POOLS UNKNOWN ERROR:', error);

			Alert.alert(
				'조회 실패',
				error instanceof Error
					? error.message
					: '풀장 정보를 불러오지 못했어요.',
			);
		} finally {
			setLoading(false);
		}
	};

	const registerPool = async (pool: Pool) => {
		if (savingPoolId) {
			return;
		}

		try {
			setSavingPoolId(pool.id);

			const user = await getCurrentUser();

			if (!user) {
				router.replace('/auth/login');
				return;
			}

			const alreadyRegistered = teacherPools.some(
				(item) => item.pool_id === pool.id,
			);

			if (alreadyRegistered) {
				Alert.alert('등록된 풀장', '이미 등록한 풀장이에요.');
				return;
			}

			const shouldBeMainPool = teacherPools.length === 0;

			const { data, error } = await supabase
				.from('teacher_pools')
				.insert({
					teacher_id: user.id,
					pool_id: pool.id,
					is_main: shouldBeMainPool,
					can_freediving: true,
					can_mermaid: false,
					can_scuba: false,
				})
				.select('id, pool_id, is_main, can_freediving, can_mermaid, can_scuba')
				.single();

			console.log('INSERT TEACHER POOL DATA:', data);
			console.log('INSERT TEACHER POOL ERROR:', error);

			if (error) {
				Alert.alert(
					'등록 실패',
					[error.message, error.details, error.hint].filter(Boolean).join('\n'),
				);
				return;
			}

			if (!data) {
				Alert.alert('등록 실패', '등록 결과를 확인하지 못했어요.');
				return;
			}

			setTeacherPools((prev) => [...prev, data as TeacherPool]);
			setKeyword('');

			Alert.alert(
				'등록 완료',
				`${pool.name}을(를) 활동 풀장으로 등록했어요.${
					shouldBeMainPool ? '\n첫 번째 풀장이라 대표 풀장으로 설정했어요.' : ''
				}`,
			);
		} catch (error) {
			console.log('REGISTER POOL UNKNOWN ERROR:', error);

			Alert.alert(
				'등록 실패',
				error instanceof Error ? error.message : '풀장을 등록하지 못했어요.',
			);
		} finally {
			setSavingPoolId(null);
		}
	};

	const deletePool = (pool: Pool) => {
		const teacherPool = teacherPools.find((item) => item.pool_id === pool.id);

		if (!teacherPool) {
			return;
		}

		Alert.alert('풀장 삭제', `${pool.name}을(를) 활동 풀장에서 삭제할까요?`, [
			{
				text: '취소',
				style: 'cancel',
			},
			{
				text: '삭제',
				style: 'destructive',
				onPress: () => {
					void confirmDeletePool(pool, teacherPool);
				},
			},
		]);
	};

	const confirmDeletePool = async (pool: Pool, teacherPool: TeacherPool) => {
		if (savingPoolId) {
			return;
		}

		try {
			setSavingPoolId(pool.id);

			const user = await getCurrentUser();

			if (!user) {
				router.replace('/auth/login');
				return;
			}

			const { error } = await supabase
				.from('teacher_pools')
				.delete()
				.eq('id', teacherPool.id)
				.eq('teacher_id', user.id);

			console.log('DELETE TEACHER POOL ERROR:', error);

			if (error) {
				Alert.alert('삭제 실패', error.message);
				return;
			}

			const remainingTeacherPools = teacherPools.filter(
				(item) => item.id !== teacherPool.id,
			);

			setTeacherPools(remainingTeacherPools);

			Alert.alert('삭제 완료', `${pool.name}을(를) 활동 풀장에서 삭제했어요.`);

			if (teacherPool.is_main && remainingTeacherPools.length > 0) {
				await setMainPool(remainingTeacherPools[0].pool_id, false);
			}
		} catch (error) {
			console.log('DELETE POOL UNKNOWN ERROR:', error);

			Alert.alert(
				'삭제 실패',
				error instanceof Error ? error.message : '풀장을 삭제하지 못했어요.',
			);
		} finally {
			setSavingPoolId(null);
		}
	};

	const setMainPool = async (poolId: string, showSuccessAlert = true) => {
		if (settingMainPoolId) {
			return;
		}

		try {
			setSettingMainPoolId(poolId);

			const user = await getCurrentUser();

			if (!user) {
				router.replace('/auth/login');
				return;
			}

			const selectedPool = pools.find((pool) => pool.id === poolId);

			const { error: resetError } = await supabase
				.from('teacher_pools')
				.update({ is_main: false })
				.eq('teacher_id', user.id);

			console.log('RESET MAIN POOL ERROR:', resetError);

			if (resetError) {
				Alert.alert('대표 풀장 설정 실패', resetError.message);
				return;
			}

			const { error: mainError } = await supabase
				.from('teacher_pools')
				.update({ is_main: true })
				.eq('teacher_id', user.id)
				.eq('pool_id', poolId);

			console.log('SET MAIN POOL ERROR:', mainError);

			if (mainError) {
				Alert.alert('대표 풀장 설정 실패', mainError.message);

				await loadData();
				return;
			}

			setTeacherPools((prev) =>
				prev.map((item) => ({
					...item,
					is_main: item.pool_id === poolId,
				})),
			);

			if (showSuccessAlert) {
				Alert.alert(
					'대표 풀장 설정 완료',
					`${selectedPool?.name ?? '선택한 풀장'}을(를) 대표 풀장으로 설정했어요.`,
				);
			}
		} catch (error) {
			console.log('SET MAIN POOL UNKNOWN ERROR:', error);

			Alert.alert(
				'대표 풀장 설정 실패',
				error instanceof Error
					? error.message
					: '대표 풀장을 설정하지 못했어요.',
			);
		} finally {
			setSettingMainPoolId(null);
		}
	};

	const renderSearchResult = ({ item }: { item: Pool }) => {
		const isSelected = selectedPoolIds.has(item.id);
		const isSaving = savingPoolId === item.id;

		return (
			<View style={[styles.poolCard, isSelected && styles.poolCardSelected]}>
				<View style={styles.poolInfo}>
					<View style={styles.poolTitleRow}>
						<Text style={styles.poolName}>{item.name}</Text>

						{isSelected ? (
							<View style={styles.registeredBadge}>
								<Text style={styles.registeredBadgeText}>등록됨</Text>
							</View>
						) : null}
					</View>

					<Text style={styles.poolMeta}>
						{item.area}
						{item.city ? ` · ${item.city}` : ''}
						{' · '}
						수심 {item.max_depth ? `${item.max_depth}m` : '-'}
					</Text>
				</View>

				<Pressable
					style={[
						styles.addButton,
						isSelected && styles.addButtonSelected,
						isSaving && styles.buttonDisabled,
					]}
					onPress={() => {
						if (!isSelected) {
							void registerPool(item);
						}
					}}
					disabled={isSelected || Boolean(savingPoolId)}>
					{isSaving ? (
						<ActivityIndicator size="small" color="#FFFFFF" />
					) : (
						<Text
							style={[
								styles.addButtonText,
								isSelected && styles.addButtonTextSelected,
							]}>
							{isSelected ? '등록됨' : '등록'}
						</Text>
					)}
				</Pressable>
			</View>
		);
	};

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator size="large" color="#34B6D8" />
				<Text style={styles.loadingText}>풀장 정보를 불러오는 중...</Text>
			</View>
		);
	}

	return (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			keyboardShouldPersistTaps="handled">
			<Pressable style={styles.backButton} onPress={() => router.back()}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text style={styles.emoji}>🏊‍♀️</Text>
			<Text style={styles.title}>활동 풀장 등록</Text>

			<Text style={styles.desc}>
				풀장 이름이나 지역을 입력하면 검색 결과가 자동으로 표시돼요.
			</Text>

			<View style={styles.summaryCard}>
				<View>
					<Text style={styles.summaryLabel}>등록한 풀장</Text>

					<Text style={styles.summaryText}>
						<Text style={styles.summaryNumber}>{teacherPools.length}</Text>개
					</Text>
				</View>

				<Text style={styles.totalPoolText}>전체 {pools.length}개</Text>
			</View>

			<View style={styles.section}>
				<Text style={styles.sectionTitle}>등록된 풀장</Text>

				{selectedPools.length === 0 ? (
					<View style={styles.emptySelectedBox}>
						<Text style={styles.emptyEmoji}>📍</Text>
						<Text style={styles.emptyTitle}>등록된 풀장이 없어요</Text>
						<Text style={styles.emptyDescription}>
							아래 검색창에서 활동 풀장을 등록해 주세요.
						</Text>
					</View>
				) : (
					selectedPools.map((pool) => {
						const teacherPool = teacherPools.find(
							(item) => item.pool_id === pool.id,
						);

						const isSaving = savingPoolId === pool.id;
						const isSettingMain = settingMainPoolId === pool.id;

						return (
							<View
								key={pool.id}
								style={[
									styles.selectedCard,
									teacherPool?.is_main && styles.selectedMainCard,
								]}>
								<View style={styles.selectedHeader}>
									<View style={styles.poolInfo}>
										<View style={styles.poolTitleRow}>
											<Text style={styles.poolName}>{pool.name}</Text>

											{teacherPool?.is_main ? (
												<View style={styles.mainBadge}>
													<Text style={styles.mainBadgeText}>대표</Text>
												</View>
											) : null}
										</View>

										<Text style={styles.poolMeta}>
											{pool.area}
											{pool.city ? ` · ${pool.city}` : ''}
											{' · '}
											수심 {pool.max_depth ? `${pool.max_depth}m` : '-'}
										</Text>
									</View>
								</View>

								<View style={styles.selectedActions}>
									<Pressable
										style={[
											styles.mainButton,
											teacherPool?.is_main && styles.mainButtonActive,
											isSettingMain && styles.buttonDisabled,
										]}
										onPress={() => void setMainPool(pool.id)}
										disabled={
											Boolean(settingMainPoolId) || teacherPool?.is_main
										}>
										{isSettingMain ? (
											<ActivityIndicator size="small" color="#FFFFFF" />
										) : (
											<Text
												style={[
													styles.mainButtonText,
													teacherPool?.is_main && styles.mainButtonTextActive,
												]}>
												{teacherPool?.is_main ? '대표 풀장' : '대표로 설정'}
											</Text>
										)}
									</Pressable>

									<Pressable
										style={[
											styles.deleteButton,
											isSaving && styles.buttonDisabled,
										]}
										onPress={() => deletePool(pool)}
										disabled={Boolean(savingPoolId)}>
										{isSaving ? (
											<ActivityIndicator size="small" color="#E05252" />
										) : (
											<Text style={styles.deleteButtonText}>삭제</Text>
										)}
									</Pressable>
								</View>
							</View>
						);
					})
				)}
			</View>

			<View style={styles.section}>
				<Text style={styles.sectionTitle}>풀장 검색</Text>

				<View style={styles.searchInputWrap}>
					<Text style={styles.searchIcon}>🔎</Text>

					<TextInput
						value={keyword}
						onChangeText={setKeyword}
						placeholder="풀장명 또는 지역을 입력해 주세요"
						placeholderTextColor="#9AB3BC"
						style={styles.searchInput}
						autoCapitalize="none"
						autoCorrect={false}
						returnKeyType="search"
						clearButtonMode="while-editing"
					/>

					{keyword.length > 0 ? (
						<Pressable
							style={styles.clearButton}
							onPress={() => setKeyword('')}>
							<Text style={styles.clearButtonText}>✕</Text>
						</Pressable>
					) : null}
				</View>

				{keyword.trim() ? (
					<Text style={styles.resultCount}>
						‘{keyword.trim()}’ 검색 결과 {filteredPools.length}개
					</Text>
				) : (
					<Text style={styles.searchGuide}>예: 올림픽, 용인, 경기, K-26</Text>
				)}

				{keyword.trim() ? (
					<FlatList
						data={filteredPools}
						keyExtractor={(item) => item.id}
						renderItem={renderSearchResult}
						scrollEnabled={false}
						keyboardShouldPersistTaps="handled"
						ListEmptyComponent={
							<View style={styles.emptySearchBox}>
								<Text style={styles.emptyEmoji}>🔍</Text>
								<Text style={styles.emptyTitle}>검색 결과가 없어요</Text>
								<Text style={styles.emptyDescription}>
									다른 풀장명이나 지역으로 검색해 보세요.
								</Text>
							</View>
						}
					/>
				) : (
					<View style={styles.searchReadyBox}>
						<Text style={styles.searchReadyEmoji}>⌨️</Text>
						<Text style={styles.searchReadyText}>
							검색어를 입력하면 결과가 바로 표시돼요.
						</Text>
					</View>
				)}
			</View>
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	center: {
		flex: 1,
		backgroundColor: '#EAF9FF',
		alignItems: 'center',
		justifyContent: 'center',
	},
	container: {
		flex: 1,
		backgroundColor: '#EAF9FF',
	},
	content: {
		paddingHorizontal: 24,
		paddingTop: 64,
		paddingBottom: 48,
	},
	loadingText: {
		marginTop: 12,
		color: '#5C7C89',
		fontWeight: '700',
	},
	backButton: {
		alignSelf: 'flex-start',
		backgroundColor: '#FFFFFF',
		paddingHorizontal: 14,
		paddingVertical: 9,
		borderRadius: 14,
		marginBottom: 18,
	},
	backText: {
		color: '#31515C',
		fontWeight: '800',
	},
	emoji: {
		fontSize: 50,
		textAlign: 'center',
		marginBottom: 8,
	},
	title: {
		fontSize: 30,
		fontWeight: '900',
		color: '#1F4E5F',
		textAlign: 'center',
	},
	desc: {
		marginTop: 8,
		marginBottom: 20,
		fontSize: 15,
		color: '#5C7C89',
		textAlign: 'center',
		lineHeight: 22,
	},
	summaryCard: {
		backgroundColor: '#E8F8FC',
		borderRadius: 22,
		padding: 18,
		marginBottom: 24,
		borderWidth: 1,
		borderColor: '#CDEFF8',
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
	},
	summaryLabel: {
		fontSize: 13,
		fontWeight: '800',
		color: '#5C7C89',
		marginBottom: 6,
	},
	summaryText: {
		fontSize: 16,
		fontWeight: '800',
		color: '#31515C',
	},
	summaryNumber: {
		fontSize: 24,
		fontWeight: '900',
		color: '#34B6D8',
	},
	totalPoolText: {
		fontSize: 13,
		fontWeight: '800',
		color: '#6B8B97',
	},
	section: {
		marginBottom: 28,
	},
	sectionTitle: {
		fontSize: 18,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 12,
	},
	selectedCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 16,
		marginBottom: 10,
		borderWidth: 1,
		borderColor: '#D8F1F8',
	},
	selectedMainCard: {
		borderColor: '#34B6D8',
		backgroundColor: '#F8FDFF',
	},
	selectedHeader: {
		flexDirection: 'row',
		alignItems: 'center',
	},
	selectedActions: {
		flexDirection: 'row',
		gap: 8,
		marginTop: 14,
	},
	poolCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 15,
		marginBottom: 10,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		flexDirection: 'row',
		alignItems: 'center',
		gap: 12,
	},
	poolCardSelected: {
		borderColor: '#B8E7F3',
		backgroundColor: '#F8FDFF',
	},
	poolInfo: {
		flex: 1,
	},
	poolTitleRow: {
		flexDirection: 'row',
		alignItems: 'center',
		flexWrap: 'wrap',
		gap: 7,
	},
	poolName: {
		fontSize: 15,
		fontWeight: '900',
		color: '#31515C',
		flexShrink: 1,
	},
	poolMeta: {
		marginTop: 5,
		fontSize: 13,
		fontWeight: '700',
		color: '#6B8B97',
	},
	mainBadge: {
		backgroundColor: '#34B6D8',
		paddingHorizontal: 8,
		paddingVertical: 4,
		borderRadius: 999,
	},
	mainBadgeText: {
		color: '#FFFFFF',
		fontSize: 10,
		fontWeight: '900',
	},
	registeredBadge: {
		backgroundColor: '#E8F8FC',
		paddingHorizontal: 8,
		paddingVertical: 4,
		borderRadius: 999,
	},
	registeredBadgeText: {
		color: '#1F8FB0',
		fontSize: 10,
		fontWeight: '900',
	},
	addButton: {
		minWidth: 62,
		minHeight: 40,
		backgroundColor: '#34B6D8',
		borderRadius: 14,
		paddingHorizontal: 14,
		paddingVertical: 10,
		alignItems: 'center',
		justifyContent: 'center',
	},
	addButtonSelected: {
		backgroundColor: '#E8F8FC',
		borderWidth: 1,
		borderColor: '#CDEFF8',
	},
	addButtonText: {
		color: '#FFFFFF',
		fontSize: 13,
		fontWeight: '900',
	},
	addButtonTextSelected: {
		color: '#1F8FB0',
	},
	mainButton: {
		minHeight: 38,
		backgroundColor: '#F1FBFF',
		borderWidth: 1,
		borderColor: '#CDEFF8',
		borderRadius: 12,
		paddingHorizontal: 13,
		paddingVertical: 8,
		alignItems: 'center',
		justifyContent: 'center',
	},
	mainButtonActive: {
		backgroundColor: '#34B6D8',
		borderColor: '#34B6D8',
	},
	mainButtonText: {
		color: '#1F8FB0',
		fontSize: 12,
		fontWeight: '900',
	},
	mainButtonTextActive: {
		color: '#FFFFFF',
	},
	deleteButton: {
		minHeight: 38,
		backgroundColor: '#FFF0F0',
		borderWidth: 1,
		borderColor: '#FFD2D2',
		borderRadius: 12,
		paddingHorizontal: 13,
		paddingVertical: 8,
		alignItems: 'center',
		justifyContent: 'center',
	},
	deleteButtonText: {
		color: '#E05252',
		fontSize: 12,
		fontWeight: '900',
	},
	buttonDisabled: {
		opacity: 0.6,
	},
	searchInputWrap: {
		backgroundColor: '#FFFFFF',
		borderRadius: 18,
		borderWidth: 1,
		borderColor: '#CDEFF8',
		paddingHorizontal: 14,
		flexDirection: 'row',
		alignItems: 'center',
	},
	searchIcon: {
		fontSize: 17,
		marginRight: 8,
	},
	searchInput: {
		flex: 1,
		paddingVertical: 15,
		fontSize: 15,
		fontWeight: '700',
		color: '#31515C',
		outlineStyle: 'none',
	},
	clearButton: {
		width: 30,
		height: 30,
		borderRadius: 15,
		backgroundColor: '#EDF8FB',
		alignItems: 'center',
		justifyContent: 'center',
		marginLeft: 8,
	},
	clearButtonText: {
		fontSize: 12,
		fontWeight: '900',
		color: '#6B8B97',
	},
	resultCount: {
		fontSize: 13,
		fontWeight: '800',
		color: '#6B8B97',
		marginTop: 11,
		marginBottom: 10,
	},
	searchGuide: {
		fontSize: 13,
		fontWeight: '700',
		color: '#82A0AB',
		marginTop: 10,
		marginBottom: 10,
	},
	emptySelectedBox: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 24,
		alignItems: 'center',
		borderWidth: 1,
		borderColor: '#D8F1F8',
	},
	emptySearchBox: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 24,
		alignItems: 'center',
		borderWidth: 1,
		borderColor: '#D8F1F8',
	},
	emptyEmoji: {
		fontSize: 30,
		marginBottom: 8,
	},
	emptyTitle: {
		fontSize: 15,
		fontWeight: '900',
		color: '#31515C',
	},
	emptyDescription: {
		marginTop: 6,
		fontSize: 13,
		fontWeight: '700',
		color: '#7B98A2',
		textAlign: 'center',
		lineHeight: 19,
	},
	searchReadyBox: {
		backgroundColor: '#F4FCFF',
		borderRadius: 20,
		padding: 22,
		alignItems: 'center',
		borderWidth: 1,
		borderColor: '#D8F1F8',
	},
	searchReadyEmoji: {
		fontSize: 28,
		marginBottom: 8,
	},
	searchReadyText: {
		fontSize: 13,
		fontWeight: '800',
		color: '#6B8B97',
		textAlign: 'center',
	},
});
