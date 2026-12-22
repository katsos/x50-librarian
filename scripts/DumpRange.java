// Decompile every function whose entry lies in [start, end). Args: outfile startHex endHex
import java.io.PrintWriter;
import ghidra.app.decompiler.DecompInterface;
import ghidra.app.decompiler.DecompileResults;
import ghidra.app.script.GhidraScript;
import ghidra.program.model.address.Address;
import ghidra.program.model.listing.Function;

public class DumpRange extends GhidraScript {
    @Override
    public void run() throws Exception {
        String[] a = getScriptArgs();
        Address s = toAddr(a[1]), e = toAddr(a[2]);
        DecompInterface dec = new DecompInterface();
        dec.openProgram(currentProgram);
        int n = 0;
        try (PrintWriter w = new PrintWriter(a[0], "UTF-8")) {
            for (Function f : currentProgram.getFunctionManager().getFunctions(s, true)) {
                if (f.getEntryPoint().compareTo(e) >= 0) break;
                w.println("\n//==== " + f.getName() + " @ " + f.getEntryPoint() + " size=" + f.getBody().getNumAddresses());
                DecompileResults r = dec.decompileFunction(f, 120, monitor);
                w.println(r.decompileCompleted() ? r.getDecompiledFunction().getC() : "// failed: " + r.getErrorMessage());
                n++;
            }
        }
        dec.dispose();
        println("DumpRange wrote " + n + " functions");
    }
}
