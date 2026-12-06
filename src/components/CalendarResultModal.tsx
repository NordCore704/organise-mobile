import { Modal, View, Text, TouchableOpacity, Linking } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { CalendarResult } from "../services/tasks";

type Props = {
  /** Modal shows only for "added", "unavailable" and "failed". */
  result: CalendarResult | null;
  taskTitle: string;
  dueAt?: Date | null;
  onClose: () => void;
};

function formatWhen(d?: Date | null): string {
  if (!d) return "";
  const date = d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const time = d.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date} · ${time}`;
}

export function CalendarResultModal({
  result,
  taskTitle,
  dueAt,
  onClose,
}: Props) {
  const visible =
    result === "added" || result === "unavailable" || result === "failed";

  const content = (() => {
    switch (result) {
      case "added":
        return {
          icon: "checkmark-circle" as const,
          color: "#22C55E",
          heading: "Added to your calendar",
          body: `“${taskTitle}” is now in your calendar for ${formatWhen(dueAt)}.`,
          note: "This will only be stored in your calendar. It will not be shared with your family.",
        };
      case "unavailable":
        return {
          icon: "calendar-outline" as const,
          color: "#F59E0B",
          heading: "Task saved, but not added to calendar",
          body: "Calendar access is off, or no editable calendar was found on this phone.",
          note: "You can allow calendar access in your phone settings and try again.",
        };
      case "failed":
      default:
        return {
          icon: "alert-circle" as const,
          color: "#EF4444",
          heading: "Task saved, calendar event failed",
          body: "Something went wrong while adding the event to your calendar.",
          note: undefined,
        };
    }
  })();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        className="flex-1 items-center justify-center px-6"
        style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
      >
        <View className="w-full rounded-3xl bg-white px-6 py-7">
          <View className="mb-4 items-center">
            <Ionicons name={content.icon} size={52} color={content.color} />
          </View>

          <Text className="mb-2 text-center font-bold text-xl text-ink">
            {content.heading}
          </Text>
          <Text className="text-center text-base text-ink-muted">
            {content.body}
          </Text>
          {content.note ? (
            <Text className="mt-3 text-center text-sm text-ink-muted">
              {content.note}
            </Text>
          ) : null}

          {result === "unavailable" ? (
            <TouchableOpacity
              className="mt-5 items-center rounded-full bg-gray-100 py-3.5"
              onPress={() => {
                Linking.openSettings().catch(() => {});
              }}
            >
              <Text className="font-semibold text-base text-ink">
                Open settings
              </Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            className="mt-3 items-center rounded-full bg-primary py-4"
            onPress={onClose}
          >
            <Text className="font-semibold text-base text-white">Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}