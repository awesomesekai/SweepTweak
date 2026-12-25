# SweepTweak Desktop

Основное приложение SweepTweak: оболочка **WinForms + WebView2**, которая запускает встроенный PowerShell-движок и показывает интерфейс в отдельном окне.

## Запуск в разработке

```powershell
dotnet publish .\desktop\SweepTweak.Desktop\SweepTweak.Desktop.csproj -c Release -r win-x64 --self-contained false -o .\desktop\publish
.\desktop\SweepTweak-Desktop.bat
```

Или запускайте `desktop\publish\SweepTweak.Desktop.exe` напрямую. Windows запросит права администратора — это требование манифеста.

## Что делает оболочка

- Запускает `runtime\web\server.ps1 -DataDir <каталог данных>`.
- Ждёт появления `runtime.json` и открывает полученный URL в WebView2.
- При закрытии окна останавливает сервер через `/api/quit` и проверяет завершение процесса.
- Скрывает элементы «Остановить сервер» внутри браузерного интерфейса — в desktop-режиме окно закрывается крестиком.
- Внешние ссылки открывает в браузере по умолчанию.
- Не показывает окно во время запуска: движок и WebView2 стартуют скрыто, затем окно показывается в финальном размере, а штатный boot splash держится минимум 7 секунд.
- Не позволяет запустить второй экземпляр.
- Требует права администратора через манифест `requireAdministrator`.

## Данные

Профиль по умолчанию: `%LOCALAPPDATA%\SweepTweak`.

Если запись туда недоступна, приложение автоматически создаёт портативный каталог `data\` рядом с exe и при первом запуске копирует в него существующий профиль.

Для локального теста каталог можно переопределить:

- файлом `desktop\publish\data-dir.txt` с путём к каталогу (относительный путь считается от папки exe);
- переменной окружения `SWEEPTWEAK_DATA_DIR`.

`data-dir.txt` в релиз не входит. Его можно создать вручную для тестового профиля.

## Состав

- `SweepTweak.Desktop/` — исходники C#-оболочки.
- `publish/` — локальная dev-сборка с `runtime\web`, `runtime\engine` и `runtime\CHANGELOG.md`.
- `SweepTweak.Desktop/Update-Desktop.ps1` — helper, который применяет скачанное обновление после закрытия приложения и перезапускает новую версию.

## Требования

- Windows 10/11 x64.
- Microsoft Edge WebView2 Runtime — обычно уже установлен в Windows 10/11.
- .NET 8 Desktop Runtime для текущей framework-dependent сборки.

## Ограничения

- Установщик `SweepTweak-v1.5.0-Setup.exe` есть (исходник — `tools\installer\SweepTweak.iss`), но подпись — самоподписанный dev-сертификат: Windows покажет предупреждение о неизвестном издателе. Portable-папка/ZIP также доступны.
- Бэкенд остаётся на PowerShell и поставляется как sidecar.
- Автообновление применяется при следующем закрытии приложения: заменяет exe, C#-оболочку, `runtime\web` и `runtime\engine`, затем перезапускает приложение.
