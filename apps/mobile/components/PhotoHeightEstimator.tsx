import { randomUUID } from "expo-crypto";
import * as ImagePicker from "expo-image-picker";
import { useRef, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  apiFetch, estimatePhotoHeight, formatMeasurementDate, measurementDate,
  type ChildProfile, type PhotoPoint,
} from "@notch/core";

import { useI18n } from "@/components/i18n";
import { Button, Card, Field, Input, theme } from "@/components/ui";

export const photoCopy = {
  en: {
    open: "Measure from photo", label: "Photo estimate", take: "Take a photo", choose: "Choose a photo",
    setup: "Have the child stand upright beside an object of known height. Keep both on the same floor and the same distance from the camera. Include the full child and object.",
    local: "The photo stays on this device.",
    points: ["Top of head", "Floor at feet", "Top of reference", "Bottom of reference"],
    place: "Select a point, then tap the photo to place or move it.",
    reference: "Reference height (cm)", review: "Review estimate", save: "Save photo estimate",
    approximate: "This is an approximate height.", back: "Back to photo",
    invalid: "Check the reference height and points. Both subjects should be upright, fully visible, and on the same floor.",
    permission: "Allow camera access to take a photo.", settings: "Open settings",
    imageFailed: "Couldn’t open the photo. Try another image.",
    cameraFailed: "Couldn’t open the camera. Choose a photo instead.",
    saveFailed: "Couldn’t save the estimate. Check your connection and try again.",
    restricted: "Photo estimates are unavailable for this account.",
  },
  "zh-CN": {
    open: "从照片测量", label: "照片估算", take: "拍照", choose: "选择照片",
    setup: "让孩子站在已知高度的物体旁。两者应在同一水平地面上，与相机距离相同，并完整入镜。",
    local: "照片仅保留在此设备上。",
    points: ["头顶", "脚下地面", "参照物顶部", "参照物底部"],
    place: "选择标记后，点击照片来放置或移动标记。",
    reference: "参照物高度（厘米）", review: "查看估算", save: "保存照片估算",
    approximate: "这是近似身高。", back: "返回照片",
    invalid: "请检查参照物高度和标记。确保两者竖直、完整入镜，并位于同一水平地面。",
    permission: "请允许访问相机以拍照。", settings: "打开设置",
    imageFailed: "无法打开照片，请尝试其他图片。",
    cameraFailed: "无法打开相机，请选择一张照片。",
    saveFailed: "无法保存估算。请检查网络后重试。",
    restricted: "此帐户无法使用照片估算。",
  },
} as const;

const emptyPoints = () => Array<PhotoPoint | null>(4).fill(null);
const clamp = (value: number) => Math.max(0, Math.min(1, value));

export async function pickEstimatePhoto(camera: boolean) {
  if (camera) {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { status: "denied", canAskAgain: permission.canAskAgain } as const;
  }
  const options = { mediaTypes: ["images"], quality: 0.8 } satisfies ImagePicker.ImagePickerOptions;
  const result = camera
    ? await ImagePicker.launchCameraAsync({ ...options, cameraType: ImagePicker.CameraType.back })
    : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return { status: "cancelled" } as const;
  const asset = result.assets[0];
  if (!asset?.width || !asset.height) throw new Error("Invalid photo dimensions");
  return { status: "selected", asset } as const;
}

export function PhotoHeightEstimator({ child, photo, onClose, onSaved }: {
  child: ChildProfile;
  photo: ImagePicker.ImagePickerAsset;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { locale, t } = useI18n();
  const copy = photoCopy[locale];
  const window = useWindowDimensions();
  const [reference, setReference] = useState("");
  const [points, setPoints] = useState(emptyPoints);
  const [selected, setSelected] = useState(0);
  const [review, setReview] = useState<{ heightCm: number; measuredOn: string; recordId: string }>();
  const [error, setError] = useState("");
  const [imageFailed, setImageFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const aspect = photo.width / photo.height;
  const width = Math.max(1, Math.min(window.width - 2 * theme.space[5], 440 * aspect));
  const geometry = { referenceCm: Number(reference.replace(",", ".")), aspect, points };

  function reviewEstimate() {
    const heightCm = estimatePhotoHeight(geometry);
    if (heightCm === null) {
      setError(copy.invalid);
      return;
    }
    setError("");
    setReview({ heightCm, measuredOn: measurementDate(), recordId: randomUUID() });
  }

  async function saveEstimate() {
    if (!review || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch(`/api/billing/photo-measurement/${encodeURIComponent(child.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", geometry, ...review }),
      });
      if (!response.ok) {
        setError(response.status === 403 ? copy.restricted : copy.saveFailed);
        return;
      }
      onSaved();
    } catch {
      setError(copy.saveFailed);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <Modal animationType="slide" onRequestClose={() => { if (!pending.current) onClose(); }}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={styles.heading}>{review ? copy.review : copy.open}</Text>
            <Text style={styles.body}>{child.displayName}</Text>
            {review ? (
              <Card>
                <View style={styles.contentStack}>
                  <Text style={styles.heading}>{new Intl.NumberFormat(locale).format(review.heightCm)} cm</Text>
                  <Text style={styles.body}>{formatMeasurementDate(review.measuredOn, locale)}</Text>
                  <Text style={styles.body}>{copy.approximate}</Text>
                  <Button onPress={saveEstimate} disabled={busy}>{copy.save}</Button>
                  <Button variant="secondary" disabled={busy} onPress={() => { setReview(undefined); setError(""); }}>
                    {copy.back}
                  </Button>
                </View>
              </Card>
            ) : (
              <>
                <Text style={styles.body}>{copy.setup}</Text>
                <Text style={styles.body}>{copy.local}</Text>
                {!imageFailed ? (
                  <>
                    <Field label={copy.reference}>
                      {() => <Input accessibilityLabel={copy.reference} keyboardType="decimal-pad"
                        value={reference} onChangeText={(value) => { setReference(value); setError(""); }} />}
                    </Field>
                    <Text style={styles.body}>{copy.place}</Text>
                    <View style={styles.pointButtons}>
                      {copy.points.map((label, index) => (
                        <Button key={label} size="sm" variant={index === selected ? "primary" : "secondary"}
                          onPress={() => setSelected(index)}>
                          {`${index + 1}. ${label}${points[index] ? " ✓" : ""}`}
                        </Button>
                      ))}
                    </View>
                    <Pressable style={[styles.photo, { width, height: width / aspect }]}
                      accessibilityLabel={copy.points[selected]} onPress={({ nativeEvent }) => {
                        const point = { x: clamp(nativeEvent.locationX / width), y: clamp(nativeEvent.locationY * aspect / width) };
                        setPoints(previous => previous.map((value, index) => index === selected ? point : value));
                        const next = points.findIndex((value, index) => index !== selected && !value);
                        if (next !== -1) setSelected(next);
                        setError("");
                      }}>
                      <View style={StyleSheet.absoluteFill} pointerEvents="none">
                        <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} resizeMode="stretch"
                          onError={() => { setImageFailed(true); setError(copy.imageFailed); }} />
                        {points.map((point, index) => point ? (
                          <View key={index} style={[styles.marker, { left: point.x * width - 11, top: point.y * width / aspect - 11 }]}>
                            <Text style={styles.markerText}>{index + 1}</Text>
                          </View>
                        ) : null)}
                      </View>
                    </Pressable>
                    <Button disabled={!reference.trim() || points.some(point => !point)} onPress={reviewEstimate}>
                      {copy.review}
                    </Button>
                  </>
                ) : null}
              </>
            )}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <Button variant="ghost" disabled={busy} onPress={onClose}>{t.common.cancel}</Button>
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.semantic.canvas },
  content: { padding: theme.space[5], gap: theme.space[3] },
  contentStack: { gap: theme.space[3] },
  heading: { color: theme.semantic.textPrimary, fontSize: 22, fontWeight: "700" },
  body: { color: theme.semantic.textSecondary, lineHeight: 20 },
  error: { color: theme.color.danger[700] },
  pointButtons: { flexDirection: "row", gap: theme.space[2], flexWrap: "wrap" },
  photo: { alignSelf: "center", overflow: "hidden", backgroundColor: theme.semantic.surface },
  marker: {
    position: "absolute", width: 22, height: 22, borderRadius: 11, alignItems: "center",
    justifyContent: "center", backgroundColor: theme.color.primary[700], borderWidth: 1, borderColor: "#fff",
  },
  markerText: { color: "#fff", fontSize: 12, fontWeight: "700" },
});
