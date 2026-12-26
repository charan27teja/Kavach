// Pehara as a program: one window without a browser around it, full screen from the start.
// It shows the same control room as http://127.0.0.1:3215/admin and starts the desk when it is not running yet.
// Written in C# 5, the newest that the compiler inside every Windows understands. Build it with: npm run desktop
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Pehara")]
[assembly: AssemblyProduct("Pehara")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: TargetFramework(".NETFramework,Version=v4.8")]

static class Program
{
    public static int Port = 3215;
    public static string Folder, Flags = "";
    public static bool Windowed;
    public static readonly string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Pehara");
    public static uint Wake;

    // Pehara.exe [--folder <project>] [--port 3215] [--window] [--flags "<switches for the web engine>"]
    [STAThread]
    static void Main(string[] args)
    {
        for (int i = 0; i < args.Length; i++)
        {
            string next = i + 1 < args.Length ? args[i + 1] : "";
            if (args[i] == "--window") Windowed = true;
            else if (args[i] == "--folder") { Folder = next; i++; }
            else if (args[i] == "--port") { int.TryParse(next, out Port); i++; }
            else if (args[i] == "--flags") { Flags = next; i++; }
        }
        if (Folder == null) Folder = Desk.Find();
        Wake = Native.RegisterWindowMessage("Pehara.Show." + Port);
        bool first;
        using (new Mutex(true, "Local\\Pehara." + Port, out first))
        {
            if (!first) // It is open already, so bring that window to the front.
            {
                Native.AllowSetForegroundWindow(-1);
                Native.PostMessage((IntPtr)0xFFFF, Wake, IntPtr.Zero, IntPtr.Zero);
                return;
            }
            Native.SetCurrentProcessExplicitAppUserModelID("Pehara.ControlRoom");
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new ControlRoom());
        }
    }
}

/// <summary>The program behind the pages: a Node server in the project folder.</summary>
sealed class Desk
{
    Process own;
    IntPtr job;
    StreamWriter log;
    /// <summary>This program has started a desk before, so it is responsible for it.</summary>
    public bool Began { get; private set; }
    public static readonly string Log = Path.Combine(Program.Home, "desk.log");
    public static string Address { get { return "http://127.0.0.1:" + Program.Port; } }
    public bool Ours { get { try { return own != null && !own.HasExited; } catch (InvalidOperationException) { return false; } } }

    static bool Has(string folder) { return folder != null && File.Exists(Path.Combine(folder, "src", "pehara.ts")); }

    /// <summary>The folder noted at installation, else the project that this program lies in.</summary>
    public static string Find()
    {
        string here = AppDomain.CurrentDomain.BaseDirectory, note = Path.Combine(here, "folder.txt");
        if (File.Exists(note)) return File.ReadAllText(note).Trim();
        for (DirectoryInfo d = new DirectoryInfo(here); d != null; d = d.Parent) if (Has(d.FullName)) return d.FullName;
        return null;
    }

    /// <summary>True when Pehara answers, false when another program does, null when nobody does.</summary>
    public static Task<bool?> Answers()
    {
        return Task.Run<bool?>(() =>
        {
            // Asking a closed port takes Windows two seconds, its list of open ones is there at once.
            if (!Array.Exists(IPGlobalProperties.GetIPGlobalProperties().GetActiveTcpListeners(), (x) => x.Port == Program.Port)) return null;
            try
            {
                HttpWebRequest ask = (HttpWebRequest)WebRequest.Create(Address + "/admin");
                ask.Proxy = null; ask.Timeout = 4000; ask.ReadWriteTimeout = 4000; ask.KeepAlive = false;
                using (WebResponse res = ask.GetResponse())
                using (StreamReader text = new StreamReader(res.GetResponseStream())) return text.ReadToEnd().Contains("Pehara");
            }
            catch (WebException e) { return e.Response != null ? (bool?)false : null; }
            catch (IOException) { return null; }
        });
    }

    static string Node()
    {
        List<string> at = new List<string>((Environment.GetEnvironmentVariable("PATH") ?? "").Split(';'));
        at.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs"));
        foreach (string dir in at)
        {
            try { string file = Path.Combine(dir.Trim().Trim('"'), "node.exe"); if (dir.Trim() != "" && File.Exists(file)) return file; }
            catch (ArgumentException) { } // a broken entry in PATH
        }
        return null;
    }

    /// <summary>Starts the desk. Returns what is wrong, or null.</summary>
    public string Start()
    {
        string node = Node();
        if (!Has(Program.Folder)) return "The Pehara project folder was not found" + (string.IsNullOrEmpty(Program.Folder) ? "." : ":\n" + Program.Folder) + "\nOpen the project folder and run: npm run desktop";
        if (node == null) return "Node.js is missing on this computer.\nInstall it from nodejs.org, then open Pehara again.";
        if (!Directory.Exists(Path.Combine(Program.Folder, "node_modules"))) return "Some parts of the project are not installed yet.\nOpen the project folder and run: npm ci";
        Stop();
        Directory.CreateDirectory(Program.Home);
        StreamWriter file = log = new StreamWriter(new FileStream(Log, FileMode.Create, FileAccess.Write, FileShare.ReadWrite), new UTF8Encoding(false)) { AutoFlush = true };
        ProcessStartInfo how = new ProcessStartInfo(node, "--env-file-if-exists=.env src/pehara.ts")
        {
            WorkingDirectory = Program.Folder, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
        };
        how.EnvironmentVariables["PORT"] = Program.Port.ToString();
        own = new Process { StartInfo = how };
        DataReceivedEventHandler write = (s, e) => { if (e.Data != null) lock (file) try { file.WriteLine(e.Data); } catch (ObjectDisposedException) { } };
        own.OutputDataReceived += write;
        own.ErrorDataReceived += write;
        own.Start();
        Began = true;
        // Windows ends the desk and everything it started together with this program, even after a crash.
        if (job == IntPtr.Zero) job = Native.EndTogether();
        Native.AssignProcessToJobObject(job, own.Handle);
        own.BeginOutputReadLine();
        own.BeginErrorReadLine();
        return null;
    }

    /// <summary>The last line that the desk wrote before it gave up.</summary>
    public static string LastWords()
    {
        try
        {
            using (StreamReader r = new StreamReader(new FileStream(Log, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)))
            {
                string last = "", line;
                while ((line = r.ReadLine()) != null) if (line.Trim() != "") last = line.Trim();
                return last.Length > 220 ? last.Substring(0, 220) : last;
            }
        }
        catch (IOException) { return ""; }
    }

    public void Stop()
    {
        if (job != IntPtr.Zero) { Native.CloseHandle(job); job = IntPtr.Zero; } // takes the public link and the Tealtooth listener along
        if (own != null) { try { if (!own.HasExited) own.WaitForExit(3000); } catch (InvalidOperationException) { } own.Dispose(); own = null; }
        if (log != null) { lock (log) log.Dispose(); log = null; }
    }
}

/// <summary>What both kinds of window share.</summary>
abstract class Pane : Form
{
    protected static CoreWebView2Environment Engine;
    protected static readonly Icon Mark = new Icon(Assembly.GetExecutingAssembly().GetManifestResourceStream("pehara.ico"));
    protected static readonly Icon SmallMark = new Icon(Assembly.GetExecutingAssembly().GetManifestResourceStream("pehara.ico"), SystemInformation.SmallIconSize);
    protected WebView2 Web;

    protected Pane()
    {
        Text = "Pehara"; Icon = Mark; BackColor = Cover.Ground; AutoScaleMode = AutoScaleMode.None;
        KeyPreview = true;
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        Native.SendMessage(Handle, 0x80, IntPtr.Zero, SmallMark.Handle); // a sharp one for the title bar
    }

    protected static bool Own(string url)
    {
        Uri u;
        return Uri.TryCreate(url, UriKind.Absolute, out u) && u.Scheme == "http" && u.IsLoopback && u.Port == Program.Port;
    }

    protected static bool Outside(string url) { return (url.StartsWith("http://") || url.StartsWith("https://")) && !Own(url); }

    protected static void Browse(string url)
    {
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch (System.ComponentModel.Win32Exception) { } // no browser
    }

    protected async Task Attach()
    {
        Web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Cover.Ground };
        Controls.Add(Web);
        await Web.EnsureCoreWebView2Async(Engine);
        CoreWebView2 core = Web.CoreWebView2;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsSwipeNavigationEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        // The sources of a map open in the normal browser, pages of Pehara in a window of their own.
        core.NavigationStarting += (s, e) => { if (Outside(e.Uri)) { e.Cancel = true; Browse(e.Uri); } };
        core.NewWindowRequested += async (s, e) =>
        {
            e.Handled = true;
            if (!Own(e.Uri)) { if (Outside(e.Uri)) Browse(e.Uri); return; }
            using (e.GetDeferral())
            {
                Side side = new Side(e.WindowFeatures, this);
                side.Show();
                await side.Open();
                e.NewWindow = side.Web.CoreWebView2;
            }
        };
        core.DocumentTitleChanged += (s, e) => Text = string.IsNullOrEmpty(core.DocumentTitle) || core.DocumentTitle.StartsWith("http") || core.DocumentTitle.StartsWith("127.") ? "Pehara" : core.DocumentTitle;
        core.WindowCloseRequested += (s, e) => Close();
    }
}

/// <summary>A page that Pehara opens beside the control room, such as the driver's screen.</summary>
sealed class Side : Pane
{
    public Side(CoreWebView2WindowFeatures f, Form over)
    {
        Rectangle room = Screen.FromControl(over).WorkingArea;
        StartPosition = FormStartPosition.Manual;
        if (f != null && f.HasSize)
        {
            float k = over.DeviceDpi / 96f;
            ClientSize = new Size(Math.Min((int)(f.Width * k), room.Width), Math.Min((int)(f.Height * k), room.Height - (int)(60 * k)));
            Location = new Point(room.Left + (room.Width - Width) / 2, room.Top + (room.Height - Height) / 2);
        }
        else { Bounds = Rectangle.Inflate(room, -room.Width / 10, -room.Height / 10); WindowState = FormWindowState.Maximized; }
    }

    public Task Open() { return Attach(); }
}

/// <summary>The main window: full screen, with a small bar at the top edge to leave it.</summary>
sealed class ControlRoom : Pane
{
    readonly Desk desk = new Desk();
    readonly Cover cover = new Cover();
    readonly System.Windows.Forms.Timer watch = new System.Windows.Forms.Timer { Interval = 4000 };
    bool full, opened, busy, lost, leaving, greeted;
    Rectangle window;
    int failed;

    public ControlRoom()
    {
        Rectangle room = Screen.PrimaryScreen.WorkingArea;
        StartPosition = FormStartPosition.Manual;
        Bounds = window = Rectangle.Inflate(room, -room.Width / 10, -room.Height / 10);
        MinimumSize = new Size(640, 480);
        cover.Dock = DockStyle.Fill;
        cover.Again += async () => await Open();
        Controls.Add(cover);
        if (!Program.Windowed) Full(true);
        KeyDown += Keys_;
        watch.Tick += async (s, e) => { Fit(); await Watch(); };
        // The screen of a control room stays on.
        Native.SetThreadExecutionState(0x80000003);
    }

    // Without a frame Windows would not minimise it from the taskbar.
    protected override CreateParams CreateParams { get { CreateParams p = base.CreateParams; p.Style |= 0x20000 | 0x80000; return p; } }

    protected override async void OnShown(EventArgs e) { base.OnShown(e); Activate(); watch.Start(); await Open(); }

    protected override void WndProc(ref Message m)
    {
        if (Program.Wake != 0 && m.Msg == Program.Wake) { if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal; Activate(); Native.SetForegroundWindow(Handle); }
        // The button for the largest window, or a double click on the title, goes back to full screen.
        if (m.Msg == 0x112 && !full && ((int)m.WParam & 0xFFF0) == 0xF030) { Full(true); return; }
        base.WndProc(ref m);
    }

    // ---------- Full screen ----------
    void Full(bool on)
    {
        Rectangle here = Screen.FromControl(this).Bounds;
        if (on && !full && WindowState == FormWindowState.Normal) window = Bounds;
        full = on;
        WindowState = FormWindowState.Normal;
        FormBorderStyle = on ? FormBorderStyle.None : FormBorderStyle.Sizable;
        Bounds = on ? here : here.IntersectsWith(window) ? window : Rectangle.Inflate(here, -here.Width / 10, -here.Height / 10);
        Tell(on ? "full" : "window");
    }

    /// <summary>Follows a projector that is plugged in or a changed resolution.</summary>
    void Fit() { Tell(Screen.AllScreens.Length > 1 ? "screens" : "screen"); if (full && WindowState == FormWindowState.Normal) { Rectangle all = Screen.FromControl(this).Bounds; if (Bounds != all) Bounds = all; } }

    void OtherScreen()
    {
        Screen[] all = Screen.AllScreens;
        Screen next = all[(Array.FindIndex(all, (x) => x.DeviceName == Screen.FromControl(this).DeviceName) + 1) % all.Length];
        Bounds = next.Bounds;
    }

    void Keys_(object sender, KeyEventArgs e) { if (e.KeyCode == Keys.F11) { e.Handled = true; Full(!full); } }

    void Tell(string what) { if (Web != null && Web.CoreWebView2 != null) Web.CoreWebView2.PostWebMessageAsString(what); }

    // ---------- Start ----------
    async Task Open()
    {
        if (busy) return;
        busy = true;
        try
        {
            cover.Say("Opening the control room");
            if (Engine == null)
            {
                CoreWebView2EnvironmentOptions how = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required " + Program.Flags);
                try { Engine = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Home, "web" + (Program.Port == 3215 ? "" : "-" + Program.Port)), how); }
                catch (WebView2RuntimeNotFoundException) { cover.Fail("A part of Windows is missing.\nInstall \"Microsoft Edge WebView2 Runtime\" from microsoft.com, then try again."); return; }
            }
            bool? there = await Desk.Answers();
            if (there == false) { cover.Fail("Another program uses the place of the desk (port " + Program.Port + ").\nClose it, then try again."); return; }
            if (there == null)
            {
                string wrong = desk.Start();
                if (wrong != null) { cover.Fail(wrong); return; }
                cover.Say("Starting the desk");
                for (int i = 0; there != true; i++)
                {
                    await Task.Delay(300);
                    if (!desk.Ours) { await Task.Delay(300); cover.Fail("The desk stopped while starting.\n" + Desk.LastWords(), true); return; }
                    if (i > 150) { cover.Fail("The desk does not answer.", true); return; }
                    there = await Desk.Answers();
                }
            }
            if (leaving) return;
            if (Web == null)
            {
                await Attach();
                CoreWebView2 core = Web.CoreWebView2;
                Web.KeyDown += Keys_;
                await core.AddScriptToExecuteOnDocumentCreatedAsync(new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("bar.js"), Encoding.UTF8).ReadToEnd());
                core.WebMessageReceived += (s, e) => { if (Own(e.Source)) Do(e.TryGetWebMessageAsString()); };
                core.NavigationCompleted += (s, e) => { if (e.IsSuccess) { cover.Hide(); Web.Focus(); } };
                core.ProcessFailed += Broken;
            }
            Web.CoreWebView2.Navigate(Desk.Address + "/admin");
            opened = true; lost = false; failed = 0;
        }
        catch (Exception e) { cover.Fail("Pehara could not open.\n" + e.Message, true); }
        finally { busy = false; }
    }

    void Do(string what)
    {
        if (what == "close") Close();
        else if (what == "min") WindowState = FormWindowState.Minimized;
        else if (what == "full") Full(!full);
        else if (what == "other") OtherScreen();
        else if (what == "start") { if (lost && !desk.Ours) { string wrong = desk.Start(); if (wrong != null) MessageBox.Show(this, wrong, "Pehara"); } }
        else if (what == "ready") { Tell(full ? "full" : "window"); Tell(Screen.AllScreens.Length > 1 ? "screens" : "screen"); if (lost) Tell("lost"); if (!greeted && full) Tell("hello"); greeted = true; }
    }

    async void Broken(object sender, CoreWebView2ProcessFailedEventArgs e)
    {
        if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) { Web.Reload(); return; }
        if (e.ProcessFailedKind != CoreWebView2ProcessFailedKind.BrowserProcessExited) return; // the others repair themselves
        cover.Say("Opening the control room"); cover.Show(); cover.BringToFront();
        Controls.Remove(Web); Web.Dispose(); Web = null; Engine = null; opened = false;
        await Open();
    }

    // ---------- While it runs ----------
    /// <summary>
    /// The last picture stays visible while the desk is away. A desk that this program started comes back at once. One that
    /// somebody else runs may just be restarting, so the page only offers to start one here after half a minute.
    /// </summary>
    async Task Watch()
    {
        if (!opened || busy || leaving) return;
        busy = true;
        try
        {
            if (await Desk.Answers() == true)
            {
                failed = 0;
                if (lost) { lost = false; Tell("back"); Web.Reload(); } // the sign-in of the old desk is gone
                return;
            }
            failed++;
            bool gone = desk.Began && !desk.Ours;
            if ((failed >= 2 || gone) && !lost) { lost = true; Tell("lost"); }
            if (gone) desk.Start();
            else if (failed == 8 && !desk.Began) Tell("offer");
        }
        finally { busy = false; }
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (e.CloseReason == CloseReason.UserClosing && desk.Ours && !leaving &&
            MessageBox.Show(this, "The desk stops too. Messages, calls and SOS are not received until you open Pehara again.", "Close Pehara?", MessageBoxButtons.OKCancel, MessageBoxIcon.None, MessageBoxDefaultButton.Button2) != DialogResult.OK) e.Cancel = true;
        base.OnFormClosing(e);
        if (e.Cancel) return;
        leaving = true; watch.Stop(); Hide(); desk.Stop();
    }
}

/// <summary>What is seen until the first page is there, and when something is wrong.</summary>
sealed class Cover : Control
{
    // The same look and places as the start screen of the page (#loader in pehara.css), so that one turns into the other unnoticed.
    public static readonly Color Ground = ColorTranslator.FromHtml("#eaf4f2");
    static readonly Color Ink = ColorTranslator.FromHtml("#102c44"), Muted = ColorTranslator.FromHtml("#45616b"), Line = ColorTranslator.FromHtml("#c9dedb"), Teal = ColorTranslator.FromHtml("#00776f");
    readonly Image logo = Image.FromStream(Assembly.GetExecutingAssembly().GetManifestResourceStream("pehara.png"));
    readonly System.Windows.Forms.Timer beat = new System.Windows.Forms.Timer { Interval = 16 };
    readonly Stopwatch clock = Stopwatch.StartNew();
    readonly Button again, details, close;
    string text = "";
    bool wrong;
    public event Action Again;

    public Cover()
    {
        DoubleBuffered = true; ResizeRedraw = true; BackColor = Ground;
        again = Key("Try again", true, () => { if (Again != null) Again(); });
        details = Key("Show details", false, () => { try { Process.Start("notepad.exe", "\"" + Desk.Log + "\""); } catch (System.ComponentModel.Win32Exception) { } });
        close = Key("Close", false, () => FindForm().Close());
        beat.Tick += (s, e) => Invalidate(new Rectangle(0, Height / 2 + U(58), Width, U(12)));
    }

    int U(float n) { return (int)Math.Round(n * DeviceDpi / 96f); }

    Button Key(string name, bool main, Action press)
    {
        Button b = new Button { Text = name, FlatStyle = FlatStyle.Flat, BackColor = main ? Teal : Color.White, ForeColor = main ? Color.White : Ink, Visible = false, Cursor = Cursors.Hand };
        b.FlatAppearance.BorderColor = main ? Teal : Line;
        b.Click += (s, e) => press();
        Controls.Add(b);
        return b;
    }

    public void Say(string what) { text = what; wrong = false; again.Visible = details.Visible = close.Visible = false; if (SystemInformation.UIEffectsEnabled) beat.Start(); Show(); Invalidate(); }

    public void Fail(string what, bool log = false)
    {
        text = what; wrong = true; beat.Stop();
        again.Visible = close.Visible = true; details.Visible = log && File.Exists(Desk.Log);
        Show(); BringToFront(); PerformLayout(); Invalidate(); again.Focus();
    }

    protected override void OnVisibleChanged(EventArgs e) { base.OnVisibleChanged(e); if (!Visible) beat.Stop(); }

    protected override void OnLayout(LayoutEventArgs e)
    {
        base.OnLayout(e);
        if (close == null) return; // still being built
        List<Button> row = new List<Button>(); row.Add(again); if (details.Visible) row.Add(details); row.Add(close);
        int w = U(132), gap = U(10), x = (Width - row.Count * w - (row.Count - 1) * gap) / 2;
        foreach (Button b in row) { b.Font = new Font("Segoe UI Semibold", 10.5f); b.SetBounds(x, Height / 2 + U(118), w, U(42)); x += w + gap; }
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias; g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        int mid = Height / 2, w = U(181), h = w * logo.Height / logo.Width;
        g.DrawImage(logo, new Rectangle((Width - w) / 2, mid + U(1) - h, w, h));
        const TextFormatFlags centre = TextFormatFlags.HorizontalCenter | TextFormatFlags.Top | TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix;
        int wide = Math.Min(Width - U(48), U(620));
        using (Font small = new Font("Segoe UI", 11.5f)) TextRenderer.DrawText(g, text, small, new Rectangle((Width - wide) / 2, mid + U(22), wide, U(90)), wrong ? Ink : Muted, centre);
        if (wrong) return;
        float track = U(160), left = (Width - track) / 2f, y = mid + U(64), part = track * .35f;
        double t = SystemInformation.UIEffectsEnabled ? (Math.Sin(clock.ElapsedMilliseconds / 520.0) + 1) / 2 : .5;
        using (Pen back = Round(Line)) g.DrawLine(back, left, y, left + track, y);
        using (Pen on = Round(Teal)) g.DrawLine(on, left + (float)t * (track - part), y, left + (float)t * (track - part) + part, y);
    }

    Pen Round(Color c) { return new Pen(c, U(4)) { StartCap = LineCap.Round, EndCap = LineCap.Round }; }
}

static class Native
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern uint RegisterWindowMessage(string name);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr to, uint what, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr to, int what, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int process);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] public static extern int SetCurrentProcessExplicitAppUserModelID(string id);
    [DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);
    [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll")] public static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr security, string name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int kind, ref Limits limits, int size);

    [StructLayout(LayoutKind.Sequential)]
    struct Limits
    {
        public long ProcessTime, JobTime; public uint Flags; public UIntPtr MinimumSet, MaximumSet; public uint Processes; public UIntPtr Affinity; public uint Priority, Scheduling;
        public ulong Read, Write, Other, ReadBytes, WriteBytes, OtherBytes; public UIntPtr ProcessMemory, JobMemory, PeakProcess, PeakJob;
    }

    /// <summary>A group of programs that Windows ends as soon as this handle closes.</summary>
    public static IntPtr EndTogether()
    {
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        Limits l = new Limits { Flags = 0x2000 };
        SetInformationJobObject(job, 9, ref l, Marshal.SizeOf(typeof(Limits)));
        return job;
    }
}
