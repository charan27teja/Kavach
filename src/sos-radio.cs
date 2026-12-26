// The desk's Bluetooth ear and voice for offline SOS packets. src/sos-radio.ts builds it with the C# compiler of Windows
// and starts it, so nobody has to install anything. Needs Windows 10 or 11 with Bluetooth on.
// Out: "R <signal dBm> <sender> <hex>" for every Kavach packet heard, "I <text>" for news, "E <text>" for a problem.
// In: "S <hex> <hex> ..." sets the packets to repeat, "S" alone stops them. The end of the input ends the program.
using System;
using System.Collections.Generic;
using System.Threading;
using Windows.Devices.Bluetooth.Advertisement;
using Windows.Storage.Streams;
public static class SosRadio {
  const ushort Company = 0xFFFF; // reserved by the Bluetooth SIG for tests, which is what a practice is
  static readonly object gate = new object();
  static List<byte[]> packets = new List<byte[]>();
  static bool ended;
  static void Say(string line) { lock (gate) { Console.Out.WriteLine(line); Console.Out.Flush(); } }
  static byte[] Bytes(string hex) { var b = new byte[hex.Length / 2]; for (int i = 0; i < b.Length; i++) b[i] = Convert.ToByte(hex.Substring(i * 2, 2), 16); return b; }
  static void Heard(BluetoothLEAdvertisementWatcher w, BluetoothLEAdvertisementReceivedEventArgs e) {
    foreach (var m in e.Advertisement.ManufacturerData) {
      if (m.CompanyId != Company || m.Data.Length < 4) continue;
      var data = new byte[m.Data.Length]; using (var r = DataReader.FromBuffer(m.Data)) r.ReadBytes(data);
      if (data[0] == 0x4B) Say("R " + e.RawSignalStrengthInDBm + " " + (e.BluetoothAddress & 0xFFFFFF).ToString("x6") + " " + BitConverter.ToString(data).Replace("-", "").ToLowerInvariant());
    }
  }
  static BluetoothLEAdvertisementPublisher Publish(byte[] packet) {
    var p = new BluetoothLEAdvertisementPublisher();
    var data = new DataWriter(); data.WriteBytes(packet);
    p.Advertisement.ManufacturerData.Add(new BluetoothLEManufacturerData(Company, data.DetachBuffer()));
    p.StatusChanged += (s, e) => { if (e.Status == BluetoothLEAdvertisementPublisherStatus.Aborted) Say("E sending " + e.Error); };
    p.Start(); return p;
  }
  static void Repeat() { // one packet at a time, in turn
    for (int turn = 0; ; turn++) {
      List<byte[]> now; lock (gate) { if (ended) return; now = packets; }
      if (now.Count == 0) { Thread.Sleep(200); continue; }
      BluetoothLEAdvertisementPublisher p = null;
      try { p = Publish(now[turn % now.Count]); } catch (Exception e) { Say("E sending " + e.Message.Trim()); }
      for (int i = 0; i < (now.Count == 1 ? 40 : 8); i++) { Thread.Sleep(125); lock (gate) if (ended || packets != now) break; }
      if (p != null) try { p.Stop(); } catch { }
    }
  }
  static int Main() {
    try { Run(); return 0; } catch (Exception e) { Say(e.HResult == unchecked((int)0x800710DF) ? "E Bluetooth is off." : "E " + e.GetBaseException().Message.Trim()); return 1; }
  }
  static void Run() {
    var watcher = new BluetoothLEAdvertisementWatcher { ScanningMode = BluetoothLEScanningMode.Passive };
    try { watcher.AllowExtendedAdvertisements = true; } catch { }
    watcher.Received += Heard;
    // Bluetooth was switched off. The desk starts this program again until it is back.
    watcher.Stopped += (w, e) => { if (ended) return; Say("E Bluetooth is off."); Environment.Exit(2); };
    watcher.Start(); Say("I listening");
    var sender = new Thread(Repeat) { IsBackground = true }; sender.Start();
    string line;
    while ((line = Console.In.ReadLine()) != null) {
      if (!line.StartsWith("S")) continue;
      var next = new List<byte[]>(); foreach (var hex in line.Substring(1).Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries)) next.Add(Bytes(hex));
      lock (gate) packets = next;
    }
    lock (gate) ended = true; watcher.Stop(); sender.Join(1000);
  }
}
