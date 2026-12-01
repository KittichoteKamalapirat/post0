export const readVideoDuration = (url: string): Promise<number> =>
  new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const cleanUp = () => {
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
    };

    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const duration = video.duration;
      cleanUp();

      if (!Number.isFinite(duration)) {
        reject(new Error('Video duration is unavailable.'));
        return;
      }

      resolve(duration);
    };
    video.onerror = () => {
      cleanUp();
      reject(new Error('Failed to load video metadata.'));
    };
    video.src = url;
  });

export const formatVideoDuration = (durationSeconds: number) => {
  const wholeSeconds = Math.max(0, Math.ceil(durationSeconds));
  const minutes = Math.floor(wholeSeconds / 60);
  const seconds = wholeSeconds % 60;

  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

// what the composer needs to know about one media item, read by the browser
export const readMediaInfo = (
  url: string,
  video: boolean
): Promise<{ width: number; height: number; duration?: number }> =>
  new Promise((resolve, reject) => {
    if (!video) {
      const image = new Image();
      image.onload = () =>
        resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => reject(new Error('Failed to load image.'));
      image.src = url;
      return;
    }

    const element = document.createElement('video');
    element.preload = 'metadata';
    element.onloadedmetadata = () => {
      resolve({
        width: element.videoWidth,
        height: element.videoHeight,
        duration: Number.isFinite(element.duration)
          ? element.duration
          : undefined,
      });
      element.removeAttribute('src');
      element.load();
    };
    element.onerror = () => reject(new Error('Failed to load video metadata.'));
    element.src = url;
  });
