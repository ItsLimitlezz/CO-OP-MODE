// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "CoopLobby",
    platforms: [.macOS(.v14)],
    targets: [
        .executableTarget(name: "CoopLobby", path: "Sources/CoopLobby")
    ]
)
