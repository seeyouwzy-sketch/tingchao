import Foundation
import SQLite3

struct SelectedChat: Equatable {
    let id: String
    let activity: Int64
}

struct LocalChat {
    let id: String
    let url: URL
}

private func row(_ file: URL, _ sql: String, _ argument: String? = nil) throws -> [String]? {
    var conn: OpaquePointer?
    let flags = SQLITE_OPEN_READONLY | SQLITE_OPEN_NOMUTEX
    defer { sqlite3_close(conn) }
    guard sqlite3_open_v2(file.path,&conn,flags,nil)==SQLITE_OK else { throw CocoaError(.fileReadNoPermission) }
    sqlite3_busy_timeout(conn,100)
    var st: OpaquePointer?
    defer { sqlite3_finalize(st) }
    guard sqlite3_prepare_v2(conn,sql,-1,&st,nil)==SQLITE_OK else {throw CocoaError(.fileReadUnknown)}
    if let argument {
        let copied = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
        guard sqlite3_bind_text(st,1,argument,-1,copied)==SQLITE_OK else {throw CocoaError(.fileReadUnknown)}
    }
    switch sqlite3_step(st) {
    case SQLITE_DONE:return nil
    case SQLITE_ROW:return (0..<sqlite3_column_count(st)).map { i in
        guard let c=sqlite3_column_text(st,i) else {return ""}
        return String(cString:c)
    }
    default:throw CocoaError(.fileReadUnknown)
    }
}

// Resolve the selected local page of the current desktop account. Never rank log files by mtime.
struct DesktopSelection {
    let root:URL
    init(root:URL = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".codex")){self.root=root}
    func current() throws -> SelectedChat? {
        // Codex stores desktop-last-route-v1 as either a JSON string or an object with a route field.
        let sql="""
        SELECT CASE
            WHEN NOT json_valid(r.value) THEN NULL
            WHEN json_type(r.value)='text' THEN json_extract(r.value,'$')
            ELSE json_extract(r.value,'$.route')
        END, a.value
        FROM settings o JOIN settings r ON r.scope='electron-owner-atoms:'||json_extract(o.value,'$')
        LEFT JOIN settings a ON a.scope=r.scope AND a.key='thread-user-activity-times-v1'
        WHERE o.scope='global' AND o.key='electron-renderer-content-owner' AND r.key='desktop-last-route-v1'
        """
        guard let cols=try row(root.appendingPathComponent(".codex-global-state.sqlite"),sql) else{return nil}
        guard cols[0].hasPrefix("/local/"), let route=URLComponents(string:cols[0]),
              let uuid=UUID(uuidString:String(route.percentEncodedPath.dropFirst("/local/".count))) else {return nil}
        // Remote hosts can use the same /local/ path as this Mac.
        let query=route.queryItems ?? []
        let hosts=query.filter { $0.name=="hostId" }
        guard hosts.isEmpty || (hosts.count==1 && hosts[0].value=="local"),
              !query.contains(where:{ $0.name=="threadAccess" || ($0.name=="temporary-chat" && $0.value=="true") }) else {return nil}
        let id=uuid.uuidString.lowercased()
        let times=(try? JSONSerialization.jsonObject(with:Data(cols[1].utf8))) as? [String:Any]
        let stamp=(times?["[\"local\",\"\(id)\"]"] as? NSNumber)?.int64Value ?? 0
        return SelectedChat(id:id,activity:stamp)
    }
    func resolve(_ selected:SelectedChat) throws -> LocalChat? {
        let sql="SELECT rollout_path FROM threads WHERE id=? AND archived=0"
        guard let data=try row(root.appendingPathComponent("state_5.sqlite"),sql,selected.id) else{return nil}
        let file=URL(fileURLWithPath:data[0]).resolvingSymlinksInPath().standardizedFileURL
        let directory=root.appendingPathComponent("sessions").resolvingSymlinksInPath().standardizedFileURL
        // Some rollouts append a second UUID. Only the first identifies the conversation.
        let parts=file.deletingPathExtension().lastPathComponent.split(separator:"_",omittingEmptySubsequences:false)
        guard file.path.hasPrefix(directory.path+"/"), file.pathExtension=="jsonl",
              parts.count==1 || (parts.count==2 && UUID(uuidString:String(parts[1])) != nil),
              parts[0]==selected.id || parts[0].hasSuffix("-"+selected.id),
              FileManager.default.isReadableFile(atPath:file.path) else{return nil}
        return LocalChat(id:selected.id,url:file)
    }
}

struct AutoEntry {
    private(set) var pending:SelectedChat?
    private var latest:Int64
    init(now:Date=Date()){
        latest=Int64(now.timeIntervalSince1970*1000)
    }
    mutating func cancel(){pending=nil}
    mutating func observe(_ selection:SelectedChat?,allow:Bool,now:Date=Date()){
        if selection != pending || !allow {pending=nil}
        guard let chat=selection,chat.activity>latest else{return}
        latest=chat.activity
        let t=now.timeIntervalSince1970
        guard allow,abs(t-Double(chat.activity)/1000)<8 else{return}
        pending=chat
    }
    func ready(_ activity:TaskActivity, idle:Double, now:Date=Date())->Bool {
        guard let pending else{return false}
        return activity.waiting(for:pending.activity,idle:idle,now:now.timeIntervalSince1970)
    }
}
