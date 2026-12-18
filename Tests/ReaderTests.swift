import Foundation
@main struct ReaderTest {
 static func main() throws {
    let url=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".jsonl")
    defer {try? FileManager.default.removeItem(at:url)}
    let start=#"{"type":"event_msg","payload":{"type":"task_started"}}"#
    let end=#"{"type":"event_msg","payload":{"type":"task_complete"}}"#
    let visible=#"{"type":"response_item","payload":{"type":"message","role":"assistant","phase":"commentary","content":[{"type":"output_text","text":"测试中。"}]}}"#
    let ignored=[visible.replacingOccurrences(of:"assistant",with:"user"),visible.replacingOccurrences(of:"commentary",with:"analysis"),visible.replacingOccurrences(of:"output_text",with:"anything_else")]
    try ([start,visible,end,start]+ignored+[""]).joined(separator:"\n").write(to:url,atomically:true,encoding:.utf8)
    let r=SessionReader(url)
    let a=try r.read()
    precondition(a.0 && a.1==[Update("start")])
    let f=try FileHandle(forWritingTo:url);try f.seekToEnd()
    let msg=Data((visible+"\n"+end+"\n").utf8)
    try f.write(contentsOf:msg.prefix(33))
    let b=try r.read();precondition(!b.0 && b.1.isEmpty)
    try f.write(contentsOf:msg.dropFirst(33));try f.close()
    let c=try r.read();precondition(c.1==[Update("progress","测试中。"),Update("done")])
    let d=try r.read();precondition(d.1.isEmpty)
    try (start+"\n").write(to:url,atomically:true,encoding:.utf8)
    let e=try r.read();precondition(e.0 && e.1.count==1)
    // Include a start record straddling a 4 MiB boundary, then a large attachment.
    let pad=String(repeating:"a",count:4194304-start.utf8.count/2-1)
    try ([start,visible,end,start,pad,""].joined(separator:"\n")).write(to:url,atomically:true,encoding:.utf8)
    let boundary=try r.read()
    precondition(boundary.1 == [Update("start")])
    let large=pad+pad+pad
    try [start,visible,end,start,large,visible,""].joined(separator:"\n").write(to:url,atomically:true,encoding:.utf8)
    let photo=try r.read()
    precondition(photo.1 == [Update("start"),Update("progress","测试中。")])
    let stamp=#""timestamp":"1970-01-01T00:00:02.000Z","#
    func stamped(_ line:String)->String {"{"+stamp+line.dropFirst()+"\n"}
    let call=#"{"type":"response_item","payload":{"type":"custom_tool_call","call_id":"id","name":"exec","input":"private"}}"#
    let output=#"{"type":"response_item","payload":{"type":"custom_tool_call_output","call_id":"id","output":"private"}}"#
    try (stamped(start)+stamped(call)).write(to:url,atomically:true,encoding:.utf8)
    let working=try r.read()
    precondition(working.1.map{$0.kind}==["start"] && r.activity.waiting(for:2000,idle:30,now:32))
    let handle=try FileHandle(forWritingTo:url);try handle.seekToEnd()
    try handle.write(contentsOf:Data(stamped(output).utf8))
    let closed=try r.read()
    precondition(closed.1.isEmpty && r.activity.waiting(for:2000,idle:30,now:32))
    try handle.write(contentsOf:Data(stamped(end).utf8));try handle.close()
    let finished=try r.read()
    precondition(finished.1.map{$0.kind}==["done"] && r.activity.blocked)
    print("OK: private calls do not reset quiet interval, authoritative finish")
    print("OK: image attachments, scope, private channel filter, partial writes, deduplication, truncation")
    if CommandLine.arguments.count>1{
        let source=URL(fileURLWithPath:CommandLine.arguments[1])
        let h=SessionReader(source)
        let v=try h.read()
        print("Actual session:",v.1.map{$0.kind},v.1.map{$0.text.count})
        if CommandLine.arguments.contains("--watch") {
            for _ in 0..<150 {Thread.sleep(forTimeInterval:0.4);let next=try h.read();if !next.1.isEmpty {
             print("New:",next.1.map{$0.kind},next.1.map{$0.text.count});break}}
        }
    }
 }
}
