// swift-tools-version: 5.9

import PackageDescription

let package = Package(
    name: "Post0Today",
    platforms: [
        .iOS(.v17),
        .macOS(.v14),
    ],
    products: [
        .library(name: "Post0Today", targets: ["Post0Today"]),
    ],
    targets: [
        .target(name: "Post0Today"),
        .testTarget(
            name: "Post0TodayTests",
            dependencies: ["Post0Today"]
        ),
    ]
)
