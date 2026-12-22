// Minimal WinMM SysEx round-trip: send one message, collect SysEx replies for a while.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;

public static class Midi
{
    [StructLayout(LayoutKind.Sequential)]
    struct HDR { public IntPtr lpData; public uint len; public uint recorded; public IntPtr user; public uint flags; public IntPtr next; public IntPtr reserved; public uint offset; [MarshalAs(UnmanagedType.ByValArray, SizeConst = 8)] public IntPtr[] r; }
    delegate void InProc(IntPtr h, uint msg, IntPtr inst, IntPtr p1, IntPtr p2);

    [DllImport("winmm.dll")] static extern uint midiInOpen(out IntPtr h, uint id, InProc cb, IntPtr inst, uint flags);
    [DllImport("winmm.dll")] static extern uint midiInPrepareHeader(IntPtr h, IntPtr hdr, uint cb);
    [DllImport("winmm.dll")] static extern uint midiInAddBuffer(IntPtr h, IntPtr hdr, uint cb);
    [DllImport("winmm.dll")] static extern uint midiInStart(IntPtr h);
    [DllImport("winmm.dll")] static extern uint midiInReset(IntPtr h);
    [DllImport("winmm.dll")] static extern uint midiInClose(IntPtr h);
    [DllImport("winmm.dll")] static extern uint midiOutOpen(out IntPtr h, uint id, IntPtr cb, IntPtr inst, uint flags);
    [DllImport("winmm.dll")] static extern uint midiOutPrepareHeader(IntPtr h, IntPtr hdr, uint cb);
    [DllImport("winmm.dll")] static extern uint midiOutLongMsg(IntPtr h, IntPtr hdr, uint cb);
    [DllImport("winmm.dll")] static extern uint midiOutUnprepareHeader(IntPtr h, IntPtr hdr, uint cb);
    [DllImport("winmm.dll")] static extern uint midiOutClose(IntPtr h);

    static readonly List<byte[]> got = new List<byte[]>();
    static readonly InProc proc = OnIn; // keep the delegate alive
    static readonly uint SZ = (uint)Marshal.SizeOf(typeof(HDR));

    static void OnIn(IntPtr h, uint msg, IntPtr inst, IntPtr p1, IntPtr p2)
    {
        if (msg != 0x3C4) return; // MIM_LONGDATA
        HDR d = (HDR)Marshal.PtrToStructure(p1, typeof(HDR));
        if (d.recorded == 0) return;
        byte[] b = new byte[d.recorded];
        Marshal.Copy(d.lpData, b, 0, b.Length);
        lock (got) got.Add(b);
    }

    static IntPtr NewHdr(int size, byte[] data)
    {
        HDR d = new HDR { lpData = Marshal.AllocHGlobal(size), len = (uint)size, r = new IntPtr[8] };
        if (data != null) Marshal.Copy(data, 0, d.lpData, data.Length);
        IntPtr p = Marshal.AllocHGlobal((int)SZ);
        Marshal.StructureToPtr(d, p, false);
        return p;
    }

    // Returns received SysEx chunks (a long message can span chunks; caller concatenates).
    public static byte[][] Exchange(uint inId, uint outId, byte[] send, int waitMs)
    {
        lock (got) got.Clear();
        IntPtr hin, hout;
        uint e = midiInOpen(out hin, inId, proc, IntPtr.Zero, 0x30000); // CALLBACK_FUNCTION
        if (e != 0) throw new Exception("midiInOpen failed, code " + e + (e == 4 ? " (port in use by another program)" : ""));
        try
        {
            for (int i = 0; i < 8; i++) { IntPtr p = NewHdr(1 << 17, null); midiInPrepareHeader(hin, p, SZ); midiInAddBuffer(hin, p, SZ); }
            midiInStart(hin);
            e = midiOutOpen(out hout, outId, IntPtr.Zero, IntPtr.Zero, 0);
            if (e != 0) throw new Exception("midiOutOpen failed, code " + e + (e == 4 ? " (port in use by another program)" : ""));
            try
            {
                IntPtr o = NewHdr(send.Length, send);
                midiOutPrepareHeader(hout, o, SZ);
                e = midiOutLongMsg(hout, o, SZ);
                if (e != 0) throw new Exception("midiOutLongMsg failed, code " + e);
                Thread.Sleep(waitMs);
                midiOutUnprepareHeader(hout, o, SZ);
            }
            finally { midiOutClose(hout); }
        }
        finally { midiInReset(hin); midiInClose(hin); }
        lock (got) return got.ToArray();
    }
}
