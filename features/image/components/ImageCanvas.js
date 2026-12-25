"use client";

import { useEffect, useRef, useState } from "react";
import {
  allowedRect,
  mapDrag,
  moveRect,
  resizeRect,
} from "../geometry/rectangles";
import { formatPricePaise } from "@/features/blog-editor/utils/price";

function RecommendationOverlay({
  item,
  index,
  selected,
  adjusting,
  transient,
  position,
  begin,
  move,
  finish,
  onSelect,
}) {
  const candidate = {
    localId: `ai-${item.id}`,
    recommendationId: item.id,
    selection: item.selection,
  };
  const rect =
    transient?.localId === candidate.localId && transient.rect
      ? transient.rect
      : item.selection.rect;
  return (
    <button
      type="button"
      className={`image-recommendation ${selected ? "selected" : ""}`}
      style={position(rect)}
      aria-label={`Select AI recommendation ${index + 1}: ${item.description || "Suggested region"}`}
      onPointerDown={(event) => {
        event.stopPropagation();
        onSelect?.(item.id);
        if (adjusting) begin(event, "move", candidate);
      }}
      onPointerMove={move}
      onPointerUp={finish}
      onClick={() => onSelect?.(item.id)}
    >
      <span>
        AI {index + 1} · {formatPricePaise(item.suggested_price_minor)}
      </span>
      {adjusting &&
        ["nw", "ne", "sw", "se"].map((corner) => (
          <span
            key={corner}
            className={`image-resize ${corner}`}
            aria-hidden="true"
            onPointerDown={(event) => begin(event, corner, candidate)}
            onPointerMove={move}
            onPointerUp={finish}
          />
        ))}
    </button>
  );
}

function RegionOverlay({
  region,
  index,
  selected,
  preview,
  transient,
  position,
  begin,
  move,
  finish,
}) {
  const rect =
    transient?.localId === region.localId && transient.rect
      ? transient.rect
      : region.selection.rect;
  return (
    <div
      className={`image-region ${selected === region.localId && !preview ? "selected" : ""} ${preview ? "masked" : ""} ${transient?.localId === region.localId && !transient.valid ? "invalid" : ""}`}
      style={position(rect)}
      onPointerDown={(event) => begin(event, "move", region)}
      onPointerMove={move}
      onPointerUp={finish}
    >
      <span>
        Region {String(index + 1).padStart(2, "0")} &middot;{" "}
        {region.price_minor === null
          ? "Unpriced"
          : formatPricePaise(region.price_minor)}
      </span>
      {!preview &&
        selected === region.localId &&
        ["nw", "ne", "sw", "se"].map((corner) => (
          <span
            key={corner}
            className={`image-resize ${corner}`}
            aria-hidden="true"
            onPointerDown={(event) => begin(event, corner, region)}
            onPointerMove={move}
            onPointerUp={finish}
          />
        ))}
    </div>
  );
}

export default function ImageCanvas({
  source,
  regions,
  selected,
  setSelected,
  tool,
  zoom,
  pan,
  setPan,
  preview,
  commit,
  setError,
  recommendations = [],
  selectedRecommendation,
  onRecommendationSelect,
  adjustingRecommendation,
  onRecommendationGeometryChange,
}) {
  const image = useRef(null);
  const stage = useRef(null);
  const [fit, setFit] = useState(null);
  const gesture = useRef(null);
  const pendingRect = useRef(null);
  const [transient, setTransient] = useState(null);
  useEffect(() => {
    if (!stage.current || !source) return;
    const observer = new ResizeObserver(([entry]) => {
      const factor = Math.min(
        Math.max(1, entry.contentRect.width - 32) / source.width,
        Math.max(1, entry.contentRect.height - 32) / source.height,
      );
      setFit({ width: source.width * factor, height: source.height * factor });
    });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [source]);
  useEffect(() => {
    const cancel = (event) => {
      if (event.key === "Escape") {
        gesture.current = null;
        pendingRect.current = null;
        setTransient(null);
      }
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, []);
  function begin(event, kind, region) {
    if (
      preview ||
      event.button !== 0 ||
      !source ||
      (kind === "draw" && tool !== "lock") ||
      (kind === "move" && tool !== "select") ||
      (kind === "pan" && tool !== "pan")
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    const frame = image.current?.getBoundingClientRect();
    if (!frame) return;
    if (region?.recommendationId)
      onRecommendationSelect?.(region.recommendationId);
    else if (region) setSelected(region.localId);
    gesture.current = {
      kind,
      start: { x: event.clientX, y: event.clientY },
      frame,
      region,
      pan,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event) {
    const current = gesture.current;
    if (!current) return;
    const frameNow = image.current?.getBoundingClientRect();
    if (
      current.kind !== "pan" &&
      (!frameNow ||
        ["left", "top", "width", "height"].some(
          (key) => Math.abs(frameNow[key] - current.frame[key]) > 0.5,
        ))
    ) {
      gesture.current = null;
      pendingRect.current = null;
      setTransient(null);
      setError("The image layout changed. Try the gesture again.");
      return;
    }
    const end = { x: event.clientX, y: event.clientY };
    if (current.kind === "pan") {
      setPan({
        x: current.pan.x + end.x - current.start.x,
        y: current.pan.y + end.y - current.start.y,
      });
      return;
    }
    let rect;
    const insideFrame =
      end.x >= current.frame.left &&
      end.x <= current.frame.right &&
      end.y >= current.frame.top &&
      end.y <= current.frame.bottom;
    if (current.kind === "draw")
      rect = mapDrag(
        current.start,
        {
          x: Math.max(current.frame.left, Math.min(current.frame.right, end.x)),
          y: Math.max(current.frame.top, Math.min(current.frame.bottom, end.y)),
        },
        current.frame,
        source.width,
        source.height,
      );
    else {
      const original = current.region.selection.rect;
      const dx = Math.round(
        ((end.x - current.start.x) * source.width) / current.frame.width,
      );
      const dy = Math.round(
        ((end.y - current.start.y) * source.height) / current.frame.height,
      );
      rect =
        current.kind === "move"
          ? moveRect(original, dx, dy)
          : resizeRect(original, dx, dy, current.kind);
    }
    const next = {
      rect,
      localId: current.region?.localId,
      valid:
        rect &&
        (current.kind !== "draw" || insideFrame) &&
        allowedRect(rect, regions, source, current.region?.localId),
    };
    pendingRect.current = next;
    setTransient(next);
  }
  function finish(event) {
    const current = gesture.current;
    gesture.current = null;
    if (!current) return;
    const result = pendingRect.current;
    pendingRect.current = null;
    const meaningful =
      current.kind !== "draw" ||
      Math.hypot(
        event.clientX - current.start.x,
        event.clientY - current.start.y,
      ) >= 3;
    if (current.kind !== "pan" && result?.rect && meaningful) {
      if (result.valid) {
        if (current.region?.recommendationId)
          onRecommendationGeometryChange?.(
            current.region.recommendationId,
            result.rect,
          );
        else commit(current.kind, result.rect, current.region?.localId);
      } else setError("Regions must stay inside the image and cannot overlap.");
    }
    setTransient(null);
  }
  const position = (rect) => ({
    left: `${(rect.x / source.width) * 100}%`,
    top: `${(rect.y / source.height) * 100}%`,
    width: `${(rect.width / source.width) * 100}%`,
    height: `${(rect.height / source.height) * 100}%`,
  });
  return (
    <div
      ref={stage}
      className={`image-stage tool-${tool}`}
      onPointerDown={(event) => begin(event, "pan")}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={() => {
        gesture.current = null;
        pendingRect.current = null;
        setTransient(null);
      }}
    >
      {source && fit && (
        <div
          className="image-frame"
          ref={image}
          style={{
            width: fit.width,
            height: fit.height,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
          onPointerDown={(event) => begin(event, "draw")}
          onPointerMove={move}
          onPointerUp={finish}
        >
          {/* The original remains local to this creator-only workspace. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={source.url}
            alt="Selected image for local editing"
            draggable="false"
          />
          {regions.map((region, index) => (
            <RegionOverlay
              key={region.localId}
              region={region}
              index={index}
              selected={selected}
              preview={preview}
              transient={transient}
              position={position}
              begin={begin}
              move={move}
              finish={finish}
            />
          ))}
          {!preview &&
            recommendations.map((item, index) => (
              <RecommendationOverlay
                key={item.id}
                item={item}
                index={index}
                selected={selectedRecommendation === item.id}
                adjusting={adjustingRecommendation === item.id}
                transient={transient}
                position={position}
                begin={begin}
                move={move}
                finish={finish}
                onSelect={onRecommendationSelect}
              />
            ))}
          {transient?.rect && !transient.localId && (
            <div
              className={`image-region transient ${transient.valid ? "" : "invalid"}`}
              style={position(transient.rect)}
            />
          )}
        </div>
      )}
    </div>
  );
}
