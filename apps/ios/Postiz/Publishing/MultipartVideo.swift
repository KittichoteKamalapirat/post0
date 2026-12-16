import Foundation

struct MultipartMedia: Sendable {
    let fileURL: URL
    let boundary: String
    let byteCount: Int64

    static func create(file: LocalMedia.File, directory: URL = FileManager.default.temporaryDirectory,
                       boundary: String = "Postiz-" + UUID().uuidString) throws -> MultipartMedia {
        guard !boundary.isEmpty, boundary.utf8.allSatisfy({ (45...57).contains($0) || (65...90).contains($0) || (97...122).contains($0) }) else {
            throw PublishingError.invalidMedia
        }
        let fileURL = directory.appendingPathComponent(UUID().uuidString + ".multipart")
        guard FileManager.default.createFile(atPath: fileURL.path, contents: nil,
                                             attributes: [.posixPermissions: 0o600]) else {
            throw PublishingError.invalidMedia
        }
        do {
            let output = try FileHandle(forWritingTo: fileURL)
            defer { try? output.close() }
            let input = try FileHandle(forReadingFrom: file.url)
            defer { try? input.close() }
            let name = file.isPhoto ? "photo.jpg" : "video.mp4"
            let mime = file.isPhoto ? "image/jpeg" : "video/mp4"
            let header = "--\(boundary)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"\(name)\"\r\nContent-Type: \(mime)\r\n\r\n"
            try output.write(contentsOf: Data(header.utf8))
            var copied: Int64 = 0
            while let chunk = try input.read(upToCount: 256 * 1024), !chunk.isEmpty {
                try Task.checkCancellation()
                copied += Int64(chunk.count)
                guard copied <= file.byteCount else { throw PublishingError.invalidMedia }
                try output.write(contentsOf: chunk)
            }
            guard copied == file.byteCount else { throw PublishingError.invalidMedia }
            try output.write(contentsOf: Data("\r\n--\(boundary)--\r\n".utf8))
            let length = try output.offset()
            return MultipartMedia(fileURL: fileURL, boundary: boundary, byteCount: Int64(length))
        } catch {
            try? FileManager.default.removeItem(at: fileURL)
            throw error
        }
    }

    func remove() { try? FileManager.default.removeItem(at: fileURL) }
}
