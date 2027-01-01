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
            try
            {
                for (var attempt = 0; attempt < 30; attempt++)
                {
                    try
                    {
                        using var activation = EventWaitHandle.OpenExisting(@"Local\SweepTweak.Desktop.Activate");
                        activation.Set();
                        break;
                    }
                    catch (WaitHandleCannotBeOpenedException)
                    {
                        System.Threading.Thread.Sleep(50);
                    }
                }
            }
            catch { }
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
