import Foundation
import CallKit
import PushKit
import Combine

/// A pending/active call surfaced to the UI (presents CallView).
struct ActiveCall: Identifiable, Equatable {
    let id: UUID            // CallKit call UUID
    let conversationId: UUID
    let caller: String
    let outgoing: Bool
}

/// CallKit + PushKit (VoIP) coordinator.
///
/// Incoming: a VoIP push (`api/m/calls/start`) wakes the app, we report it to
/// CallKit; answering sets `activeCall`, which RootView presents as CallView.
/// Outgoing: ConversationView sets `activeCall` directly and rings the peer.
///
/// Requires (set up in Xcode / Apple Developer): the **Voice over IP**
/// background mode, the Push Notifications capability, and an APNs auth key
/// (already used for alert push — VoIP needs no separate certificate).
final class CallManager: NSObject, ObservableObject {
    static let shared = CallManager()

    @Published var activeCall: ActiveCall?

    private let provider: CXProvider
    private let callController = CXCallController()
    private var voipRegistry: PKPushRegistry?
    private var pendingByCallId: [UUID: ActiveCall] = [:]

    private override init() {
        let config = CXProviderConfiguration()
        config.supportedHandleTypes = [.generic]
        config.maximumCallsPerCallGroup = 1
        provider = CXProvider(configuration: config)
        super.init()
        provider.setDelegate(self, queue: nil)
    }

    /// Register for VoIP pushes (call once at launch, after sign-in).
    func start() {
        guard voipRegistry == nil else { return }
        let registry = PKPushRegistry(queue: .main)
        registry.delegate = self
        registry.desiredPushTypes = [.voIP]
        voipRegistry = registry
    }

    // MARK: Outgoing

    @MainActor
    func startOutgoing(conversationId: UUID, peerName: String) {
        let call = ActiveCall(id: UUID(), conversationId: conversationId, caller: peerName, outgoing: true)
        activeCall = call
        Task { try? await WebAPI.startCall(conversationId: conversationId) }
    }

    /// End the current call (hangs up CallKit + clears UI).
    @MainActor
    func end() {
        if let call = activeCall {
            provider.reportCall(with: call.id, endedAt: Date(), reason: .remoteEnded)
        }
        activeCall = nil
    }
}

extension CallManager: PKPushRegistryDelegate {
    func pushRegistry(_ registry: PKPushRegistry, didUpdate pushCredentials: PKPushCredentials, for type: PKPushType) {
        let token = pushCredentials.token.map { String(format: "%02x", $0) }.joined()
        Task { await WebAPI.registerVoipPush(token: token) }
    }

    func pushRegistry(
        _ registry: PKPushRegistry,
        didReceiveIncomingPushWith payload: PKPushPayload,
        for type: PKPushType,
        completion: @escaping () -> Void
    ) {
        let dict = payload.dictionaryPayload
        let caller = (dict["caller"] as? String) ?? "Incoming call"
        let conversationId = (dict["conversationId"] as? String).flatMap(UUID.init(uuidString:))
        let callId = (dict["callId"] as? String).flatMap(UUID.init(uuidString:)) ?? UUID()

        // iOS requires reporting an incoming call for every VoIP push.
        let update = CXCallUpdate()
        update.localizedCallerName = caller
        update.hasVideo = false

        if let conversationId {
            pendingByCallId[callId] = ActiveCall(id: callId, conversationId: conversationId, caller: caller, outgoing: false)
        }
        provider.reportNewIncomingCall(with: callId, update: update) { _ in completion() }
    }
}

extension CallManager: CXProviderDelegate {
    func providerDidReset(_ provider: CXProvider) {
        Task { @MainActor in activeCall = nil }
    }

    func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
        if let call = pendingByCallId[action.callUUID] {
            Task { @MainActor in activeCall = call }
        }
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
        pendingByCallId[action.callUUID] = nil
        Task { @MainActor in activeCall = nil }
        action.fulfill()
    }
}
