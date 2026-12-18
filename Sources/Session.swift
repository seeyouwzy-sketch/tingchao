import Foundation

// One quiet interval. An explicit request for the user blocks this turn even
// if the tool that delivered it has already returned.
struct TaskActivity {
    static let quietSeconds:TimeInterval = 30
    private var began:TimeInterval?
    private var lastText:TimeInterval?
    private(set) var blocked = false

    mutating func observe(_ update: Update, at time: TimeInterval) {
        switch update.kind {
        case "start":
            self = TaskActivity()
            began = time
        case "progress": lastText = time
        case "answer", "done", "stop": blocked = true
        default: break
        }
    }
    mutating func tool(_ name:String) {
        if ["request_user_input","send_message_to_user","request_permissions","approval"].contains(where: name.contains) {
            blocked = true
        }
    }
    func matches(_ activityMS:Int64) -> Bool {
        guard let began else {return false}
        return abs(began - Double(activityMS)/1000) < 6
    }
    func waiting(for activityMS:Int64, idle:TimeInterval, now:TimeInterval) -> Bool {
        guard !blocked, matches(activityMS), let since=lastText ?? began else {return false}
        return min(idle,now-since) >= Self.quietSeconds
    }
}

// Read the selected local conversation. Only user-facing message events cross into the UI.
struct Update: Equatable {
    let kind: String
    let text: String
    let time: String
    init(_ kind: String, _ text: String = "", _ time: String = "") {
        self.kind = kind; self.text = text; self.time = time
    }
    var data: [String:String] { ["kind":kind, "text":text, "time":time] }
    static func decode(_ line: Data, onTool: ((String)->Void)? = nil) -> Update? {
        guard line.count < 1048576,
              let x = try? JSONSerialization.jsonObject(with:line) as? [String:Any],
              let p = x["payload"] as? [String:Any], let kind = p["type"] as? String else { return nil }
        let time = x["timestamp"] as? String ?? ""
        if x["type"] as? String == "response_item",
           ["custom_tool_call","function_call"].contains(kind) {
            onTool?(p["name"] as? String ?? "")
            return nil
        }
        if x["type"] as? String == "event_msg" {
            switch kind {
            case "task_started": return Update("start","",time)
            case "task_complete": return Update("done","",time)
            case "turn_aborted","task_aborted": return Update("stop","",time)
            default:return nil
            }
        }
        guard x["type"] as? String == "response_item", kind == "message", p["role"] as? String == "assistant",
              let phase = p["phase"] as? String, ["commentary","final_answer"].contains(phase),
              let content = p["content"] as? [[String:Any]] else { return nil }
        let body = content.compactMap { $0["type"] as? String == "output_text" ? $0["text"] as? String : nil }
            .joined(separator:"\n").components(separatedBy:"<oai-mem-citation>").first?
            .trimmingCharacters(in:.whitespacesAndNewlines) ?? ""
        if body.isEmpty { return nil }
        return Update(phase == "final_answer" ? "answer" : "progress",body,time)
    }
}

final class SessionReader {
    let url: URL
    private var offset: UInt64 = 0
    private var partial = Data()
    private var skip = false
    private var inode: UInt64?
    private(set) var activity = TaskActivity()
    private let clock: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime,.withFractionalSeconds]
        return f
    }()
    init(_ url:URL) { self.url=url }

    // Images can make one user event larger than an entire ordinary turn. Locate
    // the newest complete start record without decoding the embedded attachments.
    private func recentStart(in file:FileHandle, size:UInt64) throws -> UInt64? {
        let block:UInt64=4*1024*1024, overlap:UInt64=1024*1024
        let earliest = size > 16*block ? size-16*block : 0
        let marker=Data(#""task_started""#.utf8)
        var end=size
        while end>earliest {
            let start=max(earliest, end > block ? end-block : 0)
            try file.seek(toOffset:start)
            let length=Int(min(size,end+overlap)-start)
            guard let chunk=try file.read(upToCount:length),chunk.count==length else {return nil}
            var cursor=chunk.endIndex
            while let hit=chunk.range(of:marker,options:.backwards,in:0..<cursor) {
                cursor=hit.lowerBound
                let prev=chunk[..<cursor].lastIndex(of:10)
                guard start==0 || prev != nil,let eol=chunk[cursor...].firstIndex(of:10) else {continue}
                let first=(prev ?? -1)+1
                if eol-first<1048576, Update.decode(chunk[first..<eol])?.kind=="start" {
                    return start+UInt64(first)
                }
            }
            end=start
        }
        return nil
    }

    func read() throws -> (Bool,[Update]) {
        let file=try FileHandle(forReadingFrom:url)
        defer {try? file.close()}
        let info=try FileManager.default.attributesOfItem(atPath:url.path)
        let size=try file.seekToEnd()
        let id=(info[.systemFileNumber] as? NSNumber)?.uint64Value ?? 0
        let reset = inode != id || size < offset
        if reset {
            activity = TaskActivity()
            let start = size > 4194304 ? try recentStart(in:file,size:size) : 0
            offset=start ?? (size-4194304)
            partial=Data(); skip=start==nil
            inode=id
        }
        if size==offset { return (reset,[]) }
        try file.seek(toOffset:offset)
        var updates=[Update]()
        let limit = reset ? size : min(size,offset+4194304)
        while offset < limit {
            guard let chunk=try file.read(upToCount:Int(min(limit-offset,131072))), !chunk.isEmpty else {break}
            offset+=UInt64(chunk.count)
            var start=chunk.startIndex
            while let end=chunk[start...].firstIndex(of:10) {
                if !skip {
                    partial.append(chunk[start..<end])
                    if let e=Update.decode(partial,onTool:{self.activity.tool($0)}) {
                        if let stamp = clock.date(from:e.time)?.timeIntervalSince1970 {
                            activity.observe(e,at:stamp)
                        } else { activity = TaskActivity() }
                        if reset && e.kind=="start" {updates.removeAll()}
                        updates.append(e)
                    }
                }
                partial.removeAll(keepingCapacity:false); skip=false; start=end+1
            }
            if !skip { partial.append(chunk[start...]) }
            if partial.count>=1048576 { partial=Data();skip=true }
        }
        return (reset,updates)
    }
}
