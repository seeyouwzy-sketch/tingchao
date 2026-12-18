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
        let a=try reader.current()
        precondition(a==SelectedChat(id:id,activity:2000))
        run("UPDATE settings SET value='{\"route\":\"/local/\(other)\"}' WHERE scope='electron-owner-atoms:owner' AND key='desktop-last-route-v1'")
        let b=try reader.current()
        precondition(b==SelectedChat(id:other,activity:3500))
        run("UPDATE settings SET value='{\"route\":\"/new\"}' WHERE key='desktop-last-route-v1'")
        let nilPage=try reader.current()
        precondition(nilPage==nil)
        func at(_ s:Double)->Date{Date(timeIntervalSince1970:s)}
        var gate=AutoEntry(now:at(1))
        gate.observe(a,allow:true,now:at(2))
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
        print("OK: route, single 30s timer, no tool heuristic, user input and text reset, stop, cancellation")
    }
}
