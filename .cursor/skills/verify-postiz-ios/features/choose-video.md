# Choose and prepare a video

Choose video lets a user select one MP4 from Photos, validates it, copies it into app-owned storage, and safely replaces or cleans it up.

## Sub-features

- `video-choose` opens the Photos video picker.
- `video-import` copies a valid MP4 into app-owned storage.
- `video-details` shows the selected filename, duration, and dimensions.
- `video-replace` replaces the draft video and removes the superseded copy.
- `video-invalid` rejects invalid, empty, trackless, or oversized media.
- `video-cleanup` preserves active uploads and removes abandoned files.

## How to get to it (user POV)

- Open the authenticated `New post` composer.
- Choose `Choose video`.
- Select a video from Photos.
- Choose `Replace video` to change the selection before publishing.

## Driving it with Postiz iOS harness

Preconditions:

- Doctor passes.
- The authenticated composer is visible.
- For manual Simulator checks, import a valid MP4 smaller than 200 MiB into the Simulator photo library and grant Photos access.

- **Open picker.** Choose `Choose video`. The system Photos picker opens filtered to videos.
- **Import.** Select the valid MP4. `Preparing video` appears temporarily, followed by the filename and duration-by-dimensions details.
- **Replace.** Choose `Replace video` and select a second valid MP4. The displayed details change to the second file.
- **Reject invalid media.** Attempt an empty, non-MP4, trackless, or larger-than-200-MiB file through the test boundary. The composer shows an error and retains the prior valid selection.
- **Protect submitted draft.** After a post has been submitted, cancel or fail a replacement. `Publish now` remains locked until `Start a new post` is chosen.
- **Proof.** Capture the choose action, preparation state, and selected video details. Pair manual UI proof with `VideoTests` for file ownership, limits, leases, and cleanup.

## Gotchas

- Photos picker URLs are temporary. Verification must use the app-owned copy after import.
- The Simulator photo library is shared state. Import only disposable media and do not erase a shared device.
- The 200 MiB cap protects the currently buffered backend upload route.
- A fixture composer has no selected video, so its disabled publish button does not prove successful importing.
