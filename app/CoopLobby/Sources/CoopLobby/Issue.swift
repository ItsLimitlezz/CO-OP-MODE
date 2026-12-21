import Foundation

/// One squad task: a GitHub issue labeled "co-op", as `gh issue list --json` returns it.
struct Issue: Identifiable, Decodable, Hashable {
    struct Person: Decodable, Hashable { let login: String }
    struct Label: Decodable, Hashable { let name: String }

    let number: Int
    let title: String
    let url: String
    let assignees: [Person]
    let labels: [Label]

    var id: Int { number }

    var inProgress: Bool {
        labels.contains { $0.name == Lobby.claimLabel }
    }

    func isAssigned(to login: String) -> Bool {
        assignees.contains { $0.login.caseInsensitiveCompare(login) == .orderedSame }
    }

    /// Who can take it right now: free, yours, someone else's, or being worked on.
    func status(for me: String) -> Status {
        if inProgress { return .inProgress }
        if !me.isEmpty, isAssigned(to: me) { return .yours }
        if let other = assignees.first { return .taken(by: other.login) }
        return .free
    }

    enum Status: Equatable {
        case free
        case yours
        case taken(by: String)
        case inProgress

        var label: String {
            switch self {
            case .free: return "Free"
            case .yours: return "Yours"
            case .taken(let login): return "@\(login)"
            case .inProgress: return "In progress"
            }
        }

        var canReadyUp: Bool {
            self == .free || self == .yours
        }
    }
}
