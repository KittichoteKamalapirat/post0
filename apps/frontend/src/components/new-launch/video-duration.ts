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
