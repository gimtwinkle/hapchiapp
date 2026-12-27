import { api } from "@/lib/api";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

/** iOS·Android 앱의 푸시. 보내는 일은 서버(server/notify.ts)가 한다. 웹은 webPush.ts. */
async function getPushToken(): Promise<string | null> {
  if (!Device.isDevice) {
    console.log("PUSH SKIPPED: 실제 기기에서만 푸시 토큰을 발급할 수 있습니다.");
    return null;
  }

  let { status } = await Notifications.getPermissionsAsync();

  if (status !== "granted") {
    ({ status } = await Notifications.requestPermissionsAsync());
  }

  if (status !== "granted") {
    console.log("PUSH SKIPPED: 알림 권한이 허용되지 않았습니다.");
    return null;
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  if (!projectId) {
    console.log("PUSH SKIPPED: EAS projectId가 없습니다.");
    return null;
  }

  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

/** 로그인한 사람이 이 기기로 푸시를 받게 한다. 실패해도 화면은 계속 쓸 수 있어야 하므로 던지지 않는다. */
export async function registerAndSavePushToken(): Promise<void> {
  try {
    const token = await getPushToken();

    if (token) await api("/push-token", { method: "PUT", body: { token } });
  } catch (error) {
    console.error("PUSH REGISTER ERROR:", error);
  }
}

/** 로그아웃하기 전에: 이 기기로 더는 푸시가 오지 않게 한다. */
export async function removePushToken(): Promise<void> {
  try {
    await api("/push-token", { method: "PUT", body: { token: "" } });
  } catch (error) {
    console.error("PUSH REMOVE ERROR:", error);
  }
}
