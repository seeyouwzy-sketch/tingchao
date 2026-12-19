import Foundation
import SQLite3
@main struct SelectionTests {
    static func main() throws {
        // Exercise route changes in an isolated metadata store. No messages or real settings are changed.
        let dir=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
        defer {try? FileManager.default.removeItem(at:dir)}
        var db:OpaquePointer?
        let meta=dir.appendingPathComponent(".codex-global-state.sqlite")
        precondition(sqlite3_open(meta.path,&db)==SQLITE_OK)
        defer{sqlite3_close(db)}
        func run(_ sql:String){precondition(sqlite3_exec(db,sql,nil,nil,nil)==SQLITE_OK)}
        let id=UUID().uuidString.lowercased(),other=UUID().uuidString.lowercased()
        run("""
            CREATE TABLE settings(scope TEXT,key TEXT,value TEXT);
            INSERT INTO settings VALUES('global','electron-renderer-content-owner','"owner"');
            INSERT INTO settings VALUES('electron-owner-atoms:owner','desktop-last-route-v1','{"route":"/local/\(id)"}');
            INSERT INTO settings VALUES('electron-owner-atoms:different','desktop-last-route-v1','{"route":"/local/\(other)"}');
            INSERT INTO settings VALUES('electron-owner-atoms:owner','thread-user-activity-times-v1','{"[\\"local\\",\\"\(id)\\"]":2000,"[\\"local\\",\\"\(other)\\"]":3500}');
        """)
        let reader=DesktopSelection(root:dir)
        func select(_ value:String) throws -> SelectedChat? {
            run("UPDATE settings SET value='\(value)' WHERE scope='electron-owner-atoms:owner' AND key='desktop-last-route-v1'")
            return try reader.current()
        }
        let a=try reader.current()
        precondition(a==SelectedChat(id:id,activity:2000))
        let stringRoute=try select("\"/local/\(id)\"")
        precondition(stringRoute==a)
        let suffixed=try select("\"/local/\(id)?view=chat#latest\"")
        precondition(suffixed==a)
        let withRow=try select(#"{"route":"/local/\#(id)?hostId=local","row":{"sidebarArea":"home"}}"#)
        precondition(withRow==a)
        for suffix in ["?hostId=ssh", "?hostId=local&hostId=other","?host%49d=remote","?temporary-chat=true","?threadAccess=x","/extra"] {
            let candidate=try select("\"/local/\(id)\(suffix)\"")
            precondition(candidate==nil)
        }
        let b=try select("{\"route\":\"/local/\(other)\"}")
        precondition(b==SelectedChat(id:other,activity:3500))
        // Invalid or non-local routes must not fall back to another owner's local chat.
        for value in ["{\"route\":\"/new\"}", "\"/new\"", "\"/remote/\(id)\"", "\"/local/not-a-uuid\"",
                      "\"/local/\(id)/extra\"", "{\"route\":null}", "{}", "null", "[]", "{"] {
            let page=try select(value)
            precondition(page==nil)
        }
        let folder=dir.appendingPathComponent("sessions")
        try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
        run("ATTACH DATABASE '\(dir.appendingPathComponent("state_5.sqlite").path)' AS state")
        run("CREATE TABLE state.threads(id TEXT,archived INTEGER,rollout_path TEXT)")
        for (name,valid) in [("rollout-\(id)",true),("rollout-\(id)_\(other)",true),
                             ("rollout-\(other)_\(id)",false),("rollout-\(id)_bad",false),("rollout-\(other)",false)] {
            let file=folder.appendingPathComponent(name+".jsonl")
            try Data().write(to:file)
            run("DELETE FROM state.threads; INSERT INTO state.threads VALUES('\(id)',0,'\(file.path)')")
            let found=try reader.resolve(a!)
            precondition((found != nil)==valid)
        }
        func at(_ s:Double)->Date{Date(timeIntervalSince1970:s)}
        var gate=AutoEntry(now:at(1))
        gate.observe(stringRoute,allow:true,now:at(2))
        gate.observe(a,allow:true,now:at(3)) // same chat, different encoding, same timer
        var task=TaskActivity()
        task.observe(Update("start"),at:2)
        precondition(!gate.ready(task,idle:40,now:at(31.99)))
        precondition(!gate.ready(task,idle:29.99,now:at(32)))
        precondition(gate.ready(task,idle:30,now:at(32))) // no tool activity required
        task.observe(Update("progress",String(repeating:"字",count:340)),at:40)
        task.tool("exec")
        precondition(!gate.ready(task,idle:80,now:at(69.99)))
        precondition(gate.ready(task,idle:30,now:at(70)))
        task.observe(Update("progress","新。"),at:71)
        precondition(!gate.ready(task,idle:100,now:at(100.99)))
        precondition(gate.ready(task,idle:100,now:at(101)))
        for kind in ["answer","done","stop"] {
            var ended=task
            ended.observe(Update(kind),at:102)
            precondition(!gate.ready(ended,idle:200,now:at(201)))
        }
        task.tool("request_user_input_async")
        precondition(!gate.ready(task,idle:200,now:at(201)))
        gate.observe(b,allow:false,now:at(202))
        precondition(gate.pending==nil)
        let fresh=SelectedChat(id:id,activity:205000)
        gate.observe(fresh,allow:true,now:at(205))
        precondition(gate.pending==fresh)
        gate.cancel()
        gate.observe(fresh,allow:true,now:at(206))
        precondition(gate.pending==nil)
        gate.observe(SelectedChat(id:id,activity:210000),allow:true,now:at(218))
        precondition(gate.pending==nil)
        print("OK: object and string routes, single 30s timer, no tool heuristic, user input and text reset, stop, cancellation")
    }
}
