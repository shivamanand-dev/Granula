import { useLayoutEffect, useRef } from "react";
import { animate as animateValue } from "motion";

/** Moves one indicator between the selected buttons in a scrollable row. */
export default function useSlidingIndicator(selected, elastic = false) {
  const containerRef = useRef(null);
  const indicatorRef = useRef(null);
  const labelsRef = useRef(null);
  const positionRef = useRef(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    const labels = labelsRef.current;
    if (!container || !indicator) return;

    let initialized = false;
    let active = true;
    let destination = null;
    let animations = [];
    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    const selectedButton = () =>
      container.querySelector('button[aria-pressed="true"]');
    const measure = (element) => {
      const parent = container.getBoundingClientRect();
      const rect = element.getBoundingClientRect();
      return {
        left:
          rect.left - parent.left + container.scrollLeft - container.clientLeft,
        top: rect.top - parent.top + container.scrollTop - container.clientTop,
        width: rect.width,
        height: rect.height,
        scrollbarOverlap:
          container.scrollWidth > container.clientWidth &&
          container.offsetHeight - container.clientHeight <= 1
            ? 4
            : 0,
      };
    };
    const clip = ({ left, width }) =>
      `inset(0px calc(100% - ${left + width}px) 0px ${left}px)`;
    const cancelAnimations = () => {
      animations.forEach((animation) => {
        if (typeof animation.stop === "function") animation.stop();
        else animation.cancel();
      });
      animations = [];
    };
    const setTopicEdges = (left, right) => {
      const bounds = { left, width: Math.max(0, right - left) };
      indicator.style.left = `${bounds.left}px`;
      indicator.style.width = `${bounds.width}px`;
      if (labels) labels.style.clipPath = clip(bounds);
    };
    const position = (animate) => {
      const target = selectedButton();
      if (!target) return;
      const next = measure(target);
      if (!next.width || !next.height) return;
      // Read the rendered position before cancelling an interrupted animation.
      const current = initialized ? measure(indicator) : next;
      cancelAnimations();
      destination = next;
      if (elastic) {
        indicator.style.top = `${next.top}px`;
        indicator.style.height = `${next.height}px`;
      } else {
        indicator.style.left = `${next.left}px`;
        indicator.style.width = `${next.width}px`;
        indicator.style.top = `${Math.min(next.top + next.height - 2, container.clientHeight - 2) - next.scrollbarOverlap}px`;
      }
      container.classList.add("has-indicator");
      const reduced = motionPreference.matches;
      if (elastic && animate && initialized && !reduced) {
        let left = current.left;
        let right = current.left + current.width;
        const targetLeft = next.left;
        const targetRight = next.left + next.width;
        const movingRight =
          targetLeft + next.width / 2 >= current.left + current.width / 2;
        const maximumWidth = Math.max(current.width, next.width) + 24;
        const render = () => {
          let visibleLeft = left;
          let visibleRight = right;
          if (visibleRight - visibleLeft > maximumWidth) {
            if (movingRight) visibleLeft = visibleRight - maximumWidth;
            else visibleRight = visibleLeft + maximumWidth;
          }
          setTopicEdges(visibleLeft, visibleRight);
        };
        setTopicEdges(left, right);
        const spring = {
          type: "spring",
          stiffness: 360,
          damping: 32,
          mass: 1,
          restDelta: 0.1,
          restSpeed: 2,
        };
        animations.push(
          animateValue(left, targetLeft, {
            ...spring,
            delay: movingRight ? 0.02 : 0,
            onUpdate: (value) => {
              left = value;
              render();
            },
          }),
          animateValue(right, targetRight, {
            ...spring,
            delay: movingRight ? 0 : 0.02,
            onUpdate: (value) => {
              right = value;
              render();
            },
          }),
        );
      } else if (elastic) {
        setTopicEdges(next.left, next.left + next.width);
      } else if (animate && initialized && !reduced) {
        const start = { left: current.left, width: current.width };
        const end = { left: next.left, width: next.width };
        const points = [start, end];
        const offsets = [0, 1];
        const options = { duration: 320, easing: "linear" };
        animations.push(
          indicator.animate(
            points.map((point, index) => ({
              left: `${point.left}px`,
              width: `${point.width}px`,
              offset: offsets[index],
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            })),
            options,
          ),
        );
      }
      initialized = true;
    };
    const syncGeometry = () => {
      const target = selectedButton();
      if (!target || !active) return;
      const next = measure(target);
      if (
        !destination ||
        ["left", "top", "width", "height", "scrollbarOverlap"].some(
          (key) => Math.abs(next[key] - destination[key]) > 0.5,
        )
      )
        position(false);
    };
    positionRef.current = position;
    position(false);
    const observer = new ResizeObserver(syncGeometry);
    const observeButtons = () => {
      observer.disconnect();
      observer.observe(container);
      container
        .querySelectorAll("button[aria-pressed]")
        .forEach((button) => observer.observe(button));
    };
    observeButtons();
    const mutations = new MutationObserver(() => {
      observeButtons();
      syncGeometry();
    });
    mutations.observe(container, { childList: true, subtree: true });
    document.fonts?.addEventListener("loadingdone", syncGeometry);
    document.fonts?.ready.then(syncGeometry);
    const onMotionPreferenceChange = () => {
      if (motionPreference.matches) position(false);
    };
    motionPreference.addEventListener("change", onMotionPreferenceChange);
    return () => {
      active = false;
      positionRef.current = null;
      observer.disconnect();
      mutations.disconnect();
      document.fonts?.removeEventListener("loadingdone", syncGeometry);
      motionPreference.removeEventListener("change", onMotionPreferenceChange);
      cancelAnimations();
      container.classList.remove("has-indicator");
    };
  }, [elastic]);

  useLayoutEffect(() => {
    positionRef.current?.(true);
  }, [selected]);

  return { containerRef, indicatorRef, labelsRef };
}
