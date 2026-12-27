/**
 * 웹 전용: 사진을 골라 512x512 PNG(base64)로 만든다. 고르지 않으면 null.
 * 정사각형이 아니면 자르지 않고 흰 바탕 가운데에 놓는다.
 */
export async function pickIcon(): Promise<string | null> {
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

		return canvas.toDataURL('image/png').split(',')[1];
	} finally {
		URL.revokeObjectURL(url);
	}
}
