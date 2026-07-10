import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey =
	process.env.EXPO_PUBLIC_SUPABASE_KEY ??
	process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const isServer = typeof window === 'undefined';

if (!supabaseUrl || !supabaseKey) {
	throw new Error(
		'Missing Supabase environment variables. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY.',
	);
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
	auth: {
		storage: isServer ? undefined : AsyncStorage,
		autoRefreshToken: !isServer,
		persistSession: !isServer,
		detectSessionInUrl: false,
	},
});
