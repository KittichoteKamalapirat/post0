// Making a video keeps the encoder busy, so it has its own Worker that takes one
// at a time. The others wait on the Temporal server, where waiting does not
// count against the time a video may take
export const videoQueue = 'video-render';
