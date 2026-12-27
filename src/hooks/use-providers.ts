import { getProviders, type Providers } from '@/lib/api';
import { useEffect, useState } from 'react';

/** 쓸 수 있는 로그인 방법. 아직 모르면 null */
export function useProviders(): Providers | null {
	const [providers, setProviders] = useState<Providers | null>(null);

	useEffect(() => {
		getProviders()
			.then(setProviders)
			.catch(() => setProviders({ email: false, kakao: false }));
	}, []);

	return providers;
}
