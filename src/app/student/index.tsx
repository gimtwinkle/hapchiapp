import { P } from "@/constants/palette";
import { Alert } from "@/lib/alert";
import { registerAndSavePushToken } from "@/lib/pushNotifications";
import { OceanHeader } from "@/components/ocean";
import { RoleSwitch } from "@/components/role-switch";
import { PushPrompt } from "@/components/push-prompt";
import { ChatLink } from "@/components/chat-link";
import { PayBox } from "@/components/pay-box";
import { RequestRow } from "@/components/request-row";
import { PhoneLink } from "@/components/phone-link";
import { CertificateButton } from "@/components/certificate-button";
import { InviteButton } from "@/components/invite-button";
import { HomeOrder } from "@/components/home-order";
import { PromotionRow } from "@/components/promotion-row";
import { AdminCard } from "@/components/admin-card";
import { WebPushCard } from "@/components/web-push-card";
import { api, getMe, isSignedOut, messageOf, type Me } from "@/lib/api";
import { orderOf, SECTIONS, type Section } from "@/lib/homeOrder";
import type { Promotion } from "@/lib/promotion";
import type { RequestRow as Schedule } from "@/lib/request";
import { router } from "expo-router";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

type StudentTask = {
  id: string;
  status: "todo" | "pending_approval" | "done";
  course_name: string;
  title: string;
  description: string | null;
  target_value: string | null;
};

type StudentHome = {
  request: { id: string; teacher_name: string | null; course_name: string } | null;
  teacher: {
    id: string;
    name: string | null;
    phone: string | null;
    email: string | null;
    /** 카카오톡 오픈채팅 */
    chat_url: string | null;
  } | null;
  /** 오늘 이후의 일정 신청 */
  schedules: Schedule[];
  /** 아직 확인되지 않은 과정 수업료 */
  tuitions: {
    id: string;
    fee: number;
    sent_at: string | null;
    course_name: string;
    teacher_name: string | null;
    pay_url: string | null;
  }[];
  tasks: StudentTask[];
  /** 선생님이 올린 특가 상품과 투어 공지. 지금 보여줄 것만 온다 */
  promotions: Promotion[];
  /** 내가 정한 영역 순서. 정하지 않았으면 비어 있다 */
  order: string[];
};

export default function StudentHomePage() {
  const [loading, setLoading] = useState(true);
  const [requestingTaskId, setRequestingTaskId] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Me | null>(null);
  const [home, setHome] = useState<StudentHome | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [holding, setHolding] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    void loadStudentHome();
    void registerAndSavePushToken();

    // 선생님이 승인한 것이 화면으로 돌아왔을 때 저절로 보이도록
    if (Platform.OS !== "web") return;
    const look = () => {
      if (document.visibilityState === "visible") void loadStudentHome(true);
    };
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);

    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("focus", look);
    };
  }, []);

  /** quiet: 뒤에서 새로 불러오는 중. 실패해도 보던 화면을 그대로 둔다. */
  const loadStudentHome = async (quiet = false) => {
    if (!quiet) {
      setLoading(true);
      setLoadError(null);
    }

    try {
      const me = await getMe();

      if (me.role !== "student" && !me.is_admin) {
        router.replace("/");
        return;
      }

      setProfile(me);
      setHome(await api<StudentHome>("/student/home"));
      setLoadError(null);
    } catch (error) {
      if (isSignedOut(error)) {
        router.replace("/auth/login");
        return;
      }

      if (!quiet) setLoadError(messageOf(error));
    }

    setLoading(false);
  };

  const requestTaskApproval = async (taskId: string) => {
    if (requestingTaskId) return;

    setRequestingTaskId(taskId);

    try {
      await api(`/student/tasks/${taskId}/request`, { method: "POST" });
      // 보던 자리 그대로 두고 이 과제의 버튼만 바꾼다.
      setHome(
        (now) =>
          now && {
            ...now,
            tasks: now.tasks.map((task) =>
              task.id === taskId
                ? { ...task, status: "pending_approval" }
                : task
            ),
          }
      );
    } catch (error) {
      Alert.alert("요청 실패", messageOf(error));
    } finally {
      setRequestingTaskId(null);
    }
  };

  const tellTuitionSent = async (id: string) => {
    if (sendingId) return;

    setSendingId(id);
    try {
      await api(`/tuitions/${id}/sent`, { method: "POST" });
    } catch (error) {
      Alert.alert("처리 실패", messageOf(error));
    }
    await loadStudentHome(true);
    setSendingId(null);
  };

  const cancelRequest = () =>
    Alert.alert("등록 요청을 취소할까요?", "선생님께 보낸 요청이 사라져요.", [
      { text: "아니요", style: "cancel" },
      {
        text: "요청 취소",
        style: "destructive",
        onPress: async () => {
          try {
            await api("/student/requests", { method: "DELETE" });
          } catch (error) {
            Alert.alert("취소 실패", messageOf(error));
          }
          void loadStudentHome(true);
        },
      },
    ]);

  const askProfile = () => {
    if (!profile || profile.is_admin) return;
    if (profile.name && profile.phone && profile.foot_size) return;

    Alert.alert(
      "정보 입력이 필요해요",
      "자격증 발급과 수업 진행에 필요한 정보예요.\n이름, 전화번호, 발 사이즈를 입력해 주세요.\n선생님은 나중에 등록해도 돼요.",
      [
        { text: "나중에", style: "cancel" },
        {
          text: "입력하기",
          onPress: () => router.push("/profile"),
        },
      ]
    );
  };

  const pendingRequest = home?.request ?? null;
  const teacher = home?.teacher ?? null;
  const tasks = home?.tasks ?? [];

  const completedCount = tasks.filter((task) => task.status === "done").length;
  const totalCount = tasks.length;
  const progressPercent =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const courseName = tasks[0]?.course_name ?? null;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={P.teal} />
        <Text style={styles.loadingText}>학생 정보를 확인 중...</Text>
      </View>
    );
  }

  const order = orderOf(home?.order ?? []);
  const promotions = (kind: "deal" | "tour") => (
    <PromotionRow
      title={SECTIONS[kind]}
      items={home?.promotions.filter((item) => item.kind === kind) ?? []}
      chatUrl={teacher?.chat_url ?? null}
    />
  );
  /** 학생이 순서를 바꿀 수 있는 영역 */
  const sections: Record<Section, ReactNode> = {
    deal: promotions("deal"),
    tour: promotions("tour"),
    certificate: <CertificateButton />,
    teacher: loadError ? null : teacher ? (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>👨‍🏫 내 선생님</Text>
        <Text style={styles.teacherName}>
          {teacher.name ?? "선생님"}
        </Text>
        <PhoneLink phone={teacher.phone} name={teacher.name} />
        {teacher.email ? (
          <Text style={styles.teacherInfo}>📧 {teacher.email}</Text>
        ) : null}
        <ChatLink url={teacher.chat_url} />

        <Pressable
          style={styles.button}
          onPress={() => router.push("/student/schedule-request")}
        >
          <Text style={styles.buttonText}>수업 신청하기</Text>
        </Pressable>

        <Pressable
          role="button"
          style={[styles.button, styles.quietButton]}
          onPress={() => router.push("/timetable?as=student")}
        >
          <Text style={[styles.buttonText, styles.quietText]}>
            선생님 시간표 보기
          </Text>
        </Pressable>

        <Pressable
          role="button"
          style={[styles.textButton, styles.changeButton]}
          onPress={() => router.push("/student/find-teacher?change=1")}
        >
          <Text style={styles.changeText}>선생님 변경하기</Text>
        </Pressable>
      </View>
    ) : (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>내 수업 준비</Text>
        <Text style={styles.cardDesc}>
          선생님께 등록 요청을 보내고 수업 정보를 관리해요.
        </Text>

        <Pressable
          style={styles.button}
          onPress={() => router.push("/student/find-teacher")}
        >
          <Text style={styles.buttonText}>선생님 찾고 등록 요청하기</Text>
        </Pressable>
      </View>
    ),
    tuition: home?.tuitions.length ? (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>💳 과정 수업료</Text>
        <Text style={styles.cardDesc}>
          과정을 처음 등록할 때 한 번만 내요.
        </Text>
        {home.tuitions.map((tuition) => (
          <PayBox
            key={tuition.id}
            label={`${tuition.course_name} · ${tuition.teacher_name ?? ""} 선생님`}
            fee={tuition.fee}
            payUrl={tuition.pay_url}
            sent={!!tuition.sent_at}
            busy={sendingId !== null}
            onSent={() => void tellTuitionSent(tuition.id)}
          />
        ))}
      </View>
    ) : null,
    schedule: home?.schedules.length ? (
      <View style={styles.card}>
        <Text style={[styles.cardTitle, styles.listTitle]}>
          📅 내 일정 신청
        </Text>
        {home.schedules.map((schedule) => (
          <RequestRow key={schedule.id} request={schedule} as="student" />
        ))}
      </View>
    ) : null,
    task: tasks.length > 0 ? (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🎯 수행 과제</Text>

        {courseName ? (
          <Text style={styles.courseName}>{courseName}</Text>
        ) : null}

        <View style={styles.progressBox}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressText}>
              {completedCount} / {totalCount} 완료
            </Text>
            <Text style={styles.progressPercent}>{progressPercent}%</Text>
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[styles.progressFill, { width: `${progressPercent}%` }]}
            />
          </View>
        </View>

        {/* 스크롤을 끈 FlatList는 웹에서 그 위의 터치 스크롤을 막는다. */}
        {tasks.map((item) => {
          const isDone = item.status === "done";
          const isPending = item.status === "pending_approval";

          return (
            <View key={item.id} style={styles.taskItem}>
              <Text style={styles.taskCheck}>
                {isDone ? "✅" : isPending ? "⏳" : "⬜"}
              </Text>

              <View style={styles.taskContent}>
                <Text style={styles.taskTitle}>
                  {item.title}
                </Text>

                {item.target_value ? (
                  <Text style={styles.taskMeta}>
                    기준: {item.target_value}
                  </Text>
                ) : null}

                {item.description ? (
                  <Text style={styles.taskDesc}>
                    {item.description}
                  </Text>
                ) : null}

                {item.status === "todo" ? (
                  <Pressable
                    style={[
                      styles.taskRequestButton,
                      requestingTaskId === item.id && styles.disabledButton,
                    ]}
                    onPress={() => requestTaskApproval(item.id)}
                    disabled={requestingTaskId === item.id}
                  >
                    <Text style={styles.taskRequestText}>
                      {requestingTaskId === item.id
                        ? "요청 중..."
                        : "완료 승인 요청"}
                    </Text>
                  </Pressable>
                ) : null}

                {item.status === "pending_approval" ? (
                  <Text style={styles.pendingTaskText}>
                    선생님 확인 중이에요
                  </Text>
                ) : null}

                {item.status === "done" ? (
                  <Text style={styles.doneTaskText}>승인 완료</Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    ) : (
      <View style={styles.emptyTaskCard}>
        <Text style={styles.emptyEmoji}>🌊</Text>
        <Text style={styles.emptyTaskTitle}>
          아직 배정된 수행 과제가 없어요.
        </Text>
        <Text style={styles.emptyTaskText}>
          선생님이 등록 요청을 승인하면 신청 과정에 맞는 과제가 자동으로
          배정돼요.
        </Text>
      </View>
    ),
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      scrollEnabled={!holding}
    >
      <OceanHeader
        title="학생 홈"
        text={
          profile?.name
            ? `${profile.name}님, 오늘도 안전하게 다이빙해요!`
            : "오늘도 안전하게 다이빙해요!"
        }
      >
        <InviteButton admin={!!profile?.is_admin} />
        <Pressable
          role="button"
          style={styles.settingsButton}
          onPress={() => router.push("/settings")}
        >
          <Text style={styles.settingsText}>설정</Text>
        </Pressable>
      </OceanHeader>

      <PushPrompt role="student" onAsked={askProfile} />

      {ordering ? (
        <HomeOrder
          order={order}
          onHold={setHolding}
          onClose={() => setOrdering(false)}
          onSaved={(saved) => {
            setHome((now) => now && { ...now, order: saved });
            setOrdering(false);
          }}
        />
      ) : (
        <>
          {profile?.is_admin ? <RoleSwitch role="student" /> : null}
          <WebPushCard ask />
          <AdminCard />

          {loadError ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>정보를 불러오지 못했어요</Text>
              <Text style={styles.cardDesc}>{loadError}</Text>
              <Pressable
                style={styles.button}
                onPress={() => void loadStudentHome()}
              >
                <Text style={styles.buttonText}>다시 불러오기</Text>
              </Pressable>
            </View>
          ) : null}

          {pendingRequest ? (
            <View style={styles.pendingBanner}>
              <Text style={styles.pendingEmoji}>💌</Text>
              <View style={styles.pendingContent}>
                <Text style={styles.pendingTitle}>등록 요청 확인 중</Text>
                <Text style={styles.pendingText}>
                  {pendingRequest.teacher_name ?? "선생님"} 선생님이 요청을 확인
                  중이에요.
                </Text>
                <Text style={styles.pendingSubText}>
                  신청 과정: {pendingRequest.course_name}
                </Text>
                {teacher ? (
                  <Text style={styles.pendingSubText}>
                    수락하면 선생님이 바뀌어요. 그때까지는 지금 선생님과 그대로예요.
                  </Text>
                ) : null}
                <Pressable
                  role="button"
                  style={styles.textButton}
                  onPress={cancelRequest}
                >
                  <Text style={styles.cancelText}>요청 취소</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {home ? (
            <Pressable
              role="button"
              style={styles.orderButton}
              onPress={() => setOrdering(true)}
            >
              <Text style={styles.orderText}>↕ 순서 바꾸기</Text>
            </Pressable>
          ) : null}

          {order.map((name) => (
            <Fragment key={name}>{sections[name]}</Fragment>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  settingsButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  settingsText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  center: {
    flex: 1,
    backgroundColor: P.mist,
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    flex: 1,
    backgroundColor: P.mist,
  },
  content: {
    padding: 24,
    paddingTop: 0,
    paddingBottom: 40,
  },
  orderButton: {
    alignSelf: "flex-end",
    minHeight: 44,
    marginTop: -8,
    justifyContent: "center",
  },
  orderText: {
    fontSize: 14,
    fontWeight: "600",
    color: P.muted,
  },
  listTitle: {
    marginBottom: 12,
  },
  loadingText: {
    marginTop: 12,
    color: P.muted,
    fontWeight: "500",
  },
  pendingBanner: {
    backgroundColor: "#FFF7D6",
    borderWidth: 1,
    borderColor: "#FFE59A",
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    flexDirection: "row",
    gap: 10,
  },
  pendingEmoji: {
    fontSize: 24,
  },
  pendingContent: {
    flex: 1,
  },
  pendingTitle: {
    color: "#8A6A00",
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 4,
  },
  pendingText: {
    color: "#8A6A00",
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
  },
  pendingSubText: {
    marginTop: 4,
    color: "#9A7A0A",
    fontSize: 12,
    fontWeight: "500",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: P.line,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: P.ink,
    marginBottom: 8,
  },
  cardDesc: {
    fontSize: 14,
    color: P.muted,
    lineHeight: 21,
    marginBottom: 16,
  },
  teacherName: {
    fontSize: 18,
    fontWeight: "700",
    color: P.ink,
    marginBottom: 8,
  },
  teacherInfo: {
    fontSize: 14,
    color: P.muted,
    fontWeight: "500",
    marginBottom: 5,
  },
  button: {
    height: 54,
    borderRadius: 14,
    backgroundColor: P.teal,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  textButton: {
    minHeight: 44,
    justifyContent: "center",
  },
  cancelText: {
    color: "#8A6A00",
    fontSize: 14,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  changeButton: {
    marginTop: 6,
    alignItems: "center",
  },
  changeText: {
    color: P.muted,
    fontSize: 14,
    fontWeight: "600",
  },
  quietButton: {
    marginTop: 8,
    backgroundColor: P.tint,
  },
  quietText: {
    color: P.ink,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  courseName: {
    fontSize: 15,
    fontWeight: "700",
    color: P.teal,
    marginBottom: 12,
  },
  progressBox: {
    backgroundColor: P.mist,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  progressText: {
    fontSize: 14,
    fontWeight: "700",
    color: P.ink,
  },
  progressPercent: {
    fontSize: 14,
    fontWeight: "700",
    color: P.teal,
  },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: P.tint,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: P.aqua,
  },
  taskItem: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: P.line,
  },
  taskCheck: {
    fontSize: 20,
    marginTop: 1,
  },
  taskContent: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: P.ink,
  },
  taskMeta: {
    marginTop: 4,
    fontSize: 13,
    color: P.teal,
    fontWeight: "600",
  },
  taskDesc: {
    marginTop: 4,
    fontSize: 13,
    color: P.muted,
    lineHeight: 19,
  },
  taskRequestButton: {
    alignSelf: "flex-start",
    marginTop: 10,
    backgroundColor: P.teal,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  taskRequestText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  pendingTaskText: {
    alignSelf: "flex-start",
    marginTop: 10,
    backgroundColor: "#FFF7D6",
    color: "#8A6A00",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    fontSize: 13,
    fontWeight: "700",
  },
  doneTaskText: {
    alignSelf: "flex-start",
    marginTop: 10,
    backgroundColor: "#E8F8EF",
    color: "#208A55",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    fontSize: 13,
    fontWeight: "700",
  },
  disabledButton: {
    opacity: 0.6,
  },
  emptyTaskCard: {
    marginBottom: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: P.line,
  },
  emptyEmoji: {
    fontSize: 42,
    marginBottom: 8,
  },
  emptyTaskTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: P.ink,
    marginBottom: 6,
  },
  emptyTaskText: {
    fontSize: 13,
    color: P.muted,
    fontWeight: "500",
    textAlign: "center",
    lineHeight: 20,
  },
});
