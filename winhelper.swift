// 遮字幕窗口探测器 · 作者 asa
// 用法：winhelper <bundleId 前缀>
// 输出：最前面应用的bundleId | 该应用有没有"显示在屏幕上的窗口"(1/0) | 该应用是否在运行(1/0)
// 说明：最小化的窗口不在屏幕窗口列表里 → 自然算作"没有可见窗口"，
//      这样最小化绑定应用时遮挡条也会跟着隐藏。只读窗口元数据，无需录屏/辅助功能权限。
import AppKit

let target = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : ""

let front = NSWorkspace.shared.frontmostApplication?.bundleIdentifier ?? ""

let running = !target.isEmpty && NSWorkspace.shared.runningApplications.contains {
    ($0.bundleIdentifier ?? "").hasPrefix(target)
}

var hasWindow = false
if !target.isEmpty,
   let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] {
    for w in list {
        guard let layer = w[kCGWindowLayer as String] as? Int, layer == 0 else { continue }
        guard let pid = w[kCGWindowOwnerPID as String] as? pid_t else { continue }
        guard let b = w[kCGWindowBounds as String] as? [String: Any],
              let width = b["Width"] as? Double, let height = b["Height"] as? Double,
              width > 80, height > 80 else { continue }
        if let appBid = NSRunningApplication(processIdentifier: pid)?.bundleIdentifier,
           appBid.hasPrefix(target) {
            hasWindow = true
            break
        }
    }
}

print("\(front)|\(hasWindow ? 1 : 0)|\(running ? 1 : 0)")
