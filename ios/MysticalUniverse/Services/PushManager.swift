import SwiftUI
import UserNotifications

/// Handles APNs registration callbacks and forwards the device token to the
/// web `/api/m/push/register` endpoint.
final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let token = deviceToken.map { String(format: "%02x", $0) }.joined()
        PushManager.lastToken = token
        Task { await WebAPI.registerPush(token: token) }
    }

    func application(_ application: UIApplication,
                     didFailToRegisterForRemoteNotificationsWithError error: Error) {
        print("Remote notifications registration failed:", error.localizedDescription)
    }
}

enum PushManager {
    static var lastToken: String?

    /// Ask permission (once) and register for remote notifications.
    @MainActor
    static func requestAndRegister() {
        Task {
            let center = UNUserNotificationCenter.current()
            let granted = (try? await center.requestAuthorization(options: [.alert, .badge, .sound])) ?? false
            if granted { UIApplication.shared.registerForRemoteNotifications() }
        }
    }

    /// Remove this device's token on sign-out.
    static func unregister() {
        guard let token = lastToken else { return }
        Task { await WebAPI.unregisterPush(token: token) }
    }
}
