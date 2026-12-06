import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  Switch,
  KeyboardAvoidingView,
} from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useTasks } from "../../src/contexts/TasksContext";
import type { TaskPriority } from "../../src/types";
import { CalendarResultModal } from "../../src/components/CalendarResultModal";
import type { CalendarResult } from "../../src/services/tasks";

const PRIORITIES: { key: TaskPriority; label: string }[] = [
  { key: "low", label: "Low" },
  { key: "med", label: "Medium" },
  { key: "high", label: "High" },
];

export default function AddTaskScreen() {
  const { addTask } = useTasks();
  const [addToCalendar, setAddToCalendar] = useState(false);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("med");
  const [dueEnabled, setDueEnabled] = useState(false);
  const [dueAt, setDueAt] = useState(() => {
    const d = new Date();
    d.setHours(d.getHours() + 1, 0, 0, 0);
    return d;
  });
  const [remind, setRemind] = useState(true);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerMode, setPickerMode] = useState<"date" | "time">("date");
  const [submitting, setSubmitting] = useState(false);
  const [calendarResult, setCalendarResult] = useState<CalendarResult | null>(
    null,
  );

  const openDate = () => {
    setPickerMode("date");
    setShowPicker(true);
  };

  const openTime = () => {
    setPickerMode("time");
    setShowPicker(true);
  };

  const onPickerChange = (_: any, selected?: Date) => {
    if (Platform.OS === "android") setShowPicker(false);
    if (!selected) return;
    setDueAt(selected);
  };

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert("Error", "Please enter a title");
      return;
    }
    setSubmitting(true);
    try {
      const created = await addTask({
        title: title.trim(),
        notes: notes.trim() || undefined,
        priority,
        dueAt: dueEnabled ? dueAt : null,
        remind: dueEnabled ? remind : false,
        addToCalendar: dueEnabled ? addToCalendar : false,
      });
      const result = created?.calendarResult;
      if (
        result === "added" ||
        result === "unavailable" ||
        result === "failed"
      ) {
        setCalendarResult(result);
      } else {
        router.back();
      }
    } catch (e: any) {
      Alert.alert("Could not save", e?.message ?? "Try again");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-surface"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 56,
          paddingBottom: 40,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity
          onPress={() => router.back()}
          className="mb-6 h-10 w-10 items-center justify-center rounded-full bg-white"
        >
          <Ionicons name="close" size={22} color="#111827" />
        </TouchableOpacity>

        <Text className="mb-6 font-bold text-2xl text-ink">New task</Text>

        <View className="rounded-3xl bg-white px-5 py-6">
          <Text className="mb-1.5 text-sm font-medium text-ink">Title</Text>
          <TextInput
            className="mb-4 rounded-full bg-gray-100 px-5 py-3.5 text-base text-ink"
            placeholder="What needs doing?"
            placeholderTextColor="#9CA3AF"
            value={title}
            onChangeText={setTitle}
          />

          <Text className="mb-1.5 text-sm font-medium text-ink">
            Notes (optional)
          </Text>
          <TextInput
            className="mb-4 rounded-2xl bg-gray-100 px-5 py-3.5 text-base text-ink"
            placeholder="Details"
            placeholderTextColor="#9CA3AF"
            value={notes}
            onChangeText={setNotes}
            multiline
          />

          <Text className="mb-2 text-sm font-medium text-ink">Priority</Text>
          <View className="mb-4 flex-row flex-wrap gap-2">
            {PRIORITIES.map((p) => (
              <TouchableOpacity
                key={p.key}
                onPress={() => setPriority(p.key)}
                className={`rounded-full px-4 py-2 ${
                  priority === p.key ? "bg-primary" : "bg-gray-100"
                }`}
              >
                <Text
                  className={`text-sm font-semibold ${
                    priority === p.key ? "text-white" : "text-ink-muted"
                  }`}
                >
                  {p.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Due date */}
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-sm font-medium text-ink">Due date</Text>
            <Switch
              value={dueEnabled}
              onValueChange={setDueEnabled}
              trackColor={{ true: "#7C3AED", false: "#E5E7EB" }}
            />
          </View>

          {dueEnabled ? (
            <View className="mb-4">
              <View className="mb-2 flex-row gap-2">
                <TouchableOpacity
                  onPress={openDate}
                  className="flex-1 rounded-2xl bg-gray-100 px-4 py-3"
                >
                  <Text className="text-xs text-ink-muted">Date</Text>
                  <Text className="font-medium text-ink">
                    {dueAt.toLocaleDateString()}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={openTime}
                  className="flex-1 rounded-2xl bg-gray-100 px-4 py-3"
                >
                  <Text className="text-xs text-ink-muted">Time</Text>
                  <Text className="font-medium text-ink">
                    {dueAt.toLocaleTimeString(undefined, {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                </TouchableOpacity>
              </View>

              <View className="flex-row items-center justify-between py-1">
                <Text className="text-sm text-ink-muted">
                  Remind me at due time
                </Text>
                <Switch
                  value={remind}
                  onValueChange={setRemind}
                  trackColor={{ true: "#7C3AED", false: "#E5E7EB" }}
                />
              </View>

              <View className="mt-2 flex-row items-center justify-between py-1">
                <Text className="text-sm text-ink-muted">
                  Add to my calendar
                </Text>
                <Switch
                  value={addToCalendar}
                  onValueChange={setAddToCalendar}
                  trackColor={{ true: "#7C3AED", false: "#E5E7EB" }}
                />
              </View>
            </View>
          ) : null}

          {showPicker ? (
            <DateTimePicker
              value={dueAt}
              mode={pickerMode}
              minimumDate={new Date()}
              onChange={onPickerChange}
            />
          ) : null}

          {Platform.OS === "ios" && showPicker ? (
            <TouchableOpacity
              className="mb-4 items-center py-2"
              onPress={() => setShowPicker(false)}
            >
              <Text className="font-medium text-primary">Done</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            className={`items-center rounded-full bg-primary py-4 ${
              submitting ? "opacity-60" : ""
            }`}
            onPress={handleSave}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text className="font-semibold text-base text-white">
                Add task
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
      <CalendarResultModal
        result={calendarResult}
        taskTitle={title.trim()}
        dueAt={dueEnabled ? dueAt : null}
        onClose={() => {
          setCalendarResult(null);
          router.back();
        }}
      />
    </KeyboardAvoidingView>
  );
}
