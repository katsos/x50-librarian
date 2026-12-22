// Decompile every function that references a protocol/file-format string. Output: one text file.
import java.io.PrintWriter;
import java.util.*;
import java.util.regex.Pattern;
import ghidra.app.decompiler.DecompInterface;
import ghidra.app.decompiler.DecompileResults;
import ghidra.app.script.GhidraScript;
import ghidra.program.model.address.Address;
import ghidra.program.model.listing.Data;
import ghidra.program.model.listing.Function;
import ghidra.program.model.symbol.Reference;

public class DumpProto extends GhidraScript {
    @Override
    public void run() throws Exception {
        String out = getScriptArgs()[0];
        Pattern p = Pattern.compile(
            "^(Send: |Rcv: |RemoteMIDI|RemoteSynth|FileIO|MIDIOutMM|MIDIInMM|CMIDIOut)|\\*\\.X|\\*\\.PCG|Software\\\\KORG|X41X0|Hardware is not found|synchroniz");
        Map<Function, Set<String>> hits = new TreeMap<>(Comparator.comparing(Function::getEntryPoint));
        for (Data d : currentProgram.getListing().getDefinedData(true)) {
            if (!d.hasStringValue()) continue;
            String s = String.valueOf(d.getValue());
            if (!p.matcher(s).find()) continue;
            for (Reference r : getReferencesTo(d.getAddress())) {
                Function f = getFunctionContaining(r.getFromAddress());
                if (f != null) hits.computeIfAbsent(f, k -> new TreeSet<>()).add(s);
            }
        }
        DecompInterface dec = new DecompInterface();
        dec.openProgram(currentProgram);
        try (PrintWriter w = new PrintWriter(out, "UTF-8")) {
            w.println("// functions: " + hits.size());
            for (Map.Entry<Function, Set<String>> e : hits.entrySet()) {
                Function f = e.getKey();
                Address a = f.getEntryPoint();
                w.println("\n//==== " + f.getName() + " @ " + a + " size=" + f.getBody().getNumAddresses());
                for (String s : e.getValue()) w.println("//   str: " + s);
                DecompileResults r = dec.decompileFunction(f, 120, monitor);
                w.println(r.decompileCompleted() ? r.getDecompiledFunction().getC() : "// decompile failed: " + r.getErrorMessage());
            }
        }
        dec.dispose();
        println("DumpProto wrote " + hits.size() + " functions to " + out);
    }
}
