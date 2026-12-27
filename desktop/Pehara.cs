// Pehara as a program: one window without a browser around it, full screen from the start.
// It shows the same control room as http://127.0.0.1:3215/admin and starts the desk when it is not running yet. Once Pehara runs on a
// server (data/deployment.json), it shows that one, and the desk on this computer only listens for Bluetooth.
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
    public static int Look = 60;
    public static bool Windowed;
    public static readonly string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Pehara");
    /// <summary>A program on another port keeps its own files.</summary>
    public static string Own { get { return Port == 3215 ? "" : "-" + Port; } }
    public static uint Wake;

    // Pehara.exe [--folder <project>] [--port 3215] [--look <seconds between looks for a new version>] [--window] [--flags "<switches for the web engine>"]
    [STAThread]
    static void Main(string[] args)
    {
        for (int i = 0; i < args.Length; i++)
        {
            string next = i + 1 < args.Length ? args[i + 1] : "";
            if (args[i] == "--window") Windowed = true;
            else if (args[i] == "--folder") { Folder = next; i++; }
            else if (args[i] == "--port") { int.TryParse(next, out Port); i++; }
            else if (args[i] == "--look") { int.TryParse(next, out Look); Look = Math.Max(Look, 5); i++; }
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
    public static readonly string Log = Path.Combine(Program.Home, "desk" + Program.Own + ".log");
    public static string Address { get { return "http://127.0.0.1:" + Program.Port; } }
    /// <summary>
    /// The server that everybody shares, from data/deployment.json, or null while the desk runs only here. The desk on this computer then
    /// listens for Bluetooth, and the window shows the server. PEHARA_LINES=here in .env brings everything back to this computer.
    /// </summary>
    public static string Server
    {
        get
        {
            try
            {
                if (Program.Port != 3215) return null; // a trial desk shows itself
                string env = Path.Combine(Program.Folder, ".env");
                if (File.Exists(env)) foreach (string line in File.ReadAllLines(env)) { string said = line.Replace(" ", "").Replace("\"", "").Replace("'", "").ToLowerInvariant(); if (said == "pehara_lines=here" || said == "pehara_lines=off") return null; }
                string text = File.ReadAllText(Path.Combine(Program.Folder, "data", "deployment.json")); int at = text.IndexOf("https://");
                Uri u; string origin = at < 0 ? "" : text.Substring(at, Math.Max(0, text.IndexOf('"', at) - at));
                return text.Contains("\"origin\"") && Uri.TryCreate(origin, UriKind.Absolute, out u) && u.GetLeftPart(UriPartial.Authority) == origin ? origin : null;
            }
            catch (Exception) { return null; }
        }
    }
    public static string Page { get { return (Server ?? Address) + "/admin"; } }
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

    public static string Node()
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

    /// <summary>The program that holds the port, whoever started it, or null.</summary>
    public static Process Holder()
    {
        int size = 0;
        Native.GetExtendedTcpTable(IntPtr.Zero, ref size, false, 2, 3, 0);
        IntPtr table = Marshal.AllocHGlobal(size += 4096);
        try
        {
            if (Native.GetExtendedTcpTable(table, ref size, false, 2, 3, 0) != 0) return null;
            for (int i = 0, n = Marshal.ReadInt32(table); i < n; i++)
            {
                int row = 4 + i * 24, port = Marshal.ReadByte(table, row + 8) << 8 | Marshal.ReadByte(table, row + 9);
                if (port == Program.Port) return Process.GetProcessById(Marshal.ReadInt32(table, row + 20));
            }
        }
        catch (ArgumentException) { } // it ended this moment
        finally { Marshal.FreeHGlobal(table); }
        return null;
    }

    /// <summary>Ends the desk that runs now, also one that was started elsewhere, with its public link and Bluetooth listener.</summary>
    public bool End()
    {
        if (Ours) { Stop(); return true; }
        Process p = Holder();
        if (p == null) return true;
        if (p.ProcessName != "node") return false;
        Tool.Run("taskkill", "/T /F /PID " + p.Id, 8000);
        for (int i = 0; i < 40 && Holder() != null; i++) Thread.Sleep(100);
        return Holder() == null;
    }

    /// <summary>The error that the desk wrote before it gave up, or its last line.</summary>
    public static string LastWords()
    {
        try
        {
            using (StreamReader r = new StreamReader(new FileStream(Log, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)))
            {
                string last = "", error = "", line;
                while ((line = r.ReadLine()) != null)
                {
                    if (line.Trim() != "" && !line.StartsWith("Node.js v")) last = line.Trim();
                    if (line.Contains("Error") && !line.StartsWith(" ")) error = line.Trim();
                }
                if (error != "") last = error;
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

static class Tool
{
    /// <summary>Runs git and hands on every line about its progress. True when it worked.</summary>
    public static bool Follow(string args, int ms, Action<string> line)
    {
        ProcessStartInfo how = new ProcessStartInfo("git", args) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true, StandardErrorEncoding = Encoding.UTF8 };
        if (Directory.Exists(Program.Folder ?? "")) how.WorkingDirectory = Program.Folder;
        how.EnvironmentVariables["GIT_TERMINAL_PROMPT"] = "0"; how.EnvironmentVariables["GCM_INTERACTIVE"] = "never"; how.EnvironmentVariables["GIT_OPTIONAL_LOCKS"] = "0"; how.EnvironmentVariables["GIT_PROGRESS_DELAY"] = "0";
        try
        {
            using (Process p = Process.Start(how))
            {
                p.OutputDataReceived += (s, e) => { };
                p.BeginOutputReadLine();
                Task reading = Task.Run(() =>
                {
                    // git writes over the same line, so a line ends with either sign
                    StringBuilder now = new StringBuilder(); int c;
                    while ((c = p.StandardError.Read()) >= 0) { if (c == '\r' || c == '\n') { if (now.Length > 0 && line != null) line(now.ToString()); now.Clear(); } else now.Append((char)c); }
                });
                if (!p.WaitForExit(ms)) { try { p.Kill(); } catch (InvalidOperationException) { } return false; }
                reading.Wait(2000);
                return p.ExitCode == 0;
            }
        }
        catch (System.ComponentModel.Win32Exception) { return false; } // not installed
    }

    /// <summary>Runs a program without a window. Returns what it wrote, or null when it failed or took too long.</summary>
    public static string Run(string file, string args, int ms)
    {
        ProcessStartInfo how = new ProcessStartInfo(file, args) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8 };
        if (Directory.Exists(Program.Folder ?? "")) how.WorkingDirectory = Program.Folder;
        // git must never ask for a password in a window behind the full screen.
        how.EnvironmentVariables["GIT_TERMINAL_PROMPT"] = "0"; how.EnvironmentVariables["GCM_INTERACTIVE"] = "never"; how.EnvironmentVariables["GIT_OPTIONAL_LOCKS"] = "0";
        try
        {
            using (Process p = Process.Start(how))
            {
                Task<string> text = p.StandardOutput.ReadToEndAsync(), wrong = p.StandardError.ReadToEndAsync();
                if (!p.WaitForExit(ms)) { try { p.Kill(); } catch (InvalidOperationException) { } return null; }
                if (!Task.WaitAll(new Task[] { text, wrong }, 2000)) return null;
                return p.ExitCode == 0 ? text.Result.Trim() : null;
            }
        }
        catch (System.ComponentModel.Win32Exception) { return null; } // not installed
    }
}

/// <summary>
/// Finds newer versions of the project folder with git: on the branch that the folder follows on GitHub, or already in the
/// folder because a teammate merged them there. It only looks. Pull is the one step that changes files.
/// </summary>
sealed class Updates
{
    public enum Kind { None, Page, Desk }
    /// <summary>The commits that the page on the screen and a desk started by this program come from.</summary>
    public string Page, Desk;
    public string Target { get; private set; }

    static string Git(string args, int ms = 8000) { return Tool.Run("git", args, ms); }
    public static string Here() { return Git("rev-parse HEAD"); }

    static readonly System.Text.RegularExpressions.Regex step = new System.Text.RegularExpressions.Regex(@"^(?<what>[A-Za-z ]+):\s+(?<n>\d+)% \(\d+/\d+\)(, (?<size>[\d.]+ [KMG]?i?B|\d+ bytes)( \| (?<speed>[\d.]+ [KMG]?i?B/s))?)?");
    /// <summary>Reads one line of git: how far it is, from 0 to 1, and how much has come.</summary>
    static bool Read(string line, out string what, out double part, out string size)
    {
        System.Text.RegularExpressions.Match m = step.Match(line);
        what = m.Groups["what"].Value; part = 0; size = "";
        if (!m.Success) return false;
        part = int.Parse(m.Groups["n"].Value) / 100.0;
        size = m.Groups["size"].Value.Replace("i", "") + (m.Groups["speed"].Success ? ", " + m.Groups["speed"].Value.Replace("i", "") : "");
        return true;
    }

    /// <summary>Asks GitHub whether the branch moved, and fetches it only then. `far` hears how much has arrived.</summary>
    public static void Ask(int ms, Action<double, string> far = null)
    {
        string branch = Git("symbolic-ref --short HEAD"), remote, name;
        if (string.IsNullOrEmpty(branch) || string.IsNullOrEmpty(remote = Git("config branch." + branch + ".remote")) || string.IsNullOrEmpty(name = Git("config branch." + branch + ".merge"))) return;
        string line = Git("ls-remote " + remote + " " + name, ms);
        if (string.IsNullOrEmpty(line) || line.Split('\t')[0] == Git("rev-parse @{u}")) return;
        string got = "";
        if (far != null) far(0, "");
        Tool.Follow("fetch --progress " + remote, 60000, (l) =>
        {
            string what, size; double part;
            if (far == null || !Read(l, out what, out part, out size)) return;
            if (what == "Receiving objects") { if (size != "") got = size; far(part * .92, got); }
            else if (what == "Resolving deltas") far(.92 + part * .08, got);
        });
    }

    public static string Branch() { return Git("symbolic-ref --short HEAD") ?? ""; }

    static string[] Between(string from, string to)
    {
        if (from == null || to == null || from == to) return new string[0];
        return (Git("diff --name-only --no-renames " + from + " " + to) ?? "").Split(new[] { '\n' }, StringSplitOptions.RemoveEmptyEntries);
    }

    /// <summary>Files that a running desk has in its memory. All others are read again when a page opens.</summary>
    static bool Kept(string path)
    {
        if (path.StartsWith("public/")) return path.EndsWith(".json") || path == "public/index.html" || path == "public/resident.html" || path == "public/practice-report.html";
        foreach (string other in new[] { "docs/", "tests/", "integration/", "android/", "desktop/", "scripts/", "." }) if (path.StartsWith(other)) return false;
        return !path.EndsWith(".md") && !path.EndsWith(".pdf");
    }

    /// <summary>What the running desk comes from: noted, or what the folder held when that program started.</summary>
    public string Running(bool ours)
    {
        if (ours && Desk != null) return Desk;
        Process p = global::Desk.Holder();
        if (p == null) return null;
        try { return Git("rev-parse \"HEAD@{" + p.StartTime.ToString("yyyy-MM-dd HH:mm:ss zzz", System.Globalization.CultureInfo.InvariantCulture) + "}\""); }
        catch (Exception e) { if (e is System.ComponentModel.Win32Exception || e is InvalidOperationException) return null; throw; }
    }

    /// <summary>The newest commit that this folder can move to without losing anything.</summary>
    static string Newest()
    {
        string there = Git("rev-parse @{u}");
        return !string.IsNullOrEmpty(there) && Git("merge-base --is-ancestor HEAD @{u}") != null ? there : Here();
    }

    public Kind Look(bool ours)
    {
        Target = Newest();
        if (Target == null) return Kind.None; // no git, or no repository
        if (Array.Exists(Between(Running(ours), Target), Kept)) return Kind.Desk;
        return Array.Exists(Between(Page, Target), (p) => p.StartsWith("public/")) ? Kind.Page : Kind.None;
    }

    /// <summary>The files that the next version changes, for the list on the screen.</summary>
    public static string[] Files() { return Between(Here(), Newest()); }

    /// <summary>Takes the newest version into the folder. Returns what is wrong, or null. `now` hears what is being done.</summary>
    public string Pull(Action<string, double> now = null)
    {
        string before = Here(), newest = Newest();
        if (before == null || newest == before) return null;
        if (!Tool.Follow("merge --ff-only --progress " + newest, 60000, (l) => { string what, size; double part; if (now != null && Read(l, out what, out part, out size) && what == "Updating files") now("files", part); })) return "Somebody is changing the same files in the project folder.";
        bool more = Array.Exists(Between(before, newest), (p) => p == "package-lock.json");
        if (now != null) now(more ? "install" : "files", more ? 0 : 1);
        if (more && Tool.Run("cmd.exe", "/d /c npm install --no-audit --no-fund", 180000) == null) return "A new part of the project could not be installed. It needs internet.";
        return null;
    }

    /// <summary>Back to an earlier version. Unsaved work of others in the folder stays, or git refuses.</summary>
    public static bool Back(string to) { return Git("reset --keep " + to, 30000) != null; }

    /// <summary>Builds this program again when its own files changed. The new one runs from the next start on.</summary>
    public static void Renew()
    {
        string note = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "built.txt"), built = File.Exists(note) ? File.ReadAllText(note).Trim() : "";
        // Only forward: a folder that is behind, or another line of work, must not bring an old program back.
        if (built == "" || Git("merge-base --is-ancestor " + built + " HEAD") == null || !Array.Exists(Between(built, "HEAD"), (p) => p.StartsWith("desktop/"))) return;
        string node = global::Desk.Node();
        if (node != null) Tool.Run(node, "desktop/install.mjs --no-icon --folder \"" + Program.Folder + "\"", 90000);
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
        if (!Uri.TryCreate(url, UriKind.Absolute, out u)) return false;
        string server = Desk.Server;
        return u.Scheme == "http" && u.IsLoopback && u.Port == Program.Port || server != null && u.GetLeftPart(UriPartial.Authority) == server;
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
        core.Profile.PreferredColorScheme = CoreWebView2PreferredColorScheme.Light; // or a dark Windows shows black before the first picture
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
    readonly System.Windows.Forms.Timer news = new System.Windows.Forms.Timer { Interval = Program.Look * 1000 };
    readonly Updates updates = new Updates();
    string later, before; // the version put off for later, and the one from before the last update
    Updates.Kind waiting;
    bool full, opened, busy, lost, leaving, greeted, asking;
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
        cover.Back += async () => { string to = before; before = null; later = updates.Target; if (!await Task.Run(() => Updates.Back(to))) cover.Fail("Going back did not work, because somebody is changing the project folder."); else await Open(false); };
        Controls.Add(cover);
        if (!Program.Windowed) Full(true);
        KeyDown += Keys_;
        watch.Tick += async (s, e) => { Fit(); await Watch(); };
        news.Tick += async (s, e) => await News();
        // The screen of a control room stays on.
        Native.SetThreadExecutionState(0x80000003);
    }

    // Without a frame Windows would not minimise it from the taskbar.
    protected override CreateParams CreateParams { get { CreateParams p = base.CreateParams; p.Style |= 0x20000 | 0x80000; return p; } }

    protected override async void OnShown(EventArgs e) { base.OnShown(e); Activate(); watch.Start(); news.Start(); await Open(); await News(); await Task.Run(() => Updates.Renew()); }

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

    /// <summary>One step of the update for the page: what is done, how far it is from 0 to 1, and a few words. May come from any thread.</summary>
    void Step(string at, double part = 0, string words = "", string[] files = null)
    {
        StringBuilder t = new StringBuilder("update:{\"at\":\"" + at + "\",\"part\":" + part.ToString("0.###", System.Globalization.CultureInfo.InvariantCulture) + ",\"words\":\"" + Plain(words) + "\"");
        if (files != null) { t.Append(",\"files\":["); for (int i = 0; i < files.Length && i < 600; i++) t.Append(i > 0 ? "," : "").Append('"').Append(Plain(files[i])).Append('"'); t.Append(']'); }
        string all = t.Append('}').ToString();
        Action send = () => { if (raising && at != "coming" && at != "news") { told.Add(all); if (hears) first.CoreWebView2.PostWebMessageAsString(all); } else Tell(all); };
        if (InvokeRequired) { try { BeginInvoke(send); } catch (InvalidOperationException) { } } else send();
    }
    static string Plain(string s) { StringBuilder b = new StringBuilder(); foreach (char c in s) if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c >= ' ') b.Append(c); return b.ToString(); }
    TaskCompletionSource<bool> seen; // the page has shown the last step

    // ---------- The start screen ----------
    // It never holds anything up. The desk starts at once, and the flag joins in as soon as Windows can show it. When it
    // cannot, the plain cover says the same in words.
    WebView2 first; // the flag and the bar in front of the control room, until that is ready
    bool raising, hears; // the start screen is wanted, and it listens
    readonly List<string> told = new List<string>(); // the steps so far, for a start screen that comes a little later
    string last = "";

    /// <summary>Raises the flag. The page comes from the project folder, because no desk answers yet.</summary>
    async Task Raise()
    {
        Lower();
        string pages = Program.Folder == null ? "" : Path.Combine(Program.Folder, "public");
        if (!File.Exists(Path.Combine(pages, "pehara", "start.html"))) return;
        WebView2 w = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Cover.Ground };
        first = w; raising = true; hears = false; told.Clear();
        try
        {
            Controls.Add(w); Controls.SetChildIndex(w, 1); // behind the cover, before the control room
            await w.EnsureCoreWebView2Async(Engine);
            if (first != w) return;
            CoreWebView2 core = w.CoreWebView2;
            core.Settings.IsStatusBarEnabled = false; core.Settings.AreDefaultContextMenusEnabled = false;
            core.SetVirtualHostNameToFolderMapping("pehara.example", pages, CoreWebView2HostResourceAccessKind.Allow);
            await core.AddScriptToExecuteOnDocumentCreatedAsync(Bar());
            if (first != w) return;
            core.WebMessageReceived += (s, e) =>
            {
                if (first != w) return;
                string what = e.TryGetWebMessageAsString();
                if (what == "drawn") { if (!cover.Failed) cover.Hide(); }
                else if (what == "ready") { hears = true; foreach (string one in told) core.PostWebMessageAsString(one); }
                else if (what == "seen") Lower();
            };
            core.ProcessFailed += (s, e) => { if (first == w) BeginInvoke(new Action(Lower)); };
            w.KeyDown += Keys_;
            core.Navigate("https://pehara.example/pehara/start.html");
        }
        catch (Exception) { if (first == w) { Lower(); if (busy && !opened && !cover.Failed) cover.Say(last); } } // the start goes on without it
    }

    /// <summary>Takes the start screen away, and the control room goes on with its last wave.</summary>
    void Lower()
    {
        raising = hears = false;
        if (first == null) return;
        WebView2 w = first; first = null;
        Tell("go");
        Controls.Remove(w);
        try { w.Dispose(); } catch (Exception) { } // its browser may be gone already
        if (Web != null) Web.Focus();
    }

    /// <summary>What is being done now: on the start screen, on the page during an update, or on the plain cover.</summary>
    void Now(string text, string at, string words = "") { last = text; if (raising || seen != null) Step(at, 0, words); else cover.Say(text); }

    static string Bar() { return new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("bar.js"), Encoding.UTF8).ReadToEnd(); }


    // ---------- Start ----------
    async Task Open(bool fresh = true)
    {
        while (busy) await Task.Delay(50);
        busy = true;
        try
        {
            if (!opened) cover.Say("");
            if (Engine == null)
            {
                CoreWebView2EnvironmentOptions how = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required " + Program.Flags);
                try { Engine = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Home, "web" + Program.Own), how); }
                catch (WebView2RuntimeNotFoundException) { cover.Fail("A part of Windows is missing.\nInstall \"Microsoft Edge WebView2 Runtime\" from microsoft.com, then try again."); return; }
            }
            if (!opened) { Task flag = Raise(); }
            bool? there = await Desk.Answers();
            if (fresh && there != false)
            {
                // Opening Pehara takes the newest version, unless a desk is at work that would have to restart for it.
                Now("Getting the newest version", "look", "github.com, branch " + await Task.Run(() => Updates.Branch()));
                bool shows = raising;
                await Task.WhenAny(Task.Run(() =>
                {
                    bool came = false;
                    Updates.Ask(5000, (part, words) => { came = true; if (shows) Step("download", part, words); else if (!opened) cover.Far(part, words); });
                    if (came && shows) Step("download", 1);
                    if (there != null && updates.Look(desk.Ours) == Updates.Kind.Desk) return;
                    string old = Updates.Here(); string[] files = Updates.Files();
                    if (shows && files.Length > 0) Step("files", 0, "", files);
                    if (updates.Pull((at, part) => { if (shows && files.Length > 0) Step(at, part); }) == null && old != Updates.Here()) before = old;
                }), Task.Delay(there == null ? 45000 : 6000));
                there = await Desk.Answers();
            }
            if (there == false) { cover.Fail("Another program uses the place of the desk (port " + Program.Port + ").\nClose it, then try again."); return; }
            if (there == null)
            {
                updates.Desk = await Task.Run(() => Updates.Here());
                string wrong = desk.Start();
                if (wrong != null) { cover.Fail(wrong); return; }
                Now("Starting the desk", "desk", "node src/pehara.ts, port " + Program.Port);
                for (int i = 0; there != true; i++)
                {
                    await Task.Delay(300);
                    if (!desk.Ours) { await Task.Delay(300); cover.Fail("The desk stopped while starting.\n" + Desk.LastWords(), true, before != null); return; }
                    if (i > 150) { cover.Fail("The desk does not answer.", true, before != null); return; }
                    there = await Desk.Answers();
                }
            }
            if (leaving) return;
            if (Web == null)
            {
                await Attach();
                CoreWebView2 core = Web.CoreWebView2;
                Web.KeyDown += Keys_;
                await core.AddScriptToExecuteOnDocumentCreatedAsync(Bar());
                core.WebMessageReceived += (s, e) => { if (Own(e.Source)) Do(e.TryGetWebMessageAsString()); };
                core.NavigationCompleted += (s, e) => { if (e.IsSuccess && core.Source.Contains("/officer")) Lower(); if (e.IsSuccess && first == null) { cover.Hide(); Web.Focus(); } else if (!e.IsSuccess) Lower(); };
                core.ProcessFailed += Broken;
            }
            updates.Page = await Task.Run(() => Updates.Here());
            if (seen != null) { Step("open", 1); await Task.WhenAny(seen.Task, Task.Delay(5000)); seen = null; }
            if (opened) await Fresh();
            else
            {
                if (raising) Step("page", 0, Desk.Page.Replace("https://", "").Replace("http://", ""));
                Web.CoreWebView2.Navigate(Desk.Page + (raising ? "#standing" : ""));
                Impatient(first, 30000);
            }
            opened = true; lost = false; failed = 0; waiting = Updates.Kind.None;
        }
        catch (Exception e) { cover.Fail("Pehara could not open.\n" + e.Message, true); }
        finally { busy = false; }
    }

    /// <summary>A page that never gets ready must not hide behind the start screen for ever.</summary>
    async void Impatient(WebView2 shown, int ms) { await Task.Delay(ms); if (shown != null && first == shown) Lower(); }

    /// <summary>Loads the same page again, with nothing from the memory of the browser.</summary>
    Task Fresh() { return Web.CoreWebView2.CallDevToolsProtocolMethodAsync("Page.reload", "{\"ignoreCache\":true}"); }

    // ---------- New versions ----------
    /// <summary>Looks once a minute. It never changes anything while somebody works, it only shows the button.</summary>
    async Task News()
    {
        if (!opened || busy || leaving || asking) return;
        asking = true;
        try
        {
            Updates.Kind k = await Task.Run(() => { Updates.Ask(15000, (part, words) => Step("coming", part, words)); return updates.Look(desk.Ours); });
            if (busy || updates.Target == later) return;
            waiting = k;
            Offer();
        }
        finally { asking = false; }
    }

    void Offer() { if (waiting != Updates.Kind.None) Step("news", 0, "", Updates.Files()); Tell(waiting == Updates.Kind.None ? "current" : waiting == Updates.Kind.Desk ? "new-desk" : "new-page"); }

    async Task TakeUpdate()
    {
        while (busy) await Task.Delay(50); // the look at the desk, which must not swallow this click
        busy = true;
        string wrong = null;
        try
        {
            Lower(); // the page itself shows the update
            seen = new TaskCompletionSource<bool>();
            string old = null;
            wrong = await Task.Run(() =>
            {
                old = updates.Running(desk.Ours) ?? Updates.Here();
                Step("look", 0, "github.com, branch " + Updates.Branch());
                Updates.Ask(15000, (part, words) => Step("download", part, words)); // something newer may have come since
                Step("download", 1);
                Step("files", 0, "", Updates.Files());
                string no = updates.Pull((at, part) => Step(at, part));
                if (no != null) return no;
                if (old == Updates.Here()) old = null;
                if (updates.Look(desk.Ours) != Updates.Kind.Desk) return null;
                Step("desk");
                return desk.End() ? null : "The running desk could not be stopped.";
            });
            if (wrong == null && old != null) before = old;
        }
        finally { busy = false; }
        if (wrong != null) { seen = null; cover.Hide(); Step("stopped", 0, wrong); return; }
        await Open(false);
        await Task.Run(() => Updates.Renew());
    }

    void Do(string what)
    {
        if (what == "standing") { if (raising) { Step("open", 1); Impatient(first, 6000); } else Tell("go"); }
        else if (what.StartsWith("loading:")) { if (raising) Step("page", 0, what.Substring(8)); }
        else if (what == "drawn") { if (first == null && (!busy || opened)) cover.Hide(); } // the page raises the flag now, nothing may cover it
        else if (what == "close") Close();
        else if (what == "min") WindowState = FormWindowState.Minimized;
        else if (what == "full") Full(!full);
        else if (what == "other") OtherScreen();
        else if (what == "update") { Task go = TakeUpdate(); }
        else if (what == "seen") { if (seen != null) seen.TrySetResult(true); }
        else if (what == "later") { later = updates.Target; waiting = Updates.Kind.None; }
        else if (what == "start") { if (lost && !desk.Ours) { updates.Desk = Updates.Here(); string wrong = desk.Start(); if (wrong != null) MessageBox.Show(this, wrong, "Pehara"); } }
        else if (what == "ready") { Tell(full ? "full" : "window"); Tell(Screen.AllScreens.Length > 1 ? "screens" : "screen"); if (lost) Tell("lost"); Offer(); if (!greeted && full) Tell("hello"); greeted = true; }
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
                if (lost) { lost = false; Tell("back"); updates.Page = await Task.Run(() => Updates.Here()); await Fresh(); } // the sign-in of the old desk is gone
                return;
            }
            failed++;
            bool gone = desk.Began && !desk.Ours;
            if ((failed >= 2 || gone) && !lost) { lost = true; Tell("lost"); }
            if (gone) { updates.Desk = await Task.Run(() => Updates.Here()); desk.Start(); }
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
        leaving = true; watch.Stop(); news.Stop(); Hide(); desk.Stop();
    }
}

/// <summary>What is seen until the first page is there, and when something is wrong.</summary>
sealed class Cover : Control
{
    // The background of the page's own opening (#loader in home.css). The logo is left to that opening and shown here only with a problem.
    static readonly Color Top = ColorTranslator.FromHtml("#f3faf8"), Bottom = ColorTranslator.FromHtml("#dcebe9");
    public static readonly Color Ground = Top;
    static readonly Color Ink = ColorTranslator.FromHtml("#102c44"), Muted = ColorTranslator.FromHtml("#45616b"), Line = ColorTranslator.FromHtml("#c9dedb"), Teal = ColorTranslator.FromHtml("#00776f");
    readonly Image logo = Image.FromStream(Assembly.GetExecutingAssembly().GetManifestResourceStream("pehara.png"));
    readonly System.Windows.Forms.Timer beat = new System.Windows.Forms.Timer { Interval = 16 };
    readonly Stopwatch clock = Stopwatch.StartNew();
    readonly Button again, back, details, close;
    string text = "", more = "";
    double far = -1, shown; // how much has arrived, below 0 when nobody can say
    bool wrong;
    public event Action Again, Back;
    public bool Failed { get { return Visible && wrong; } }

    public Cover()
    {
        DoubleBuffered = true; ResizeRedraw = true; BackColor = Ground;
        again = Key("Try again", true, () => { if (Again != null) Again(); });
        back = Key("Version before", false, () => { if (Back != null) Back(); });
        details = Key("Show details", false, () => { try { Process.Start("notepad.exe", "\"" + Desk.Log + "\""); } catch (System.ComponentModel.Win32Exception) { } });
        close = Key("Close", false, () => FindForm().Close());
        beat.Tick += (s, e) => { shown += (Math.Max(far, 0) - shown) * .12; Invalidate(new Rectangle(0, Height / 2 + U(text == "" ? 16 : 54), Width, U(94))); };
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

    /// <summary>How much of the new version has arrived. May come from any thread.</summary>
    public void Far(double part, string words) { try { BeginInvoke(new Action(() => { if (wrong) return; if (far < 0) { shown = 0; text = "Downloading the newest version"; Invalidate(); } far = part; more = words; })); } catch (InvalidOperationException) { } }

    public void Say(string what) { text = what; wrong = false; far = -1; more = ""; again.Visible = back.Visible = details.Visible = close.Visible = false; if (what == "") clock.Restart(); if (SystemInformation.UIEffectsEnabled) beat.Start(); Show(); Invalidate(); }

    public void Fail(string what, bool log = false, bool older = false)
    {
        text = what; wrong = true; beat.Stop();
        again.Visible = close.Visible = true; details.Visible = log && File.Exists(Desk.Log); back.Visible = older;
        Show(); BringToFront(); PerformLayout(); Invalidate(); again.Focus();
    }

    protected override void OnVisibleChanged(EventArgs e) { base.OnVisibleChanged(e); if (!Visible) beat.Stop(); }

    protected override void OnLayout(LayoutEventArgs e)
    {
        base.OnLayout(e);
        if (close == null) return; // still being built
        List<Button> row = new List<Button>(); row.Add(again); if (back.Visible) row.Add(back); if (details.Visible) row.Add(details); row.Add(close);
        int w = U(132), gap = U(10), x = (Width - row.Count * w - (row.Count - 1) * gap) / 2;
        foreach (Button b in row) { b.Font = new Font("Segoe UI Semibold", 10.5f); b.SetBounds(x, Height / 2 + U(118), w, U(42)); x += w + gap; }
    }

    protected override void OnPaintBackground(PaintEventArgs e)
    {
        if (Width < 1 || Height < 1) return;
        using (LinearGradientBrush b = new LinearGradientBrush(ClientRectangle, Top, Bottom, LinearGradientMode.Vertical)) e.Graphics.FillRectangle(b, ClientRectangle);
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias; g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        int mid = Height / 2, w = U(181), h = w * logo.Height / logo.Width;
        if (wrong) g.DrawImage(logo, new Rectangle((Width - w) / 2, mid + U(1) - h, w, h));
        // The start screen with the flag follows in a moment. Only a slow computer sees a word before it.
        if (text == "" && clock.ElapsedMilliseconds < 2600) return;
        const TextFormatFlags centre = TextFormatFlags.HorizontalCenter | TextFormatFlags.Top | TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix;
        int wide = Math.Min(Width - U(48), U(620));
        using (Font small = new Font("Segoe UI", 11.5f)) TextRenderer.DrawText(g, text == "" ? "Opening Pehara" : text, small, new Rectangle((Width - wide) / 2, mid + U(22), wide, U(90)), wrong ? Ink : Muted, centre);
        if (wrong || text == "") return;
        if (far >= 0)
        {
            float full = U(340), from = (Width - full) / 2f, at = mid + U(66), done = (float)Math.Max(.02, shown) * full;
            using (Pen under = new Pen(Line, U(10)) { StartCap = LineCap.Round, EndCap = LineCap.Round }) g.DrawLine(under, from, at, from + full, at);
            using (LinearGradientBrush colour = new LinearGradientBrush(new RectangleF(from - U(8), at - U(8), full + U(16), U(16)), ColorTranslator.FromHtml("#12a89c"), ColorTranslator.FromHtml("#075273"), 0f))
            using (Pen over = new Pen(colour, U(10)) { StartCap = LineCap.Round, EndCap = LineCap.Round }) g.DrawLine(over, from, at, from + done, at);
            using (Font small = new Font("Segoe UI", 10.5f)) TextRenderer.DrawText(g, Math.Round(shown * 100) + " %" + (more == "" ? "" : "   " + more), small, new Rectangle((Width - wide) / 2, mid + U(82), wide, U(26)), Muted, centre);
            return;
        }
        float track = U(160), left = (Width - track) / 2f, y = mid + U(64), part = track * .35f;
        double t = SystemInformation.UIEffectsEnabled ? (Math.Sin(clock.ElapsedMilliseconds / 520.0) + 1) / 2 : .5;
        using (Pen back = Round(Line)) g.DrawLine(back, left, y, left + track, y);
        using (Pen on = Round(Teal)) g.DrawLine(on, left + (float)t * (track - part), y, left + (float)t * (track - part) + part, y);
    }

    Pen Round(Color c) { return new Pen(c, U(4)) { StartCap = LineCap.Round, EndCap = LineCap.Round }; }
}

static class Native
{
    [DllImport("iphlpapi.dll")] public static extern uint GetExtendedTcpTable(IntPtr table, ref int size, bool order, int family, int kind, int reserved);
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
