import { Alert } from "@/lib/alert";
import { useRoleParam } from "@/hooks/use-role-param";
import { registerAndSavePushToken } from "@/lib/pushNotifications";
import { ApiError, getMe, messageOf, signIn, signOut } from "@/lib/api";
import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

export default function LoginScreen() {
  const validRole = useRoleParam();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert("입력 확인", "이메일과 비밀번호를 입력해주세요.");

      return;
    }

    try {
      setIsLoading(true);

      await signIn(email.trim(), password, validRole);

      const { role } = await getMe();

      // 푸시 등록은 권한을 묻느라 오래 걸릴 수 있고, 실패해도 로그인과는 상관없다.
      void registerAndSavePushToken();

      router.replace(role === "teacher" ? "/teacher" : "/student");
    } catch (error) {
      if (error instanceof ApiError && error.code === "EMAIL_NOT_VERIFIED") {
        Alert.alert(
          "이메일 인증 필요",
          "인증 메일을 다시 보냈어요. 메일의 버튼을 누른 뒤 다시 로그인해주세요."
        );
      } else if (error instanceof ApiError && error.status === 401) {
        Alert.alert("로그인 실패", "이메일이나 비밀번호가 맞지 않아요.");
      } else {
        if (error instanceof ApiError && error.status === 404) {
          await signOut().catch(() => {});
        }

        Alert.alert("로그인 실패", messageOf(error));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.emoji}>{validRole === "teacher" ? "🧑‍🏫" : "🤿"}</Text>

      <Text style={styles.title}>로그인</Text>

      <Text style={styles.subtitle}>
        이메일 인증을 완료한 뒤 로그인해주세요
      </Text>

      <View style={styles.formCard}>
        <Text style={styles.label}>이메일</Text>

        <TextInput
          style={styles.input}
          placeholder="email@example.com"
          placeholderTextColor="#9AB0BA"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          value={email}
          onChangeText={setEmail}
        />

        <Text style={styles.label}>비밀번호</Text>

        <TextInput
          style={styles.input}
          placeholder="비밀번호 입력"
          placeholderTextColor="#9AB0BA"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={() => void handleLogin()}
        />

        <Pressable
          style={[styles.loginButton, isLoading && styles.disabledButton]}
          onPress={handleLogin}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.loginButtonText}>로그인하기</Text>
          )}
        </Pressable>

        <Pressable
          onPress={() =>
            router.replace({
              pathname: "/auth/signup",
              params: {
                role: validRole,
              },
            })
          }
        >
          <Text style={styles.switchText}>처음이라면 회원가입하기</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#EAF8FF",
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 24,
    justifyContent: "center",
  },
  emoji: {
    fontSize: 54,
    textAlign: "center",
    marginBottom: 8,
  },
  title: {
    fontSize: 36,
    fontWeight: "900",
    color: "#073B4C",
    textAlign: "center",
  },
  subtitle: {
    marginTop: 8,
    marginBottom: 28,
    fontSize: 15,
    color: "#4F7180",
    textAlign: "center",
    fontWeight: "600",
  },
  formCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 32,
    padding: 24,
  },
  label: {
    marginBottom: 8,
    fontSize: 13,
    color: "#376274",
    fontWeight: "800",
  },
  input: {
    height: 54,
    borderRadius: 18,
    backgroundColor: "#F3FBFF",
    paddingHorizontal: 16,
    marginBottom: 16,
    fontSize: 15,
    color: "#12384A",
    borderWidth: 1,
    borderColor: "#D7EEF7",
  },
  loginButton: {
    height: 56,
    borderRadius: 20,
    backgroundColor: "#00A8E8",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 8,
  },
  disabledButton: {
    opacity: 0.65,
  },
  loginButtonText: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "900",
  },
  switchText: {
    marginTop: 18,
    textAlign: "center",
    color: "#008AC0",
    fontSize: 14,
    fontWeight: "800",
  },
});
