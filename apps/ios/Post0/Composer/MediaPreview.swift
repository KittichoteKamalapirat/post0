import AVKit
import ImageIO
import SwiftUI

struct MediaPreview: View {
    let media: LocalMedia
    @State private var page = 0
    @State private var availableWidth: CGFloat = 360
    @State private var photoRatios: [URL: CGFloat] = [:]

    private var aspectRatio: CGFloat {
        let file = media.files[media.files.indices.contains(page) ? page : 0]
        return photoRatios[file.url] ?? CGFloat(file.width) / CGFloat(file.height)
    }

    var body: some View {
        Group {
            if media.isPhoto {
                TabView(selection: $page) {
                    ForEach(Array(media.fileURLs.enumerated()), id: \.element) { index, url in
                        LocalPhotoPreview(url: url) { ratio in
                            photoRatios[url] = ratio
                        }
                        .tag(index)
                        .accessibilityLabel("Photo \(index + 1) of \(media.photoCount)")
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                .overlay(alignment: .topTrailing) {
                    if media.photoCount > 1 {
                        Text("\(page + 1) / \(media.photoCount)")
                            .font(.caption.bold().monospacedDigit())
                            .foregroundStyle(.white)
                            .padding(.vertical, 6).padding(.horizontal, 10)
                            .background(.black.opacity(0.62), in: Capsule())
                            .padding(12)
                            .allowsHitTesting(false)
                    }
                }
                .onChange(of: media.fileURLs) { page = 0 }
            } else {
                LocalVideoPreview(video: media)
                    .id(media.fileURL)
            }
        }
        .background(Color(uiColor: .secondarySystemFill))
        .clipShape(RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
        .aspectRatio(aspectRatio, contentMode: .fit)
        .containerRelativeFrame(.vertical) { height, _ in
            min(availableWidth / aspectRatio, height * 0.48, 400)
        }
        .frame(maxWidth: .infinity)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { availableWidth = $0 }
    }
}

struct LocalPhotoPreview: View {
    let url: URL
    var thumbnail = false
    var onRatio: ((CGFloat) -> Void)? = nil
    @State private var image: UIImage?
    @State private var failed = false

    var body: some View {
        Color(uiColor: .secondarySystemFill)
            .overlay {
                if let image {
                    if thumbnail {
                        Image(uiImage: image).resizable().scaledToFill()
                    } else {
                        Image(uiImage: image).resizable().scaledToFit()
                    }
                } else if failed {
                    Label("Preview unavailable", systemImage: "photo")
                        .font(.footnote)
                } else {
                    ProgressView()
                }
            }
            .clipped()
            .task(id: url) {
                image = nil
                failed = false
                let loaded = await Self.load(url, maxSize: thumbnail ? 220 : 1280)
                guard !Task.isCancelled else { return }
                if let loaded { onRatio?(loaded.size.width / loaded.size.height) }
                image = loaded
                failed = loaded == nil
            }
    }

    nonisolated private static func load(_ url: URL, maxSize: Int) async -> UIImage? {
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxSize
        ]
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
        return UIImage(cgImage: image)
    }
}

private struct LocalVideoPreview: View {
    let video: LocalMedia
    @State private var poster: UIImage?
    @State private var player: AVPlayer?
    @State private var loading = true

    var body: some View {
        ZStack {
            if let player {
                VideoPlayer(player: player)
                    .background(.black)
                    .onDisappear { player.pause() }
            } else {
                Button {
                    let playback = AVPlayer(url: video.fileURL)
                    player = playback
                    playback.play()
                } label: {
                    ZStack {
                        if let poster {
                            Color.clear.overlay {
                                Image(uiImage: poster).resizable().scaledToFill()
                            }.clipped().accessibilityHidden(true)
                        } else if loading {
                            ProgressView()
                        }
                        if !loading {
                            Image(systemName: "play.fill")
                                .font(.title2)
                                .padding(.leading, 3)
                                .frame(width: 56, height: 56)
                                .background(.black.opacity(0.58), in: Circle())
                        }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .contentShape(Rectangle())
                }
                .foregroundStyle(.white)
                .buttonStyle(.plain)
                .accessibilityLabel("Play video")
                .accessibilityIdentifier("playVideoButton")
                .disabled(video.id.rawValue == "fixture-video")
                .overlay(alignment: .bottomTrailing) {
                    let duration = Int(video.durationSeconds.rounded())
                    Text(String(format: "%d:%02d", duration / 60, duration % 60))
                        .font(.caption.bold().monospacedDigit())
                        .foregroundStyle(.white)
                        .padding(.vertical, 5).padding(.horizontal, 9)
                        .background(.black.opacity(0.62), in: Capsule())
                        .padding(12)
                        .allowsHitTesting(false)
                }
            }
        }
        .task(id: video.fileURL) {
            defer { loading = false }
            if video.id.rawValue == "fixture-video" {
                poster = UIImage(named: "FixtureVideoCover")
                return
            }
            let generator = AVAssetImageGenerator(asset: AVURLAsset(url: video.fileURL))
            generator.appliesPreferredTrackTransform = true
            generator.maximumSize = CGSize(width: 1280, height: 1280)
            if let frame = try? await generator.image(at: .zero), !Task.isCancelled {
                poster = UIImage(cgImage: frame.image)
            }
        }
    }
}
