using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class ForecastLab : Form
{
    private const string Origin = "https://forecastlab.local/";
    private readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill, AllowExternalDrop = false };

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new ForecastLab());
    }

    private ForecastLab()
    {
        Text = "ForecastLab · 个人预测实验室";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(640, 540);
        Size area = Screen.PrimaryScreen.WorkingArea.Size;
        ClientSize = new Size(Math.Min(1420, area.Width - 85), Math.Min(930, area.Height - 100));
        Controls.Add(view);
        Shown += OpenApp;
    }

    private async void OpenApp(object sender, EventArgs args)
    {
        try
        {
            string site = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "www");
            if (!File.Exists(Path.Combine(site, "index.html")))
                throw new FileNotFoundException("请解压完整的 ForecastLab 文件夹，并将程序与 www 文件夹放在一起。");
            string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "ForecastLab", "WebView2");
            var env = await CoreWebView2Environment.CreateAsync(null, profile);
            await view.EnsureCoreWebView2Async(env);
            var core = view.CoreWebView2;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.SetVirtualHostNameToFolderMapping("forecastlab.local", site, CoreWebView2HostResourceAccessKind.DenyCors);
            core.NavigationStarting += (_, e) => {
                if (!e.Uri.StartsWith(Origin, StringComparison.Ordinal)) e.Cancel = true;
            };
            core.NewWindowRequested += (_, e) => {
                e.Handled = true;
                Uri url;
                if (e.IsUserInitiated && Uri.TryCreate(e.Uri, UriKind.Absolute, out url)
                    && (url.Scheme == Uri.UriSchemeHttps || url.Scheme == Uri.UriSchemeHttp))
                {
                    Process.Start(new ProcessStartInfo(url.AbsoluteUri) { UseShellExecute = true });
                }
            };
            core.DownloadStarting += async (_, e) => {
                // Exit the WebView2 callback before opening modal UI.
                using (e.GetDeferral())
                {
                    await Task.Yield();
                    using (var dialog = new SaveFileDialog {
                        FileName = Path.GetFileName(e.ResultFilePath),
                        Title = "保存 ForecastLab 备份",
                        OverwritePrompt = true
                    })
                    {
                        if (dialog.ShowDialog(this) == DialogResult.OK) e.ResultFilePath = dialog.FileName;
                        else e.Cancel = true;
                    }
                }
            };
            core.Navigate(Origin + "index.html");
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, "无法启动。请检查 Microsoft Edge WebView2 运行时和应用文件。\n" + ex.Message,
                "ForecastLab", MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }
}
