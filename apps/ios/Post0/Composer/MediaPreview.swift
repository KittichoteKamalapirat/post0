import AVKit
import ImageIO
import SwiftUI

struct MediaPreview: View {
    let media: LocalMedia
    var coverMilliseconds: Int?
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
                            .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                    }
                }
                .onChange(of: media.fileURLs) { page = 0 }
            } else {
                LocalVideoPreview(video: media, coverMilliseconds: coverMilliseconds)
                    .id(media.fileURL)
            }
        }
        .background(Post0Design.quietFill)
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
        Post0Design.quietFill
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
    let coverMilliseconds: Int?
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
                        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                }
            }
        }
        .task(id: coverMilliseconds) {
            loading = true
            player?.pause()
            player = nil
            poster = nil
            let frame = await video.coverImage(at: coverMilliseconds ?? 0, size: 1280)
            guard !Task.isCancelled else { return }
            poster = frame
            loading = false
        }
    }
}

extension LocalMedia {
    func coverImage(at milliseconds: Int, size: CGFloat) async -> UIImage? {
        if id.rawValue == "fixture-video" { return UIImage(named: "FixtureVideoCover") }
        let generator = AVAssetImageGenerator(asset: AVURLAsset(url: fileURL))
        generator.appliesPreferredTrackTransform = true
        generator.maximumSize = CGSize(width: size, height: size)
        generator.requestedTimeToleranceBefore = .zero
        generator.requestedTimeToleranceAfter = .zero
        let time = CMTime(value: Int64(milliseconds), timescale: 1000)
        guard let frame = try? await generator.image(at: time), !Task.isCancelled else { return nil }
        return UIImage(cgImage: frame.image)
    }
}

struct CoverEditor: View {
    let video: LocalMedia
    let initial: Int?
    let apply: (Int?) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var time: Double
    @State private var thumbnails: [Int: UIImage] = [:]
    @State private var image: UIImage?
    @State private var renderedTime: Int?
    @State private var failed = false

    init(video: LocalMedia, initial: Int?, apply: @escaping (Int?) -> Void) {
        self.video = video
        self.initial = initial
        self.apply = apply
        _time = State(initialValue: Double(initial ?? 0))
    }

    private var end: Double { max(1, ceil(video.durationSeconds * 1000) - 1) }

    var body: some View {
        NavigationStack {
            VStack(spacing: 16) {
                ZStack {
                    if let image {
                        Image(uiImage: image).resizable().scaledToFit()
                    } else if !failed {
                        ProgressView()
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                if failed {
                    Text("Can’t load this frame. Try another position.")
                        .font(.footnote).foregroundStyle(Post0Design.failure)
                }
                Text("\(time / 1000, specifier: "%.2f") s").monospacedDigit()
                VStack(spacing: 6) {
                    HStack(spacing: 1) {
                        ForEach(0..<9, id: \.self) { index in
                            Post0Design.quietFill
                                .overlay {
                                    if let thumbnail = thumbnails[index] {
                                        Image(uiImage: thumbnail).resizable().scaledToFill()
                                    }
                                }.clipped()
                        }
                    }
                    .frame(height: 56)
                    .clipShape(RoundedRectangle(cornerRadius: Post0Design.fieldRadius, style: .continuous))
                    .overlay {
                        GeometryReader { geometry in
                            RoundedRectangle(cornerRadius: Post0Design.fieldRadius / 2, style: .continuous).strokeBorder(.white, lineWidth: 3)
                                .shadow(radius: 2).frame(width: 20)
                                .offset(x: (geometry.size.width - 20) * time / end)
                            Color.clear.contentShape(Rectangle())
                                .gesture(DragGesture(minimumDistance: 0).onChanged { value in
                                    time = (min(1, max(0, value.location.x / max(1, geometry.size.width))) * end).rounded()
                                })
                        }
                    }
                    .accessibilityHidden(true)
                    Slider(value: $time, in: 0...end, step: 1)
                        .accessibilityLabel("Cover time")
                        .accessibilityValue("\(time / 1000, specifier: "%.2f") seconds")
                }
                Text("Applies to TikTok Direct Post and Instagram Reels. Drafts with a custom cover stay on this iPhone.")
                    .font(.footnote).foregroundStyle(Post0Design.muted)
                if initial != nil {
                    Button("Remove custom cover") { apply(nil); dismiss() }
                }
            }
            .padding(Post0Design.pagePadding)
            .navigationTitle("Edit cover")
            .navigationBarTitleDisplayMode(.inline)
            .post0NavigationBar()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { apply(Int(time)); dismiss() }
                        .disabled(renderedTime != Int(time))
                        .accessibilityIdentifier("saveCover")
                }
            }
            .task {
                for index in 0..<9 {
                    guard !Task.isCancelled else { return }
                    thumbnails[index] = await video.coverImage(at: Int(end * Double(index) / 8), size: 196)
                }
            }
            .task(id: Int(time)) {
                let stamp = Int(time)
                failed = false
                do { try await Task.sleep(for: .milliseconds(60)) } catch { return }
                let frame = await video.coverImage(at: stamp, size: 1280)
                guard !Task.isCancelled else { return }
                failed = frame == nil
                image = frame
                renderedTime = failed ? nil : stamp
            }
        }
        .tint(Post0Design.ink)
        .presentationBackground(Post0Design.canvas)
    }
}
