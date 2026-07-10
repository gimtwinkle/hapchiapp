import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
	handleNotification: async () => ({
		shouldShowAlert: true,
		shouldPlaySound: true,
		shouldSetBadge: false,
		shouldShowBanner: true,
		shouldShowList: true,
	}),
});

export async function registerForPushNotificationsAsync() {
	if (Platform.OS === 'web') {
		console.log('웹에서는 Push Token을 발급받을 수 없어요.');
		return null;
	}

	if (!Device.isDevice) {
		console.log('푸시 알림은 실제 기기에서 테스트해야 해요.');
		return null;
	}

	const { status: existingStatus } = await Notifications.getPermissionsAsync();
	let finalStatus = existingStatus;

	if (existingStatus !== 'granted') {
		const { status } = await Notifications.requestPermissionsAsync();
		finalStatus = status;
	}

	if (finalStatus !== 'granted') {
		console.log('푸시 알림 권한이 거부되었어요.');
		return null;
	}

	const projectId =
		Constants.expoConfig?.extra?.eas?.projectId ??
		Constants.easConfig?.projectId;

	const tokenData = await Notifications.getExpoPushTokenAsync({
		projectId,
	});

	return tokenData.data;
}

export async function sendPushNotificationAsync({
	to,
	title,
	body,
	data,
}: {
	to: string;
	title: string;
	body: string;
	data?: Record<string, unknown>;
}) {
	const response = await fetch('https://exp.host/--/api/v2/push/send', {
		method: 'POST',
		headers: {
			Accept: 'application/json',
			'Accept-Encoding': 'gzip, deflate',
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({
			to,
			sound: 'default',
			title,
			body,
			data,
		}),
	});

	const result = await response.json();
	console.log('PUSH RESULT:', result);

	return result;
}
