// The desk's Bluetooth ear and voice for offline SOS packets. src/sos-radio.ts builds it with the C# compiler of Windows
// and starts it, so nobody has to install anything. Needs Windows 10 or 11 with Bluetooth on.
// Out: "R <signal dBm> <sender> <hex>" for every Pehara packet heard, "I <text>" for news, "N <text>" for a note, "E <text>" for a problem.
// In: "S <hex> <hex> ..." sets the packets to repeat, "S" alone stops them. The end of the input ends the program.
using System;
using System.Collections.Generic;
using System.Threading;
using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.Advertisement;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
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
      if (data[0] == 0x4B && data[1] == 0x32 && data.Length == 8) Offered(e.BluetoothAddress, e.BluetoothAddressType, data, e.RawSignalStrengthInDBm);
      else if (data[0] == 0x4B) Say("R " + e.RawSignalStrengthInDBm + " " + (e.BluetoothAddress & 0xFFFFFF).ToString("x6") + " " + BitConverter.ToString(data).Replace("-", "").ToLowerInvariant());
    }
  }
  // ---- Voice messages ----
  // A phone says that it has one. This computer connects, without pairing, takes the pieces and hangs up. One phone at a time.
  static readonly Guid House = new Guid("50454841-5241-4c49-5645-000000000001"), Sound = new Guid("50454841-5241-4c49-5645-000000000002");
  static readonly Dictionary<string, DateTime> later = new Dictionary<string, DateTime>();
  static bool fetching;
  static void Offered(ulong address, BluetoothAddressType type, byte[] d, short signal) {
    string key = BitConverter.ToString(d, 2, 5); DateTime until;
    lock (gate) { if (ended || fetching || (later.TryGetValue(key, out until) && DateTime.UtcNow < until)) return; fetching = true; }
    new Thread(() => {
      int wait = 2;
      try { if (Fetch(address, type, d[7], signal) >= d[7]) wait = 60; }
      catch (Exception e) { Say("N voice message, trying again. " + e.GetBaseException().Message.Trim().Replace('\n', ' ')); }
      lock (gate) { if (later.Count > 500) later.Clear(); later[key] = DateTime.UtcNow.AddSeconds(wait); fetching = false; }
    }) { IsBackground = true }.Start();
  }
  static T Wait<T>(Windows.Foundation.IAsyncOperation<T> work) { for (int i = 0; i < 600 && work.Status == Windows.Foundation.AsyncStatus.Started; i++) Thread.Sleep(20); if (work.Status == Windows.Foundation.AsyncStatus.Started) { work.Cancel(); throw new Exception("The phone did not answer."); } return work.GetResults(); }
  static int Fetch(ulong address, BluetoothAddressType type, int total, short signal) {
    using (var phone = Wait(BluetoothLEDevice.FromBluetoothAddressAsync(address, type))) {
      if (phone == null) throw new Exception("The phone is gone.");
      var houses = Wait(phone.GetGattServicesForUuidAsync(House, BluetoothCacheMode.Uncached));
      if (houses.Status != GattCommunicationStatus.Success || houses.Services.Count == 0) throw new Exception("No connection, " + houses.Status + ".");
      using (var house = houses.Services[0]) {
        var sounds = Wait(house.GetCharacteristicsForUuidAsync(Sound, BluetoothCacheMode.Uncached));
        if (sounds.Status != GattCommunicationStatus.Success || sounds.Characteristics.Count == 0) throw new Exception("No sound, " + sounds.Status + ".");
        var sound = sounds.Characteristics[0]; var have = new HashSet<int>(); int last = Environment.TickCount;
        sound.ValueChanged += (s, e) => {
          var b = new byte[e.CharacteristicValue.Length]; using (var r = DataReader.FromBuffer(e.CharacteristicValue)) r.ReadBytes(b);
          if (b.Length < 12) return;
          lock (have) { have.Add(b[8]); last = Environment.TickCount; }
          Say("R " + signal + " voice " + BitConverter.ToString(b).Replace("-", "").ToLowerInvariant());
        };
        if (Wait(sound.WriteClientCharacteristicConfigurationDescriptorAsync(GattClientCharacteristicConfigurationDescriptorValue.Notify)) != GattCommunicationStatus.Success) throw new Exception("The phone does not send.");
        for (;;) { Thread.Sleep(50); lock (have) if (have.Count >= total || Environment.TickCount - last > 4000) return have.Count; }
      }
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
    // Newer versions of Windows can listen without a pause.
    try { var p = typeof(BluetoothLEAdvertisementWatcher).GetProperty("ScanParameters"); if (p != null) { p.SetValue(watcher, p.PropertyType.GetMethod("LowLatency").Invoke(null, null), null); Say("N listens without a pause"); } } catch (Exception e) { Say("N usual listening, " + e.GetBaseException().Message.Trim()); }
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
