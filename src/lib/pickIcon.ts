/** 웹 전용: 사진을 하나 골라 draw로 그린 결과를 돌려준다. 고르지 않으면 null. */
async function pick(
	draw: (image: HTMLImageElement) => string,
): Promise<string | null> {
	const file = await new Promise<File | null>((done) => {
		const input = document.createElement('input');
		input.type = 'file';
		input.accept = 'image/*';
		input.onchange = () => done(input.files?.[0] ?? null);
		input.oncancel = () => done(null);
		input.click();
	});

	if (!file) return null;

	const url = URL.createObjectURL(file);

	try {
		const image = new Image();
		image.src = url;
		await image.decode().catch(() => {
			throw new Error('열 수 없는 이미지예요. PNG나 JPG 파일을 골라 주세요.');
		});

		return draw(image);
	} finally {
		URL.revokeObjectURL(url);
	}
}

const base64 = (dataUrl: string) => dataUrl.split(',')[1];

/** 사진을 줄여 JPEG(base64)로 만든다. 글씨가 읽히도록 긴 쪽을 1600까지 둔다. */
export const pickPhoto = (max = 1_400_000) =>
	pick((image) => {
		const width = image.naturalWidth || 1600;
		const height = image.naturalHeight || 1600;

		for (const [side, quality] of [
			[1600, 0.85],
			[1600, 0.7],
			[1200, 0.7],
			[1200, 0.5],
		]) {
			const scale = Math.min(1, side / Math.max(width, height));
			const canvas = document.createElement('canvas');
			canvas.width = Math.round(width * scale);
			canvas.height = Math.round(height * scale);

			const pen = canvas.getContext('2d')!;
			pen.fillStyle = '#FFFFFF';
			pen.fillRect(0, 0, canvas.width, canvas.height);
			pen.imageSmoothingQuality = 'high';
			pen.drawImage(image, 0, 0, canvas.width, canvas.height);

			const photo = base64(canvas.toDataURL('image/jpeg', quality));
			if (photo.length <= max) return photo; // 서버가 받는 크기
		}

		throw new Error('사진이 너무 커요. 다른 사진을 골라 주세요.');
	});

/**
 * 사진을 512x512 PNG(base64)로 만든다.
 * 정사각형이 아니면 자르지 않고 흰 바탕 가운데에 놓는다.
 */
export const pickIcon = () =>
	pick((image) => {
		const size = 512;
		// 크기가 적혀 있지 않은 SVG는 0이 나온다.
		const width = image.naturalWidth || size;
		const height = image.naturalHeight || size;
		const scale = size / Math.max(width, height);
		const canvas = document.createElement('canvas');
		canvas.width = size;
		canvas.height = size;

		const pen = canvas.getContext('2d')!;
		pen.fillStyle = '#FFFFFF'; // 투명한 곳을 두면 아이폰이 검게 칠한다
		pen.fillRect(0, 0, size, size);
		pen.imageSmoothingQuality = 'high';
		pen.drawImage(
			image,
			(size - width * scale) / 2,
			(size - height * scale) / 2,
			width * scale,
			height * scale,
		);

		return base64(canvas.toDataURL('image/png'));
	});
