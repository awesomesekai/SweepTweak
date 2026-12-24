using System.Security.Principal;
using System.Windows.Forms;

namespace SweepTweak.Desktop;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();

        using var mutex = new Mutex(true, @"Local\SweepTweak.Desktop", out var createdNew);
        if (!createdNew)
        {
            MessageBox.Show("SweepTweak уже запущен.", "SweepTweak", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }

        using var identity = WindowsIdentity.GetCurrent();
        var principal = new WindowsPrincipal(identity);
        if (!principal.IsInRole(WindowsBuiltInRole.Administrator))
        {
            MessageBox.Show(
                "SweepTweak должен быть запущен от имени администратора.",
                "SweepTweak",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            return;
        }

        var app = new System.Windows.Application();
        app.Run(new MainForm());
    }
}
