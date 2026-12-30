import { useCallback, useEffect, useRef, useState } from "react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { cameraErrorMessage, requestCameraStream } from "./cameraAccess.js";

const LEFT_EYE = [33, 160, 158, 133, 153, 144];
const RIGHT_EYE = [362, 385, 387, 263, 373, 380];

function point(landmarks, index) {
  return landmarks[index];
}

function distance(first, second) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function eyeAspectRatio(landmarks, indices) {
  const [p1, p2, p3, p4, p5, p6] = indices.map((index) => point(landmarks, index));
  const horizontal = distance(p1, p4);
  if (!horizontal) return 0;
  return (distance(p2, p6) + distance(p3, p5)) / (2 * horizontal);
}

function extractMetrics(landmarks) {
  const upperMouth = point(landmarks, 13);
  const lowerMouth = point(landmarks, 14);
  const leftMouth = point(landmarks, 78);
  const rightMouth = point(landmarks, 308);
  const mouthWidth = distance(leftMouth, rightMouth);
  const nose = point(landmarks, 1);
  if (!nose || !mouthWidth) return null;

  return {
    left_ear: eyeAspectRatio(landmarks, LEFT_EYE),
    right_ear: eyeAspectRatio(landmarks, RIGHT_EYE),
    mouth_ratio: distance(upperMouth, lowerMouth) / mouthWidth,
    // The preview is mirrored for natural head-left/head-right controls.
    nose_x: 1 - nose.x,
    nose_y: nose.y,
  };
}

export default function useFaceMetrics() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const landmarkerRef = useRef(null);
  const [enabled, setEnabled] = useState(false);
  const [detectionAttempt, setDetectionAttempt] = useState(0);
  const [cameraState, setCameraState] = useState("idle");
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState("");

  const start = useCallback(async () => {
    setError("");
    setMetrics(null);
    setDetectionAttempt((attempt) => attempt + 1);
    setCameraState("requesting");
    try {
      const stream = await requestCameraStream(navigator.mediaDevices);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setEnabled(true);
      setCameraState("loading");
    } catch (cameraError) {
      setError(cameraErrorMessage(cameraError));
      setCameraState("error");
    }
  }, []);

  const retryDetection = useCallback(() => {
    const hasLiveCamera = streamRef.current?.getTracks().some((track) => track.readyState === "live");
    if (!hasLiveCamera) {
      start();
      return;
    }
    setError("");
    setMetrics(null);
    setCameraState("loading");
    setDetectionAttempt((attempt) => attempt + 1);
  }, [start]);

  const stop = useCallback(() => {
    setEnabled(false);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setMetrics(null);
    setCameraState("idle");
    setError("");
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    let disposed = false;
    let animationFrame = 0;
    let detector = null;

    async function initialize() {
      try {
        const vision = await FilesetResolver.forVisionTasks("/wasm");
        if (disposed) return;
        detector = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: "/models/face_landmarker.task" },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        });
        if (disposed) {
          detector.close();
          return;
        }
        landmarkerRef.current = detector;
        setCameraState("ready");

        let lastDetectionAt = 0;
        let lastVideoTime = -1;
        let lastTimestamp = 0;
        const detectFrame = (now) => {
          if (disposed) return;
          const video = videoRef.current;
          if (video?.readyState >= 2 && now - lastDetectionAt >= 90 && video.currentTime !== lastVideoTime) {
            lastDetectionAt = now;
            lastVideoTime = video.currentTime;
            const timestamp = Math.max(Math.floor(now), lastTimestamp + 1);
            lastTimestamp = timestamp;
            try {
              const result = detector.detectForVideo(video, timestamp);
              const face = result.faceLandmarks?.[0];
              setMetrics(face ? extractMetrics(face) : null);
            } catch {
              setMetrics(null);
            }
          }
          animationFrame = requestAnimationFrame(detectFrame);
        };
        animationFrame = requestAnimationFrame(detectFrame);
      } catch {
        if (!disposed) {
          setError("Facial landmark detection could not start. Reload the page and try again.");
          setCameraState("error");
        }
      }
    }

    initialize();
    return () => {
      disposed = true;
      cancelAnimationFrame(animationFrame);
      detector?.close();
      landmarkerRef.current = null;
    };
  }, [enabled, detectionAttempt]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    landmarkerRef.current?.close();
  }, []);

  return {
    videoRef,
    metrics,
    faceDetected: Boolean(metrics),
    cameraState,
    error,
    start,
    retryDetection,
    stop,
  };
}
