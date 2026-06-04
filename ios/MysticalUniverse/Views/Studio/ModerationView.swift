import SwiftUI

/// Staff moderation queue: open reports across comments, posts, and articles.
struct ModerationView: View {
    @State private var reports: [ModerationService.ModReport] = []
    @State private var state: Loadable<Void> = .idle

    var body: some View {
        ScrollView {
            switch state {
            case .idle, .loading: ProgressView().tint(Theme.accent).padding(.top, 60)
            case .failed(let m): ErrorState(message: m) { Task { await load() } }
            case .loaded where reports.isEmpty:
                ContentUnavailableView("Queue clear", systemImage: "checkmark.shield",
                    description: Text("No open reports.")).padding(.top, 60)
            case .loaded:
                LazyVStack(spacing: 12) {
                    ForEach(reports) { report in row(report) }
                }
                .padding(16)
            }
        }
        .appBackground()
        .navigationTitle("Moderation")
        .navigationBarTitleDisplayMode(.inline)
        .task { if case .idle = state { await load() } }
    }

    private func row(_ report: ModerationService.ModReport) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Pill(text: report.kind)
                Spacer()
                Text("by \(report.reporterName)").font(Theme.body(11)).foregroundStyle(Theme.muted)
            }
            Text(report.preview).font(Theme.body(14)).foregroundStyle(Theme.snow).lineLimit(3)
            Text("Reason: \(report.reason)").font(Theme.body(12)).foregroundStyle(Theme.muted)
            HStack(spacing: 10) {
                if report.kind == "comment", let cid = report.targetId {
                    Button("Hide") { Task { try? await ModerationService.hideComment(id: cid, hidden: true); await resolve(report) } }
                        .font(Theme.body(13, .semibold)).foregroundStyle(.orange)
                }
                Button("Resolve") { Task { await resolve(report) } }
                    .font(Theme.body(13, .semibold)).foregroundStyle(Theme.accent)
                Button("Dismiss") { Task { await resolve(report, status: "dismissed") } }
                    .font(Theme.body(13)).foregroundStyle(Theme.muted)
            }
        }
        .padding(14).cardSurface()
    }

    private func load() async {
        state = .loading
        reports = (try? await ModerationService.openReports()) ?? []
        state = .loaded(())
    }

    private func resolve(_ report: ModerationService.ModReport, status: String = "resolved") async {
        try? await ModerationService.resolve(report, status: status)
        reports.removeAll { $0.id == report.id }
    }
}
