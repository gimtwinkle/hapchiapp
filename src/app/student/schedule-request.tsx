import { Alert } from "@/lib/alert";
import { WebDateInput } from "@/components/web-date-input";
import { api, isSignedOut, messageOf } from "@/lib/api";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type Pool = {
  id: string;
  area: string;
  city: string | null;
  name: string;
  max_depth: number | null;
};

type TeacherPool = Pool & {
  pool_id: string;
  is_main: boolean;
  can_freediving: boolean;
  can_mermaid: boolean;
  can_scuba: boolean;
};

type ScheduleOptions = {
  teacher: { id: string; name: string | null } | null;
  pools: TeacherPool[];
};

type PoolSession = {
  id: string;
  pool_id: string;
  session_number: number;
  session_name: string;
  start_time: string | null;
  end_time: string | null;
  day_type: "all" | "weekday" | "weekend" | "holiday";
  note: string | null;
};

type LessonType = "freediving" | "mermaid" | "scuba";

const LESSON_OPTIONS: {
  value: LessonType;
  label: string;
  emoji: string;
}[] = [
  {
    value: "freediving",
    label: "프리다이빙",
    emoji: "🤿",
  },
  {
    value: "mermaid",
    label: "머메이드",
    emoji: "🧜‍♀️",
  },
  {
    value: "scuba",
    label: "스쿠버",
    emoji: "🫧",
  },
];

function formatTime(value: string | null): string {
  if (!value) {
    return "-";
  }

  return value.slice(0, 5);
}

function toDateText(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");

  return `${yyyy}-${mm}-${dd}`;
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export default function StudentScheduleRequestPage() {
  const [loading, setLoading] = useState(true);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [pageError, setPageError] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [teacherId, setTeacherId] = useState("");
  const [teacherName, setTeacherName] = useState("선생님");

  const [teacherPools, setTeacherPools] = useState<TeacherPool[]>([]);
  const [poolSessions, setPoolSessions] = useState<PoolSession[]>([]);

  const [selectedPoolId, setSelectedPoolId] = useState("");
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [selectedLessonType, setSelectedLessonType] =
    useState<LessonType>("freediving");

  const [lessonDate, setLessonDate] = useState("");
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [memo, setMemo] = useState("");

  useEffect(() => {
    void loadScheduleRequestPage();
  }, []);

  useEffect(() => {
    if (!selectedPoolId) {
      setPoolSessions([]);
      setSelectedSessionId("");
      setSessionError(null);
      return;
    }

    void loadPoolSessions(selectedPoolId);
  }, [selectedPoolId]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace("/student");
  };

  const handleDateChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === "android") {
      setShowDatePicker(false);
    }

    if (!date || event.type === "dismissed") {
      return;
    }

    setSelectedDate(date);

    setLessonDate(toDateText(date));
  };

  const loadScheduleRequestPage = async () => {
    try {
      setLoading(true);
      setPageError(null);

      setTeacherId("");
      setTeacherName("선생님");
      setTeacherPools([]);
      setPoolSessions([]);
      setSelectedPoolId("");
      setSelectedSessionId("");

      const { teacher, pools } =
        await api<ScheduleOptions>("/student/schedule");

      if (!teacher) {
        setPageError("현재 학생에게 등록된 선생님을 찾지 못했어요.");
        return;
      }

      setTeacherId(teacher.id);
      setTeacherName(teacher.name ?? "선생님");
      setTeacherPools(pools);

      const defaultPool =
        pools.find((item) => item.is_main) ?? pools[0];

      if (!defaultPool) {
        return;
      }

      setSelectedPoolId(defaultPool.pool_id);

      if (defaultPool.can_freediving) {
        setSelectedLessonType("freediving");
      } else if (defaultPool.can_mermaid) {
        setSelectedLessonType("mermaid");
      } else if (defaultPool.can_scuba) {
        setSelectedLessonType("scuba");
      }
    } catch (error) {
      if (isSignedOut(error)) {
        router.replace("/auth/login");
        return;
      }

      setPageError(messageOf(error));
    } finally {
      setLoading(false);
    }
  };

  const loadPoolSessions = async (poolId: string) => {
    try {
      setSessionLoading(true);
      setSessionError(null);
      setPoolSessions([]);
      setSelectedSessionId("");

      const sessions = await api<PoolSession[]>(`/pools/${poolId}/sessions`);

      setPoolSessions(sessions);

      if (sessions.length === 1) {
        setSelectedSessionId(sessions[0].id);
      }
    } catch (error) {
      setSessionError(messageOf(error));
    } finally {
      setSessionLoading(false);
    }
  };

  const selectedTeacherPool = useMemo(() => {
    return teacherPools.find((item) => item.pool_id === selectedPoolId);
  }, [teacherPools, selectedPoolId]);

  const selectedSession = useMemo(() => {
    return poolSessions.find((item) => item.id === selectedSessionId);
  }, [poolSessions, selectedSessionId]);

  const availableLessonOptions = useMemo(() => {
    if (!selectedTeacherPool) {
      return [];
    }

    return LESSON_OPTIONS.filter((option) => {
      switch (option.value) {
        case "freediving":
          return selectedTeacherPool.can_freediving;

        case "mermaid":
          return selectedTeacherPool.can_mermaid;

        case "scuba":
          return selectedTeacherPool.can_scuba;

        default:
          return false;
      }
    });
  }, [selectedTeacherPool]);

  useEffect(() => {
    if (availableLessonOptions.length === 0) {
      return;
    }

    const currentTypeIsAvailable = availableLessonOptions.some(
      (option) => option.value === selectedLessonType
    );

    if (!currentTypeIsAvailable) {
      setSelectedLessonType(availableLessonOptions[0].value);
    }
  }, [availableLessonOptions, selectedLessonType]);

  const handleSelectPool = (poolId: string) => {
    if (poolId === selectedPoolId) {
      return;
    }

    setSelectedPoolId(poolId);
    setSelectedSessionId("");
  };

  const submitScheduleRequest = async () => {
    if (submitting) {
      return;
    }

    if (!teacherId) {
      Alert.alert("선생님 정보 없음", "등록된 선생님 정보를 찾지 못했어요.");
      return;
    }

    if (!selectedPoolId) {
      Alert.alert("풀장 선택", "수업받을 풀장을 선택해 주세요.");
      return;
    }

    if (availableLessonOptions.length === 0) {
      Alert.alert(
        "수업 종류 없음",
        "선택한 풀장에서 가능한 수업 종류가 없어요."
      );
      return;
    }

    const trimmedDate = lessonDate.trim();

    if (!trimmedDate) {
      Alert.alert("날짜 입력", "희망 날짜를 입력해 주세요.");
      return;
    }

    if (!isValidDate(trimmedDate)) {
      Alert.alert("날짜 확인", "날짜를 YYYY-MM-DD 형식으로 입력해 주세요.");
      return;
    }

    // 웹 날짜 입력창은 min보다 이른 날짜도 직접 입력할 수 있다.
    if (trimmedDate < toDateText(new Date())) {
      Alert.alert("날짜 확인", "오늘 이후의 날짜를 선택해 주세요.");
      return;
    }

    if (poolSessions.length > 0 && !selectedSession) {
      Alert.alert("이용 시간 선택", "희망하는 이용 부수를 선택해 주세요.");
      return;
    }

    try {
      setSubmitting(true);

      const { pushed } = await api<{ pushed: boolean }>("/schedule-requests", {
        body: {
          poolId: selectedPoolId,
          lessonType: selectedLessonType,
          date: trimmedDate,
          sessionId: selectedSession?.id ?? "",
          memo,
        },
      });

      Alert.alert(
        "일정 요청이 완료되었어요 📅",
        pushed
          ? `${teacherName} 선생님께 알림을 보냈어요.\n\n선생님이 일정 요청을 확인하고 승인할 때까지 기다려 주세요.\n\n알림을 켜 두면 승인 또는 거절 결과도 알려드려요.`
          : `${teacherName} 선생님께 일정 요청이 정상적으로 등록되었어요.\n\n선생님이 알림을 켜지 않아 바로 알리지는 못했지만, 선생님 홈의 일정 요청 목록에서 확인할 수 있어요.\n\n선생님이 요청을 확인할 때까지 기다려 주세요.`,
        [
          {
            text: "확인",
            onPress: () => {
              router.replace("/student");
            },
          },
        ]
      );
    } catch (error) {
      if (isSignedOut(error)) {
        router.replace("/auth/login");
        return;
      }

      Alert.alert("일정 요청 실패", messageOf(error));
    } finally {
      setSubmitting(false);
    }
  };

  const submitDisabled =
    submitting ||
    !teacherId ||
    !selectedPoolId ||
    !lessonDate.trim() ||
    availableLessonOptions.length === 0 ||
    (poolSessions.length > 0 && !selectedSessionId);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#34B6D8" />

        <Text style={styles.loadingText}>일정 요청 정보를 불러오는 중...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable style={styles.backButton} onPress={handleBack}>
        <Text style={styles.backText}>← 뒤로</Text>
      </Pressable>

      <Text style={styles.emoji}>📅</Text>
      <Text style={styles.title}>일정 요청</Text>

      <Text style={styles.description}>
        {teacherName}에게 원하는 풀장과 이용 시간을 요청해 주세요.
      </Text>

      {pageError ? (
        <View style={styles.errorCard}>
          <Text style={styles.emptyEmoji}>⚠️</Text>

          <Text style={styles.errorTitle}>정보를 불러오지 못했어요</Text>

          <Text style={styles.errorDescription}>{pageError}</Text>

          <Pressable
            style={styles.retryButton}
            onPress={() => void loadScheduleRequestPage()}
          >
            <Text style={styles.retryButtonText}>다시 불러오기</Text>
          </Pressable>
        </View>
      ) : teacherPools.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyEmoji}>🏊‍♀️</Text>

          <Text style={styles.emptyTitle}>등록된 활동 풀장이 없어요</Text>

          <Text style={styles.emptyDescription}>
            {teacherName}이 등록한 활동 풀장을 찾지 못했어요.
          </Text>

          <Pressable
            style={styles.retryButton}
            onPress={() => void loadScheduleRequestPage()}
          >
            <Text style={styles.retryButtonText}>다시 불러오기</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.teacherCard}>
            <View style={styles.teacherIcon}>
              <Text style={styles.teacherIconText}>👩‍🏫</Text>
            </View>

            <View style={styles.teacherInfo}>
              <Text style={styles.teacherLabel}>일정을 요청할 선생님</Text>

              <Text style={styles.teacherName}>{teacherName}</Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>1. 수업 풀장 선택</Text>

            <Text style={styles.sectionDescription}>
              선생님이 등록한 활동 풀장만 표시돼요.
            </Text>

            {teacherPools.map((item) => {
              const isSelected = selectedPoolId === item.pool_id;

              return (
                <Pressable
                  key={item.id}
                  style={[
                    styles.poolCard,
                    isSelected && styles.poolCardSelected,
                  ]}
                  onPress={() => handleSelectPool(item.pool_id)}
                >
                  <View
                    style={[
                      styles.radioOuter,
                      isSelected && styles.radioOuterSelected,
                    ]}
                  >
                    {isSelected ? <View style={styles.radioInner} /> : null}
                  </View>

                  <View style={styles.poolInfo}>
                    <View style={styles.poolTitleRow}>
                      <Text style={styles.poolName}>{item.name}</Text>

                      {item.is_main ? (
                        <View style={styles.mainBadge}>
                          <Text style={styles.mainBadgeText}>대표</Text>
                        </View>
                      ) : null}
                    </View>

                    <Text style={styles.poolMeta}>
                      {item.area}
                      {item.city ? ` · ${item.city}` : ""}
                      {" · 수심 "}
                      {item.max_depth ? `${item.max_depth}m` : "-"}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>2. 희망 이용 시간</Text>

            <Text style={styles.sectionDescription}>
              선택한 풀장의 이용 부수를 선택해 주세요.
            </Text>

            {sessionLoading ? (
              <View style={styles.loadingCard}>
                <ActivityIndicator size="small" color="#34B6D8" />

                <Text style={styles.loadingCardText}>
                  이용 시간을 불러오는 중...
                </Text>
              </View>
            ) : sessionError ? (
              <View style={styles.sessionErrorCard}>
                <Text style={styles.sessionErrorTitle}>
                  이용 시간 조회 실패
                </Text>

                <Text style={styles.sessionErrorText}>{sessionError}</Text>

                <Pressable
                  style={styles.smallRetryButton}
                  onPress={() => void loadPoolSessions(selectedPoolId)}
                >
                  <Text style={styles.smallRetryButtonText}>다시 불러오기</Text>
                </Pressable>
              </View>
            ) : poolSessions.length > 0 ? (
              <View style={styles.sessionList}>
                {poolSessions.map((session) => {
                  const isSelected = selectedSessionId === session.id;

                  return (
                    <Pressable
                      key={session.id}
                      style={[
                        styles.sessionCard,
                        isSelected && styles.sessionCardSelected,
                      ]}
                      onPress={() => setSelectedSessionId(session.id)}
                    >
                      <View
                        style={[
                          styles.sessionNameBox,
                          isSelected && styles.sessionNameBoxSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.sessionName,
                            isSelected && styles.sessionNameSelected,
                          ]}
                        >
                          {session.session_name}
                        </Text>
                      </View>

                      <View style={styles.sessionInfo}>
                        <Text
                          style={[
                            styles.sessionTime,
                            isSelected && styles.sessionTimeSelected,
                          ]}
                        >
                          {formatTime(session.start_time)}
                          {" ~ "}
                          {formatTime(session.end_time)}
                        </Text>

                        {session.note ? (
                          <Text style={styles.sessionNote}>{session.note}</Text>
                        ) : null}
                      </View>

                      <View
                        style={[
                          styles.sessionRadio,
                          isSelected && styles.radioOuterSelected,
                        ]}
                      >
                        {isSelected ? <View style={styles.radioInner} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <View style={styles.manualCard}>
                <Text style={styles.manualEmoji}>💬</Text>

                <View style={styles.flex}>
                  <Text style={styles.manualTitle}>시간 협의</Text>

                  <Text style={styles.manualText}>
                    등록된 이용 부수 정보가 없어 선생님과 시간을 협의해요.
                  </Text>
                </View>
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>3. 수업 종류 선택</Text>

            {availableLessonOptions.length > 0 ? (
              <View style={styles.lessonGrid}>
                {availableLessonOptions.map((option) => {
                  const isSelected = selectedLessonType === option.value;

                  return (
                    <Pressable
                      key={option.value}
                      style={[
                        styles.lessonButton,
                        isSelected && styles.lessonButtonSelected,
                      ]}
                      onPress={() => setSelectedLessonType(option.value)}
                    >
                      <Text style={styles.lessonEmoji}>{option.emoji}</Text>

                      <Text
                        style={[
                          styles.lessonText,
                          isSelected && styles.lessonTextSelected,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <View style={styles.noticeCard}>
                <Text style={styles.noticeText}>
                  선택한 풀장에서 가능한 수업 종류가 설정되지 않았어요.
                </Text>
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>4. 수업 날짜</Text>

            {Platform.OS === "web" ? (
              <WebDateInput
                value={lessonDate}
                min={toDateText(new Date())}
                onChange={setLessonDate}
              />
            ) : (
              <Pressable
                style={styles.selectBox}
                onPress={() => setShowDatePicker(true)}
              >
                <Text style={styles.selectText}>
                  {selectedDate.toLocaleDateString("ko-KR", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    weekday: "short",
                  })}
                </Text>

                <Text style={styles.calendarIcon}>📅</Text>
              </Pressable>
            )}

            {showDatePicker && (
              <DateTimePicker
                value={selectedDate}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                minimumDate={new Date()}
                onChange={handleDateChange}
                locale="ko-KR"
              />
            )}

            {Platform.OS === "ios" && showDatePicker && (
              <Pressable
                style={styles.dateConfirmButton}
                onPress={() => setShowDatePicker(false)}
              >
                <Text style={styles.dateConfirmText}>선택 완료</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>5. 전달할 내용</Text>

            <TextInput
              value={memo}
              onChangeText={setMemo}
              placeholder="선생님께 전달할 요청사항을 적어 주세요."
              placeholderTextColor="#9AB3BC"
              style={[styles.input, styles.memoInput]}
              multiline
              textAlignVertical="top"
              maxLength={500}
            />

            <Text style={styles.memoCount}>{memo.length}/500</Text>
          </View>

          <Pressable
            style={[
              styles.submitButton,
              submitDisabled && styles.submitButtonDisabled,
            ]}
            onPress={() => void submitScheduleRequest()}
            disabled={submitDisabled}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitButtonText}>
                선생님께 일정 요청하기
              </Text>
            )}
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: "#EAF9FF",
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    flex: 1,
    backgroundColor: "#EAF9FF",
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 48,
  },
  flex: {
    flex: 1,
  },
  loadingText: {
    marginTop: 12,
    color: "#5C7C89",
    fontWeight: "700",
  },
  backButton: {
    alignSelf: "flex-start",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    marginBottom: 18,
  },
  backText: {
    color: "#31515C",
    fontWeight: "800",
  },
  emoji: {
    fontSize: 48,
    textAlign: "center",
    marginBottom: 8,
  },
  title: {
    fontSize: 30,
    fontWeight: "900",
    color: "#1F4E5F",
    textAlign: "center",
  },
  description: {
    marginTop: 8,
    marginBottom: 22,
    fontSize: 15,
    lineHeight: 22,
    color: "#5C7C89",
    fontWeight: "600",
    textAlign: "center",
  },
  teacherCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: "#D8F1F8",
    flexDirection: "row",
    alignItems: "center",
  },
  teacherIcon: {
    width: 48,
    height: 48,
    borderRadius: 17,
    backgroundColor: "#E8F8FC",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  teacherIconText: {
    fontSize: 25,
  },
  teacherInfo: {
    flex: 1,
  },
  teacherLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#7B98A2",
  },
  teacherName: {
    marginTop: 3,
    fontSize: 17,
    fontWeight: "900",
    color: "#31515C",
  },
  section: {
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#1F4E5F",
    marginBottom: 7,
  },
  sectionDescription: {
    fontSize: 13,
    fontWeight: "700",
    color: "#7B98A2",
    marginBottom: 12,
  },
  poolCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#D8F1F8",
    padding: 15,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  poolCardSelected: {
    backgroundColor: "#F7FDFF",
    borderColor: "#34B6D8",
    borderWidth: 2,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#B5D7E0",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  sessionRadio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#B5D7E0",
    alignItems: "center",
    justifyContent: "center",
  },
  radioOuterSelected: {
    borderColor: "#34B6D8",
  },
  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: "#34B6D8",
  },
  poolInfo: {
    flex: 1,
  },
  poolTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 7,
  },
  poolName: {
    fontSize: 15,
    fontWeight: "900",
    color: "#31515C",
    flexShrink: 1,
  },
  poolMeta: {
    marginTop: 5,
    fontSize: 13,
    fontWeight: "700",
    color: "#6B8B97",
  },
  mainBadge: {
    backgroundColor: "#34B6D8",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  mainBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "900",
  },
  loadingCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: "#D8F1F8",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  loadingCardText: {
    marginLeft: 10,
    fontSize: 13,
    fontWeight: "800",
    color: "#6B8B97",
  },
  sessionList: {
    gap: 10,
  },
  sessionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#D8F1F8",
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
  },
  sessionCardSelected: {
    backgroundColor: "#F4FCFF",
    borderColor: "#34B6D8",
    borderWidth: 2,
  },
  sessionNameBox: {
    minWidth: 58,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#E8F8FC",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    paddingHorizontal: 8,
  },
  sessionNameBoxSelected: {
    backgroundColor: "#34B6D8",
  },
  sessionName: {
    fontSize: 14,
    fontWeight: "900",
    color: "#1F8FB0",
  },
  sessionNameSelected: {
    color: "#FFFFFF",
  },
  sessionInfo: {
    flex: 1,
  },
  sessionTime: {
    fontSize: 15,
    fontWeight: "900",
    color: "#31515C",
  },
  sessionTimeSelected: {
    color: "#1F8FB0",
  },
  sessionNote: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: "#7B98A2",
  },
  sessionErrorCard: {
    backgroundColor: "#FFF4F4",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#FFD3D3",
    padding: 16,
  },
  sessionErrorTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#C74848",
  },
  sessionErrorText: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "700",
    color: "#A75D5D",
  },
  smallRetryButton: {
    alignSelf: "flex-start",
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  smallRetryButtonText: {
    fontSize: 12,
    fontWeight: "900",
    color: "#C74848",
  },
  manualCard: {
    backgroundColor: "#FFF9E9",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#FFE5A3",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
  },
  manualEmoji: {
    fontSize: 27,
    marginRight: 12,
  },
  manualTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: "#6F581E",
  },
  manualText: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "700",
    color: "#927835",
  },
  lessonGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  lessonButton: {
    minWidth: 104,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D8F1F8",
    paddingHorizontal: 15,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  lessonButtonSelected: {
    backgroundColor: "#34B6D8",
    borderColor: "#34B6D8",
  },
  lessonEmoji: {
    fontSize: 24,
    marginBottom: 5,
  },
  lessonText: {
    fontSize: 13,
    fontWeight: "900",
    color: "#31515C",
  },
  lessonTextSelected: {
    color: "#FFFFFF",
  },
  noticeCard: {
    backgroundColor: "#FFF9E9",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#FFE7A8",
    padding: 16,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "700",
    color: "#806522",
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#D8F1F8",
    paddingHorizontal: 15,
    paddingVertical: Platform.OS === "web" ? 14 : 13,
    fontSize: 15,
    fontWeight: "700",
    color: "#31515C",
  },
  inputHelp: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: "700",
    color: "#8AA5AF",
  },
  memoInput: {
    minHeight: 120,
    paddingTop: 14,
  },
  memoCount: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: "700",
    color: "#8AA5AF",
    textAlign: "right",
  },
  submitButton: {
    minHeight: 56,
    backgroundColor: "#34B6D8",
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  submitButtonDisabled: {
    opacity: 0.45,
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 26,
    borderWidth: 1,
    borderColor: "#D8F1F8",
    alignItems: "center",
  },
  errorCard: {
    backgroundColor: "#FFF8F8",
    borderRadius: 24,
    padding: 26,
    borderWidth: 1,
    borderColor: "#FFD4D4",
    alignItems: "center",
  },
  emptyEmoji: {
    fontSize: 42,
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#31515C",
    textAlign: "center",
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#B94747",
    textAlign: "center",
  },
  emptyDescription: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "700",
    color: "#7B98A2",
    textAlign: "center",
  },
  errorDescription: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "700",
    color: "#9B6666",
    textAlign: "center",
  },
  retryButton: {
    marginTop: 18,
    backgroundColor: "#E8F8FC",
    borderRadius: 15,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  retryButtonText: {
    color: "#1F8FB0",
    fontWeight: "900",
  },
  selectBox: {
    minHeight: 56,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D8F1F8",
    borderRadius: 18,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#31515C",
  },
  calendarIcon: {
    fontSize: 20,
  },
  dateConfirmButton: {
    height: 48,
    marginTop: 8,
    borderRadius: 14,
    backgroundColor: "#34B6D8",
    alignItems: "center",
    justifyContent: "center",
  },
  dateConfirmText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
  },
});
