import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Dimensions,
  ActivityIndicator,
  Modal,
  StatusBar,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LineChart } from "react-native-chart-kit";
import { LinearGradient } from "expo-linear-gradient";
import io from "socket.io-client";
import SensorCard from "./components/SensorCard";
import Constants from "expo-constants";

const screenWidth = Dimensions.get("window").width;

const { EXPO_PUBLIC_API_BASE_URL, EXPO_PUBLIC_SOCKET_URL } =
  Constants.expoConfig?.extra || process.env;

export default function App() {
  const [socket, setSocket] = useState(null);
  const [data, setData] = useState({ mq135_ppm: 0, mq7_ppm: 0 });
  const [chartData, setChartData] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [historyVisible, setHistoryVisible] = useState(false);
  const [testHistory, setTestHistory] = useState([]);

  const [form, setForm] = useState({
    nama: "",
    merk_motor: "",
    nama_motor: "",
    cc_motor: "",
    nomor_wa: "",
  });

  const [duration, setDuration] = useState(0);
  const durationRef = useRef(null);
  const testStart = useRef(null);

  // ===== SOCKET CONNECTION =====
  useEffect(() => {
    console.log('🔌 Connecting to:', EXPO_PUBLIC_SOCKET_URL);
    const newSocket = io(EXPO_PUBLIC_SOCKET_URL);
    setSocket(newSocket);

    newSocket.on("connect", () => {
      console.log("✅ Socket connected to", EXPO_PUBLIC_SOCKET_URL);
    });
    
    newSocket.on("connect_error", (error) => {
      console.error("❌ Socket connection error:", error.message);
      Alert.alert(
        "Koneksi Gagal",
        `Tidak dapat terhubung ke server WebSocket.\n\nURL: ${EXPO_PUBLIC_SOCKET_URL}\n\nPastikan server berjalan!`
      );
    });

    newSocket.on("connection-status", (status) => {
      console.log('Arduino status:', status);
      setIsConnected(status.connected);
    });

    newSocket.on("sensor-data", (newData) => {
      if (!newData || isNaN(newData.mq135_ppm) || isNaN(newData.mq7_ppm)) return;
      setData(newData);

      if (isTesting) {
        const time = new Date().toLocaleTimeString("id-ID", { hour12: false });
        setChartData((prev) => {
          const MQ135 = Number(newData.mq135_ppm);
          const MQ7 = Number(newData.mq7_ppm);
          const safeMQ135 =
            isFinite(MQ135) && !isNaN(MQ135) ? MQ135 : prev[prev.length - 1]?.MQ135 || 0;
          const safeMQ7 =
            isFinite(MQ7) && !isNaN(MQ7) ? MQ7 : prev[prev.length - 1]?.MQ7 || 0;
          return [...prev, { time, MQ135: safeMQ135, MQ7: safeMQ7 }].slice(-30);
        });
      }
    });

    return () => newSocket.close();
  }, [isTesting]);

  // ===== FETCH TEST HISTORY - FIXED =====
  const fetchTestHistory = async () => {
    try {
      setLoading(true);
      const url = `${EXPO_PUBLIC_API_BASE_URL}/tests`;
      console.log('📡 Fetching from:', url);
      
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      });

      // ✅ VALIDASI: Cek apakah response adalah JSON
      const contentType = res.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        const textResponse = await res.text();
        console.error('❌ Server tidak mengembalikan JSON:', textResponse.substring(0, 200));
        Alert.alert(
          'Error Server',
          `Server tidak merespons dengan benar.\n\nURL: ${url}\n\nPastikan:\n1. Server berjalan (node server.js)\n2. Port 3001 terbuka\n3. IP address benar`
        );
        return;
      }

      const json = await res.json();
      console.log('✅ Response:', json);

      if (json.success) {
        setTestHistory(json.data);
      } else {
        Alert.alert('Error', json.error || 'Gagal mengambil data');
      }
    } catch (e) {
      console.error('❌ Error fetching history:', e);
      Alert.alert(
        'Koneksi Gagal',
        `Tidak dapat terhubung ke server.\n\nURL: ${EXPO_PUBLIC_API_BASE_URL}\n\nPastikan:\n1. Server berjalan (node server.js)\n2. URL benar di .env\n3. Perangkat di jaringan yang sama`
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTestHistory();
  }, []);

  // ===== HANDLE START =====
  const handleStart = () => {
    if (!isConnected)
      return Alert.alert("Gagal", "Arduino belum terhubung!");

    setIsTesting(true);
    setChartData([]);
    testStart.current = Date.now();

    socket?.emit("start-test");
    durationRef.current = setInterval(() => {
      setDuration(Math.floor((Date.now() - testStart.current) / 1000));
    }, 1000);
  };

  // ===== HANDLE STOP =====
  const handleStop = () => {
    setIsTesting(false);
    socket?.emit("stop-test");
    clearInterval(durationRef.current);
    setFormVisible(true);
  };

  const formatDuration = (s) =>
    `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  // ===== HANDLE SAVE =====
  const handleSave = async () => {
    const { nama, merk_motor, nama_motor, cc_motor, nomor_wa } = form;
    if (!nama || !merk_motor || !nama_motor || !cc_motor || !nomor_wa)
      return Alert.alert("Lengkapi semua data!");

    if (chartData.length === 0)
      return Alert.alert("Belum ada data hasil tes!");

    try {
      setLoading(true);
      const avg_mq135 = (
        chartData.reduce((a, b) => a + b.MQ135, 0) / chartData.length
      ).toFixed(2);
      const avg_mq7 = (
        chartData.reduce((a, b) => a + b.MQ7, 0) / chartData.length
      ).toFixed(2);

      const response = await fetch(`${EXPO_PUBLIC_API_BASE_URL}/tests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          test_data: chartData,
          avg_mq135: +avg_mq135,
          avg_mq7: +avg_mq7,
          max_mq135: Math.max(...chartData.map((d) => d.MQ135)),
          max_mq7: Math.max(...chartData.map((d) => d.MQ7)),
          test_duration: duration,
        }),
      });

      const json = await response.json();
      
      if (json.success) {
        Alert.alert("Berhasil", "Data tes berhasil disimpan!");
        setFormVisible(false);
        fetchTestHistory();
        setForm({
          nama: "",
          merk_motor: "",
          nama_motor: "",
          cc_motor: "",
          nomor_wa: "",
        });
        setDuration(0);
      } else {
        Alert.alert("Error", json.error || "Gagal menyimpan data");
      }
    } catch (err) {
      console.error('Error saving:', err);
      Alert.alert("Error", err.message);
    } finally {
      setLoading(false);
    }
  };

  // ===== PRINT PDF - FIXED =====
  const handlePrint = async (test) => {
    try {
      const pdfUrl = `${EXPO_PUBLIC_API_BASE_URL}/tests/${test.id}/pdf`;
      console.log('📄 Opening PDF:', pdfUrl);

      const canOpen = await Linking.canOpenURL(pdfUrl);
      
      if (canOpen) {
        await Linking.openURL(pdfUrl);
        Alert.alert('Success', 'PDF dibuka di browser');
      } else {
        Alert.alert('Error', `Tidak dapat membuka URL:\n${pdfUrl}`);
      }
    } catch (err) {
      console.error('Error opening PDF:', err);
      Alert.alert('Error', err.message);
    }
  };

  // ===== DELETE TEST =====
  const handleDelete = async (id) => {
    Alert.alert("Konfirmasi", "Yakin ingin menghapus data ini?", [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          try {
            const res = await fetch(`${EXPO_PUBLIC_API_BASE_URL}/tests/${id}`, {
              method: "DELETE",
            });
            const json = await res.json();
            if (json.success) {
              Alert.alert("Berhasil", "Data berhasil dihapus!");
              fetchTestHistory();
            }
          } catch (err) {
            Alert.alert("Error", err.message);
          }
        },
      },
    ]);
  };

  const chartConfig = {
    backgroundGradientFrom: "#1a1f36",
    backgroundGradientTo: "#0f1419",
    color: (opacity = 1) => `rgba(99, 102, 241, ${opacity})`,
    labelColor: (opacity = 1) => `rgba(148, 163, 184, ${opacity})`,
    strokeWidth: 3,
    propsForDots: { r: "4", strokeWidth: "2", stroke: "#6366f1" },
    decimalPlaces: 0,
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0a0e1a" }}>
      <StatusBar barStyle="light-content" backgroundColor="#0a0e1a" />
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        {/* Header dengan Gradient */}
        <LinearGradient
          colors={["#1e293b", "#334155", "#1e293b"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            marginHorizontal: 16,
            marginTop: 16,
            padding: 20,
            borderRadius: 20,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
            elevation: 8,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: "#ffffff",
                  fontSize: 28,
                  fontWeight: "800",
                  letterSpacing: 0.5,
                }}
              >
                Monitor Emisi
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  marginTop: 8,
                  backgroundColor: isConnected
                    ? "rgba(34, 197, 94, 0.15)"
                    : "rgba(239, 68, 68, 0.15)",
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 20,
                  alignSelf: "flex-start",
                }}
              >
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: isConnected ? "#22c55e" : "#ef4444",
                    marginRight: 8,
                  }}
                />
                <Text
                  style={{
                    color: isConnected ? "#22c55e" : "#ef4444",
                    fontSize: 13,
                    fontWeight: "600",
                  }}
                >
                  {isConnected ? "Arduino Connected" : "Arduino Disconnected"}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => {
                fetchTestHistory();
                setHistoryVisible(true);
              }}
              style={{
                backgroundColor: "rgba(99, 102, 241, 0.2)",
                paddingHorizontal: 18,
                paddingVertical: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: "rgba(99, 102, 241, 0.3)",
              }}
            >
              <Text style={{ color: "#6366f1", fontWeight: "700", fontSize: 14 }}>
                📋 History
              </Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        {/* Control Button */}
        <View style={{ paddingHorizontal: 16, marginTop: 20 }}>
          {!isTesting ? (
            <TouchableOpacity
              onPress={handleStart}
              activeOpacity={0.8}
              style={{ borderRadius: 16, overflow: "hidden" }}
            >
              <LinearGradient
                colors={["#10b981", "#059669", "#047857"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  padding: 18,
                  alignItems: "center",
                  shadowColor: "#10b981",
                  shadowOffset: { width: 0, height: 6 },
                  shadowOpacity: 0.4,
                  shadowRadius: 10,
                  elevation: 10,
                }}
              >
                <Text
                  style={{
                    color: "white",
                    fontWeight: "700",
                    fontSize: 16,
                    letterSpacing: 0.5,
                  }}
                >
                  🚀 Mulai Pengetesan
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={handleStop}
              activeOpacity={0.8}
              style={{ borderRadius: 16, overflow: "hidden" }}
            >
              <LinearGradient
                colors={["#ef4444", "#dc2626", "#b91c1c"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  padding: 18,
                  alignItems: "center",
                  shadowColor: "#ef4444",
                  shadowOffset: { width: 0, height: 6 },
                  shadowOpacity: 0.4,
                  shadowRadius: 10,
                  elevation: 10,
                }}
              >
                <Text
                  style={{
                    color: "white",
                    fontWeight: "700",
                    fontSize: 16,
                    letterSpacing: 0.5,
                  }}
                >
                  ⏸️ Stop Pengetesan ({formatDuration(duration)})
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          )}
        </View>

        {/* Chart Section */}
        {isTesting && (
          <View
            style={{
              marginHorizontal: 16,
              marginTop: 20,
              backgroundColor: "#1a1f36",
              padding: 16,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: "rgba(99, 102, 241, 0.2)",
              shadowColor: "#6366f1",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.2,
              shadowRadius: 8,
              elevation: 6,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <View
                style={{
                  width: 4,
                  height: 20,
                  backgroundColor: "#6366f1",
                  borderRadius: 2,
                  marginRight: 10,
                }}
              />
              <Text
                style={{
                  color: "#ffffff",
                  fontSize: 18,
                  fontWeight: "700",
                }}
              >
                Real-time Monitoring
              </Text>
            </View>

            {chartData.length === 0 ? (
              <View
                style={{
                  alignItems: "center",
                  justifyContent: "center",
                  height: 220,
                }}
              >
                <ActivityIndicator size="large" color="#6366f1" />
                <Text
                  style={{
                    color: "#94a3b8",
                    marginTop: 12,
                    fontSize: 14,
                  }}
                >
                  Menunggu data sensor...
                </Text>
              </View>
            ) : (
              <View>
                <LineChart
                  data={{
                    labels: chartData
                      .filter((_, i) => i % 3 === 0)
                      .map((d) => d.time.slice(0, 5)),
                    datasets: [
                      {
                        data: chartData.map((d) =>
                          isFinite(d.MQ135) && !isNaN(d.MQ135) ? d.MQ135 : 0
                        ),
                        color: (opacity = 1) => `rgba(168, 85, 247, ${opacity})`,
                        strokeWidth: 3,
                      },
                      {
                        data: chartData.map((d) =>
                          isFinite(d.MQ7) && !isNaN(d.MQ7) ? d.MQ7 : 0
                        ),
                        color: (opacity = 1) => `rgba(239, 68, 68, ${opacity})`,
                        strokeWidth: 3,
                      },
                    ],
                    legend: ["MQ-135 (CO₂/NH₃)", "MQ-7 (CO)"],
                  }}
                  width={screenWidth - 64}
                  height={220}
                  chartConfig={chartConfig}
                  bezier
                  style={{ borderRadius: 12, marginTop: 8 }}
                />
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-around",
                    marginTop: 12,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <View
                      style={{
                        width: 12,
                        height: 12,
                        backgroundColor: "#a855f7",
                        borderRadius: 6,
                        marginRight: 6,
                      }}
                    />
                    <Text style={{ color: "#94a3b8", fontSize: 12 }}>
                      MQ-135
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <View
                      style={{
                        width: 12,
                        height: 12,
                        backgroundColor: "#ef4444",
                        borderRadius: 6,
                        marginRight: 6,
                      }}
                    />
                    <Text style={{ color: "#94a3b8", fontSize: 12 }}>MQ-7</Text>
                  </View>
                </View>
              </View>
            )}
          </View>
        )}

        {/* Sensor Cards */}
        <View style={{ paddingHorizontal: 16, marginTop: 20 }}>
          <SensorCard
            name="MQ-135"
            label="CO₂/NH₃"
            value={data.mq135_ppm}
            unit="ppm"
            threshold={400}
          />
          <SensorCard
            name="MQ-7"
            label="CO"
            value={data.mq7_ppm}
            unit="ppm"
            threshold={200}
          />
        </View>

        {/* Form Input */}
        {formVisible && (
          <View
            style={{
              marginHorizontal: 16,
              marginTop: 30,
              marginBottom: 20,
              backgroundColor: "#1a1f36",
              padding: 20,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: "rgba(99, 102, 241, 0.2)",
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 8,
              elevation: 6,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: 16,
              }}
            >
              <View
                style={{
                  width: 4,
                  height: 24,
                  backgroundColor: "#6366f1",
                  borderRadius: 2,
                  marginRight: 10,
                }}
              />
              <Text
                style={{
                  color: "#ffffff",
                  fontSize: 20,
                  fontWeight: "700",
                }}
              >
                Data Pemilik Kendaraan
              </Text>
            </View>

            {[
              { field: "nama", label: "Nama Lengkap", icon: "👤" },
              { field: "merk_motor", label: "Merk Motor", icon: "🏍️" },
              { field: "nama_motor", label: "Nama Motor", icon: "🔧" },
              { field: "cc_motor", label: "CC Motor", icon: "⚙️" },
              { field: "nomor_wa", label: "Nomor WhatsApp", icon: "📱" },
            ].map(({ field, label, icon }) => (
              <View key={field} style={{ marginBottom: 12 }}>
                <Text
                  style={{
                    color: "#94a3b8",
                    fontSize: 12,
                    marginBottom: 6,
                    fontWeight: "600",
                  }}
                >
                  {icon} {label}
                </Text>
                <TextInput
                  placeholder={label}
                  placeholderTextColor="#475569"
                  value={form[field]}
                  onChangeText={(text) => setForm({ ...form, [field]: text })}
                  style={{
                    backgroundColor: "#0f1419",
                    color: "white",
                    borderRadius: 12,
                    padding: 14,
                    borderWidth: 1,
                    borderColor: "rgba(148, 163, 184, 0.2)",
                    fontSize: 14,
                  }}
                  keyboardType={field === "cc_motor" ? "numeric" : "default"}
                />
              </View>
            ))}

            <TouchableOpacity
              onPress={handleSave}
              disabled={loading}
              activeOpacity={0.8}
              style={{
                borderRadius: 12,
                overflow: "hidden",
                marginTop: 8,
              }}
            >
              <LinearGradient
                colors={
                  loading
                    ? ["#64748b", "#475569"]
                    : ["#6366f1", "#4f46e5", "#4338ca"]
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  padding: 16,
                  alignItems: "center",
                }}
              >
                {loading ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text
                    style={{
                      color: "white",
                      fontWeight: "700",
                      fontSize: 15,
                    }}
                  >
                    💾 Simpan Data
                  </Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 20 }} />
      </ScrollView>

      {/* MODAL HISTORY */}
      <Modal visible={historyVisible} animationType="slide" transparent={true}>
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0, 0, 0, 0.85)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              backgroundColor: "#1a1f36",
              borderTopLeftRadius: 30,
              borderTopRightRadius: 30,
              paddingTop: 20,
              paddingHorizontal: 20,
              maxHeight: "90%",
              shadowColor: "#000",
              shadowOffset: { width: 0, height: -4 },
              shadowOpacity: 0.3,
              shadowRadius: 12,
              elevation: 12,
            }}
          >
            <View
              style={{
                width: 40,
                height: 5,
                backgroundColor: "#475569",
                borderRadius: 3,
                alignSelf: "center",
                marginBottom: 20,
              }}
            />

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 20,
              }}
            >
              <View>
                <Text
                  style={{
                    color: "#ffffff",
                    fontSize: 24,
                    fontWeight: "800",
                  }}
                >
                  Riwayat Pengetesan
                </Text>
                <Text style={{ color: "#94a3b8", fontSize: 13, marginTop: 2 }}>
                  {testHistory.length} data tersimpan
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setHistoryVisible(false)}
                style={{
                  backgroundColor: "rgba(239, 68, 68, 0.2)",
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: "rgba(239, 68, 68, 0.3)",
                }}
              >
                <Text style={{ color: "#ef4444", fontWeight: "700" }}>✕ Tutup</Text>
              </TouchableOpacity>
            </View>

            {loading ? (
              <View style={{ padding: 40, alignItems: "center" }}>
                <ActivityIndicator color="#6366f1" size="large" />
              </View>
            ) : testHistory.length === 0 ? (
              <View style={{ padding: 40, alignItems: "center" }}>
                <Text
                  style={{
                    color: "#94a3b8",
                    textAlign: "center",
                    fontSize: 14,
                  }}
                >
                  📭 Belum ada data tersimpan
                </Text>
              </View>
            ) : (
              <ScrollView
                style={{ marginBottom: 20 }}
                showsVerticalScrollIndicator={false}
              >
                {testHistory.map((t, index) => (
                  <View
                    key={t.id}
                    style={{
                      backgroundColor: "#0f1419",
                      padding: 16,
                      borderRadius: 16,
                      marginBottom: 12,
                      borderWidth: 1,
                      borderColor: "rgba(99, 102, 241, 0.15)",
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        marginBottom: 8,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            color: "#ffffff",
                            fontWeight: "700",
                            fontSize: 16,
                            marginBottom: 4,
                          }}
                        >
                          {t.nama}
                        </Text>
                        <Text
                          style={{
                            color: "#6366f1",
                            fontSize: 13,
                            fontWeight: "600",
                          }}
                        >
                          {t.merk_motor} {t.nama_motor}
                        </Text>
                      </View>
                      <View
                        style={{
                          backgroundColor: "rgba(99, 102, 241, 0.15)",
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 8,
                          alignSelf: "flex-start",
                        }}
                      >
                        <Text
                          style={{
                            color: "#6366f1",
                            fontSize: 11,
                            fontWeight: "700",
                          }}
                        >
                          #{index + 1}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={{
                        color: "#64748b",
                        fontSize: 12,
                        marginBottom: 12,
                      }}
                    >
                      🕐 {new Date(t.timestamp).toLocaleString("id-ID")}
                    </Text>

                    <View
                      style={{
                        flexDirection: "row",
                        gap: 8,
                      }}
                    >
                      <TouchableOpacity
                        onPress={() => handlePrint(t)}
                        style={{
                          flex: 1,
                          borderRadius: 10,
                          overflow: "hidden",
                        }}
                      >
                        <LinearGradient
                          colors={["#6366f1", "#4f46e5"]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={{
                            padding: 12,
                            alignItems: "center",
                          }}
                        >
                          <Text
                            style={{
                              color: "white",
                              fontWeight: "700",
                              fontSize: 13,
                            }}
                          >
                            📄 PDF
                          </Text>
                        </LinearGradient>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => handleDelete(t.id)}
                        style={{
                          flex: 1,
                          backgroundColor: "rgba(239, 68, 68, 0.15)",
                          padding: 12,
                          borderRadius: 10,
                          alignItems: "center",
                          borderWidth: 1,
                          borderColor: "rgba(239, 68, 68, 0.3)",
                        }}
                      >
                        <Text
                          style={{
                            color: "#ef4444",
                            fontWeight: "700",
                            fontSize: 13,
                          }}
                        >
                          🗑️ Hapus
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}