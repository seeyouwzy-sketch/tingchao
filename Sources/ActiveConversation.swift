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
        let sql="""
        SELECT json_extract(r.value,'$.route'), a.value
        FROM settings o JOIN settings r ON r.scope='electron-owner-atoms:'||json_extract(o.value,'$')
        LEFT JOIN settings a ON a.scope=r.scope AND a.key='thread-user-activity-times-v1'
        WHERE o.scope='global' AND o.key='electron-renderer-content-owner' AND r.key='desktop-last-route-v1'
        """
        guard let cols=try row(root.appendingPathComponent(".codex-global-state.sqlite"),sql) else{return nil}
        let route=cols[0].prefix{ $0 != "?" && $0 != "#" }.split(separator:"/")
        guard route.count==2,route[0]=="local",cols[0].hasPrefix("/local/"),
              let uuid=UUID(uuidString:String(route[1])) else {return nil}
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
        guard file.path.hasPrefix(directory.path+"/"), file.lastPathComponent.hasSuffix(selected.id+".jsonl"),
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
