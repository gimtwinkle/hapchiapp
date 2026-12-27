import { api } from '@/lib/api';
import { pickPhoto } from '@/lib/pickIcon';

/** 내 자격증 사진의 주소. 사진을 바꾸면 주소도 달라져서 브라우저가 간직한 것을 바로 보여줄 수 있다. */
export const certificateUrl = (updatedAt: string) =>
	`/api/certificate?v=${Date.parse(updatedAt)}`;

/** 웹 전용: 사진을 골라 바로 저장한다. 고르지 않으면 null, 저장했으면 저장한 시각 */
export async function chooseCertificate(): Promise<string | null> {
	const image = await pickPhoto();
	if (!image) return null;

	const { updated_at } = await api<{ updated_at: string }>('/certificate', {
		method: 'PUT',
		body: { image },
	});
	return updated_at;
}

export const removeCertificate = () =>
	api('/certificate', { method: 'DELETE' });
