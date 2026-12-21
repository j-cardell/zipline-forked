// fork: a click on the empty bars of an object-fit: contain image/video counts as a click on the backdrop

const VIDEO_CONTROLS_HEIGHT = 64; // native controls sit at the bottom of the element box, not the picture

export function isLetterboxClick(event: { target: EventTarget | null; clientX: number; clientY: number }) {
  const media = event.target;
  const isVideo = media instanceof HTMLVideoElement;
  if (!isVideo && !(media instanceof HTMLImageElement)) return false;

  const [w, h] = isVideo ? [media.videoWidth, media.videoHeight] : [media.naturalWidth, media.naturalHeight];
  if (!w || !h) return false;

  const box = media.getBoundingClientRect();
  if (isVideo && event.clientY > box.bottom - VIDEO_CONTROLS_HEIGHT) return false;

  const scale = Math.min(box.width / w, box.height / h);
  const left = box.left + (box.width - w * scale) / 2;
  const top = box.top + (box.height - h * scale) / 2;

  return (
    event.clientX < left ||
    event.clientX > left + w * scale ||
    event.clientY < top ||
    event.clientY > top + h * scale
  );
}
