"use client";

import Link from "next/link";
import { useEffect, useState, type KeyboardEvent, type PointerEvent } from "react";
import { isMeasurementDate, isMeasurementHeight, measurementDate } from "@notch/core";
import type { PhotoPoint } from "@/lib/photo-height";
import { useI18n } from "@/lib/i18n/context";

const COPY = {
  en: {
    setup: "Have the child stand upright and barefoot beside a rigid object of known height. Put both on the same flat floor, the same distance from the camera. Step back, hold the camera level, and include the full child and object.",
    local: "The photo stays in this browser. Only the marked coordinates and confirmed height are sent to the app.",
    capture: "Take a photo", upload: "Choose a photo", photo: "Photo for height estimation",
    reference: "Reference height (cm)", zoom: "Photo zoom", estimate: "Review estimate",
    points: ["Top of head", "Floor at feet", "Top of reference", "Bottom of reference"],
    place: "Select a point, then tap the photo. Drag a marker or focus it and use the arrow keys to fine-tune it.",
    retake: "Adjust the points or retake the photo. Both subjects should be upright, uncropped, and standing at the same level.",
    badFile: "Choose an image the browser can open, up to 25 MB.",
    unavailable: "Couldn’t complete the request. Check your connection and Premium access, then try again.",
    reviewing: "Review photo estimate", rough: "This is an approximate height. Check it against a direct measurement if accuracy matters.",
    height: "Height to save (cm)", date: "Measurement date", edit: "Back to photo", save: "Save photo estimate",
    saved: "Photo estimate saved", history: "Back to History",
  },
  "zh-CN": {
    setup: "让孩子赤脚站直，把一个已知高度的硬质物体竖放在旁边。两者应在同一水平地面上，与相机距离相同。退后拍摄，保持相机水平，并拍下孩子和参照物的全貌。",
    local: "照片仅保留在此浏览器中。应用只接收标记坐标和确认后的身高。",
    capture: "拍照", upload: "选择照片", photo: "用于估算身高的照片",
    reference: "参照物高度（厘米）", zoom: "照片缩放", estimate: "查看估算",
    points: ["头顶", "脚下地面", "参照物顶部", "参照物底部"],
    place: "选择标记后点击照片。可拖动标记，或聚焦后用方向键微调。",
    retake: "请调整标记或重新拍摄。确保孩子和参照物都竖直、完整入镜，并位于同一水平地面。",
    badFile: "请选择浏览器可以打开且不超过 25 MB 的图片。",
    unavailable: "暂时无法完成操作。请检查网络和高级版权限后重试。",
    reviewing: "核对照片估算", rough: "这是近似身高。需要准确数据时，请用直接测量值核对。",
    height: "保存身高（厘米）", date: "测量日期", edit: "返回照片", save: "保存照片估算",
    saved: "已保存照片估算", history: "返回历史记录",
  },
} as const;

const inputClass = "w-full rounded-md border border-border bg-surface px-3 py-2";
const buttonClass = "rounded-md bg-primary-700 px-4 py-2 font-medium text-white disabled:opacity-60";
const emptyPoints = () => Array<PhotoPoint | null>(4).fill(null);
const clamp = (value: number) => Math.max(0, Math.min(1, value));

export function PhotoHeightMeasurement({ childId, birth }: { childId: string; birth: string }) {
  const { locale } = useI18n();
  const copy = COPY[locale];
  const [url, setUrl] = useState("");
  const [aspect, setAspect] = useState(0);
  const [points, setPoints] = useState(emptyPoints);
  const [selected, setSelected] = useState(0);
  const [dragging, setDragging] = useState<number | null>(null);
  const [zoom, setZoom] = useState(100);
  const [reference, setReference] = useState("");
  const [review, setReview] = useState<{ height: number; id: string }>();
  const [height, setHeight] = useState("");
  const [date, setDate] = useState(measurementDate);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const historyUrl = `/history?child=${encodeURIComponent(childId)}`;

  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url);
  }, [url]);

  function choose(next?: File) {
    if (!next) return;
    if (!next.type.startsWith("image/") || next.size > 25 * 1024 * 1024) {
      setError(copy.badFile);
      return;
    }
    setUrl(URL.createObjectURL(next));
    setAspect(0);
    setPoints(emptyPoints());
    setSelected(0);
    setZoom(100);
    setError("");
  }

  function movePoint(index: number, point: PhotoPoint) {
    setPoints(previous => previous.map((item, i) => i === index ? point : item));
    setError("");
  }

  function place(event: PointerEvent<HTMLDivElement>, index: number) {
    const bounds = event.currentTarget.getBoundingClientRect();
    movePoint(index, {
      x: clamp((event.clientX - bounds.left) / bounds.width),
      y: clamp((event.clientY - bounds.top) / bounds.height),
    });
  }

  function nudge(event: KeyboardEvent<HTMLButtonElement>, index: number, point: PhotoPoint) {
    const directions: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.01 : 0.002;
    movePoint(index, { x: clamp(point.x + direction[0] * step), y: clamp(point.y + direction[1] * step) });
  }

  async function submit(save: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/billing/photo-measurement/${encodeURIComponent(childId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: save ? "save" : "preview",
          geometry: { referenceCm: Number(reference), aspect, points },
          ...(save ? { heightCm: Number(height), measuredOn: date, recordId: review?.id } : {}),
        }),
      });
      if (response.status === 422) {
        setError(copy.retake);
        return;
      }
      if (!response.ok) throw new Error("Photo estimate request failed");
      if (save) {
        setSaved(true);
        setUrl("");
        return;
      }
      const { estimatedHeightCm } = await response.json();
      setReview({ height: estimatedHeightCm, id: crypto.randomUUID() });
      setHeight(String(estimatedHeightCm));
    } catch {
      setError(copy.unavailable);
    } finally {
      setBusy(false);
    }
  }

  if (saved) return (
    <div className="space-y-3">
      <p role="status">{copy.saved}</p>
      <Link href={historyUrl} className="text-primary-700 underline">{copy.history}</Link>
    </div>
  );

  return (
    <div className="space-y-4">
      {review ? (
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); void submit(true); }}>
          <h2 className="text-xl font-semibold">{copy.reviewing}</h2>
          <p className="text-2xl font-semibold">{new Intl.NumberFormat(locale).format(review.height)} cm</p>
          <p>{copy.rough}</p>
          <label className="block">{copy.height}
            <input className={inputClass} type="number" min={40} max={220} step="0.1" required
              value={height} onChange={event => setHeight(event.target.value)} />
          </label>
          <label className="block">{copy.date}
            <input className={inputClass} type="date" min={birth} max={measurementDate()} required
              value={date} onChange={event => setDate(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy || !isMeasurementHeight(Number(height)) || !isMeasurementDate(date)} className={buttonClass}>{copy.save}</button>
            <button type="button" disabled={busy} onClick={() => { setReview(undefined); setError(""); }} className="underline">{copy.edit}</button>
          </div>
        </form>
      ) : (
        <fieldset disabled={busy} className="space-y-4">
          <p>{copy.setup}</p>
          <p className="text-sm text-text-secondary">{copy.local}</p>
          <div className="flex flex-wrap gap-3">
            <label className="cursor-pointer rounded-md border border-border px-3 py-2 focus-within:outline">
              {copy.capture}<input className="sr-only" type="file" accept="image/*" capture="environment"
                onChange={event => { choose(event.target.files?.[0]); event.target.value = ""; }} />
            </label>
            <label className="cursor-pointer rounded-md border border-border px-3 py-2 focus-within:outline">
              {copy.upload}<input className="sr-only" type="file" accept="image/*"
                onChange={event => { choose(event.target.files?.[0]); event.target.value = ""; }} />
            </label>
          </div>
          <label className="block">{copy.reference}
            <input className={inputClass} type="number" min={30} max={220} step="0.1"
              value={reference} onChange={event => setReference(event.target.value)} />
          </label>
          {url && (
            <>
              <p className="text-sm text-text-secondary">{copy.place}</p>
              <div className="flex flex-wrap gap-2">
                {copy.points.map((label, index) => (
                  <button key={label} type="button" aria-pressed={selected === index}
                    onClick={() => setSelected(index)}
                    className="rounded-md border border-border px-3 py-2 text-sm aria-pressed:bg-primary-700 aria-pressed:text-white">
                    {index + 1}. {label}{points[index] ? " ✓" : ""}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-3">{copy.zoom}
                <input type="range" min={100} max={300} step={25} value={zoom}
                  onChange={event => setZoom(Number(event.target.value))} />
              </label>
              <div className="max-h-[65vh] overflow-auto rounded-md border border-border">
                <div className="relative" style={{ width: `${zoom}%` }}
                  onPointerDown={event => {
                    if (busy || !aspect || event.button !== 0) return;
                    const marker = (event.target as HTMLElement).closest<HTMLElement>("[data-point]");
                    const index = marker ? Number(marker.dataset.point) : selected;
                    if (!marker) place(event, index);
                    setDragging(index);
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onPointerMove={event => { if (dragging !== null) place(event, dragging); }}
                  onPointerUp={() => {
                    if (dragging !== null && dragging === selected) {
                      const next = points.findIndex((point, index) => !point && index !== dragging);
                      if (next >= 0) setSelected(next);
                    }
                    setDragging(null);
                  }}
                  onPointerCancel={() => setDragging(null)}
                  onLostPointerCapture={() => setDragging(null)}>
                  {/* The file is already local and should never go through image optimization. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={copy.photo} draggable={false} className="block w-full select-none"
                    onLoad={event => setAspect(event.currentTarget.naturalWidth / event.currentTarget.naturalHeight)}
                    onError={() => { setAspect(0); setError(copy.badFile); }} />
                  {points.map((point, index) => point && (
                    <button key={index} type="button" data-point={index} aria-label={copy.points[index]}
                      onFocus={() => setSelected(index)}
                      onKeyDown={event => nudge(event, index, point)}
                      className="absolute z-10 flex size-7 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-full border-2 border-white bg-primary-700 text-xs font-bold text-white shadow"
                      style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}>
                      {index + 1}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          <button type="button" className={buttonClass}
            disabled={!aspect || points.some(point => !point) || Number(reference) < 30 || Number(reference) > 220}
            onClick={() => void submit(false)}>{copy.estimate}</button>
        </fieldset>
      )}
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    </div>
  );
}
