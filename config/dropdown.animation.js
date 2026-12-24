export function getDropdownAnimation(reducedMotion) {
  return {
    initial: reducedMotion
      ? { opacity: 0 }
      : { opacity: 0, y: -14, scaleX: 0.96, scaleY: 0.85 },
    animate: { opacity: 1, y: 0, scaleX: 1, scaleY: 1 },
    exit: reducedMotion
      ? { opacity: 0, transition: { duration: 0.1 } }
      : {
          opacity: 0,
          y: -8,
          scaleX: 0.98,
          scaleY: 0.96,
          transition: { duration: 0.17, ease: "easeIn" },
        },
    transition: reducedMotion
      ? { duration: 0.1 }
      : {
          type: "spring",
          stiffness: 320,
          damping: 20,
          mass: 0.8,
          opacity: { duration: 0.15 },
        },
  };
}
