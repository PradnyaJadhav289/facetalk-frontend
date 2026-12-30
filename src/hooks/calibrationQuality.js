export function averageEyeRatio(metrics) {
  return (Number(metrics.left_ear) + Number(metrics.right_ear)) / 2;
}

export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function medianFor(samples, getValue) {
  return median((samples || []).map(getValue).filter(Number.isFinite));
}

export function assessCalibrationSample(stage, metrics, history) {
  const eyeRatio = averageEyeRatio(metrics);
  const neutral = history.neutral || [];
  const eyesOpen = history.eyes_open || [];
  const mouthClosed = history.mouth_closed || [];
  const neutralEyeRatio = medianFor(neutral, averageEyeRatio);
  const openEyeRatio = medianFor(eyesOpen, averageEyeRatio);
  const closedMouthRatio = medianFor(mouthClosed, (sample) => sample.mouth_ratio);
  const neutralX = medianFor(neutral, (sample) => sample.nose_x);
  const neutralY = medianFor(neutral, (sample) => sample.nose_y);

  if (stage === "eyes_open" && neutralEyeRatio !== null && eyeRatio < neutralEyeRatio * 0.9) {
    return { accepted: false, message: "Keep both eyes open; the live eye measurement is still below your neutral baseline." };
  }
  if (stage === "blink" && openEyeRatio !== null && eyeRatio >= openEyeRatio * 0.85) {
    return { accepted: false, message: "Close both eyes and hold them closed until the sample count advances." };
  }
  if (stage === "mouth_open" && closedMouthRatio !== null && metrics.mouth_ratio < Math.max(closedMouthRatio + 0.04, closedMouthRatio * 1.25)) {
    return { accepted: false, message: "Open your mouth a little wider until the sample count advances." };
  }
  if (stage === "head_left" && neutralX !== null && neutralX - metrics.nose_x < 0.01) {
    return { accepted: false, message: "Move your head farther toward the left side of the preview." };
  }
  if (stage === "head_right" && neutralX !== null && metrics.nose_x - neutralX < 0.01) {
    return { accepted: false, message: "Move your head farther toward the right side of the preview." };
  }
  if (stage === "head_up" && neutralY !== null && neutralY - metrics.nose_y < 0.01) {
    return { accepted: false, message: "Raise your chin a little farther until the sample count advances." };
  }
  if (stage === "head_down" && neutralY !== null && metrics.nose_y - neutralY < 0.01) {
    return { accepted: false, message: "Lower your chin a little farther until the sample count advances." };
  }

  return { accepted: true, message: "" };
}
