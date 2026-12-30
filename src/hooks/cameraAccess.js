export async function requestCameraStream(mediaDevices) {
  if (!mediaDevices?.getUserMedia) {
    const error = new Error("Camera access is not available in this browser.");
    error.name = "NotSupportedError";
    throw error;
  }

  return mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
  });
}

export function cameraErrorMessage(cameraError) {
  if (cameraError?.name === "NotAllowedError" || cameraError?.name === "SecurityError") {
    return "Camera permission was denied. Allow camera access in your browser settings, then try again.";
  }
  if (cameraError?.name === "NotFoundError" || cameraError?.name === "DevicesNotFoundError") {
    return "No camera was found on this device.";
  }
  if (cameraError?.name === "NotSupportedError") {
    return "Camera access is not available in this browser. Use a secure connection or localhost.";
  }
  return "The camera could not be started. Check that it is connected and not in use by another app.";
}
