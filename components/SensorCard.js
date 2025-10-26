import React from "react";
import { View, Text } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

export default function SensorCard({ name, label, value, unit, threshold }) {
  // PERBAIKAN: Validasi value dengan lebih ketat
  const safeValue = 
    typeof value === 'number' && 
    !isNaN(value) && 
    isFinite(value) 
      ? value 
      : 0;
  
  const status =
    safeValue > threshold ? "Bahaya" : safeValue > threshold * 0.7 ? "Waspada" : "Normal";
  const color =
    status === "Bahaya" ? "#ef4444" : status === "Waspada" ? "#facc15" : "#22c55e";

  const percentage = Math.min((safeValue / threshold) * 100, 100);
  
  const getGradientColors = () => {
    if (status === "Bahaya") return ["#1e1b1b", "#2d1414", "#1e1b1b"];
    if (status === "Waspada") return ["#2d2416", "#3d3119", "#2d2416"];
    return ["#1a1f36", "#1e2847", "#1a1f36"];
  };

  const getBorderColor = () => {
    if (status === "Bahaya") return "rgba(239, 68, 68, 0.3)";
    if (status === "Waspada") return "rgba(250, 204, 21, 0.3)";
    return "rgba(99, 102, 241, 0.2)";
  };

  const getProgressColors = () => {
    if (status === "Bahaya") return ["#ef4444", "#dc2626", "#b91c1c"];
    if (status === "Waspada") return ["#facc15", "#eab308", "#ca8a04"];
    return ["#6366f1", "#4f46e5", "#4338ca"];
  };

  const getStatusIcon = () => {
    if (status === "Bahaya") return "🚨";
    if (status === "Waspada") return "⚠️";
    return "✓";
  };

  return (
    <View
      style={{
        marginBottom: 16,
        borderRadius: 20,
        overflow: "hidden",
        shadowColor: color,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
      }}
    >
      <LinearGradient
        colors={getGradientColors()}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          padding: 20,
          borderWidth: 1,
          borderColor: getBorderColor(),
        }}
      >
        {/* Header */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: 4,
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: color,
                  marginRight: 8,
                }}
              />
              <Text
                style={{
                  color: "#ffffff",
                  fontSize: 20,
                  fontWeight: "800",
                  letterSpacing: 0.5,
                }}
              >
                {name}
              </Text>
            </View>
            <Text
              style={{
                color: "#94a3b8",
                fontSize: 13,
                fontWeight: "600",
                marginLeft: 16,
              }}
            >
              {label}
            </Text>
          </View>

          {/* Status Badge */}
          <View
            style={{
              backgroundColor: `${color}20`,
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: `${color}40`,
            }}
          >
            <Text
              style={{
                color: color,
                fontSize: 11,
                fontWeight: "700",
                letterSpacing: 0.5,
              }}
            >
              {getStatusIcon()} {status.toUpperCase()}
            </Text>
          </View>
        </View>

        {/* Value Display - PERBAIKAN DI SINI */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "baseline",
            marginBottom: 16,
          }}
        >
          <Text
            style={{
              color: "#ffffff",
              fontSize: 48,
              fontWeight: "800",
              letterSpacing: -1,
            }}
          >
            {safeValue.toFixed(1)}
          </Text>
          <Text
            style={{
              color: "#94a3b8",
              fontSize: 20,
              fontWeight: "600",
              marginLeft: 8,
            }}
          >
            {unit}
          </Text>
        </View>

        {/* Progress Bar */}
        <View style={{ marginBottom: 12 }}>
          <View
            style={{
              height: 8,
              backgroundColor: "rgba(15, 20, 25, 0.6)",
              borderRadius: 4,
              overflow: "hidden",
            }}
          >
            <LinearGradient
              colors={getProgressColors()}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{
                height: "100%",
                width: `${percentage}%`,
                borderRadius: 4,
              }}
            />
          </View>
        </View>

        {/* Threshold Info - PERBAIKAN DI SINI */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <View
              style={{
                width: 3,
                height: 12,
                backgroundColor: color,
                borderRadius: 2,
                marginRight: 6,
              }}
            />
            <Text
              style={{
                color: "#64748b",
                fontSize: 12,
                fontWeight: "600",
              }}
            >
              Threshold: {threshold} {unit}
            </Text>
          </View>

          <Text
            style={{
              color: safeValue > threshold ? color : "#22c55e",
              fontSize: 12,
              fontWeight: "700",
            }}
          >
            {safeValue > threshold
              ? `+${(safeValue - threshold).toFixed(1)}`
              : `${(threshold - safeValue).toFixed(1)} below`}
          </Text>
        </View>

        {/* Status Message */}
        {status !== "Normal" && (
          <View
            style={{
              marginTop: 12,
              backgroundColor: `${color}15`,
              padding: 12,
              borderRadius: 10,
              borderLeftWidth: 3,
              borderLeftColor: color,
            }}
          >
            <Text
              style={{
                color: color,
                fontSize: 12,
                fontWeight: "600",
              }}
            >
              {status === "Bahaya"
                ? `🚨 Kadar ${label} melebihi batas aman!`
                : `⚠️ Kadar ${label} mendekati batas, perlu perhatian!`}
            </Text>
          </View>
        )}
      </LinearGradient>
    </View>
  );
}