<div align="center">
  <img src="web/favicon.svg" width="112" height="112" alt="SweepTweak">

  <h1>SweepTweak</h1>

  <p><strong>Локальная утилита для безопасной очистки и оптимизации Windows — полноценное окно на WinForms + WebView2.</strong></p>

  <p>
    <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%20%2F%2011-2f7896?style=flat">
    <img alt="PowerShell 5.1+" src="https://img.shields.io/badge/PowerShell-5.1%2B-5c6bc0?style=flat">
    <img alt="Версия 1.3.0" src="https://img.shields.io/badge/version-1.3.0-6d4cff?style=flat">
    <img alt="Интерфейс: WinForms + WebView2" src="https://img.shields.io/badge/interface-WinForms%20%2B%20WebView2-2f7896?style=flat">
    <img alt="Локально" src="https://img.shields.io/badge/dependencies-local-22a06b?style=flat">
  </p>

  <p>
    <a href="https://github.com/awesomesekai/SweepTweak/releases">Скачать последнюю версию</a> ·
    <a href="https://github.com/awesomesekai/SweepTweak/issues">Сообщить о проблеме</a> ·
    <a href="https://github.com/awesomesekai/SweepTweak">Исходники</a>
  </p>

  <img src="docs/screenshots/desktop-1.3.0.png" width="820" alt="SweepTweak Desktop">
  <img src="docs/screenshots/desktop-internet-1.3.0.png" width="820" alt="Интернетометр">
</div>

---

## Установка

1. Скачать `SweepTweak-v1.3.0-Setup.exe` из [Releases](https://github.com/awesomesekai/SweepTweak/releases).
2. Запустить установщик. Он поставит SweepTweak в `Program Files\SweepTweak`, создаст ярлыки на рабочем столе и в «Пуске», а также установит недостающие WebView2 Runtime и .NET 8 Desktop Runtime.
3. Удаление — через «Параметры → Приложения» или ярлык «Удалить SweepTweak» в меню «Пуск». Пользовательские данные в `%LOCALAPPDATA%\SweepTweak` при удалении сохраняются.

Портативный вариант: скачать `SweepTweak-v1.3.0.zip`, распаковать в любую папку и запустить `SweepTweak.Desktop.exe` или `SweepTweak.bat`. В portable-варианте **WebView2 Runtime** и **.NET 8 Desktop Runtime** нужно иметь заранее.

Закрытие окна автоматически останавливает локальный сервер. Кнопки «Остановить сервер» внутри интерфейса для desktop-версии скрыты.

## Что нового в 1.3.0

- Полный редизайн интерфейса в тёмном неоновом стиле: плавающий сайдбар, крупный hero-блок с призрачным вордмарком, HUD-статусы Secure Boot / TPM / VBS и градиентные акценты в фирменных цветах SweepTweak.
- Главный экран получил живые карточки «Этот ПК» с реальными характеристиками железа и «Что будет очищено» с планом по группам.
- Новая вкладка **«Интернетометр»**: ICMP-пинг, джиттер и потери, загрузка и отдача через Cloudflare Speed Test с живыми цифрами на трёх спидометрах прямо во время теста, подробности соединения (провайдер, город, узел, протокол) и сохранение последнего замера.
- Boot-экран — знакомый лаконичный макет 1.2.0 в новой палитре и шрифте.
- Все разделы — очистка, инструменты, оптимизация, удаление программ, отчёты, настройки, журнал и «Об утилите» — переведены на новый визуальный язык; светлая тема стала «ледяной».
- Улучшена адаптивность: на минимальной ширине окна 1024px метрики и CTA перестраиваются без наложений.
- Исправлен расчёт путей в `Update-Desktop.ps1` для коротких 8.3-имён; CI снова зелёный.
- Настройки, история, отчёты и пользовательский профиль `%LOCALAPPDATA%\SweepTweak` полностью сохранены.

## Возможности

- 65 целей очистки: временные файлы, кэши браузеров, приложений, игр, GPU и разработчиков.
- Предварительный подсчёт, тест-режим, подтверждение опасных операций, белый список путей.
- История очисток, HTML/JSON-отчёты, журнал, экспорт CSV размеров.
- Тёмная/светлая тема, стили «Обычный / Матовый», лёгкий режим, RU/EN.
- Удаление установленных программ: список из реестра, выбор галочками и последовательная очередь.
- Оптимизация Windows: 58 обратимых твиков в 8 категориях.
- Интернетометр: ~20-секундный замер с live-обновлением скорости, ICMP-пинг до 1.1.1.1, джиттер, потери, HTTP-задержка по median, многопоточные загрузка (4 потока) и отдача (6 потоков) через Cloudflare Speed Test, геоданные; без сети показывает понятную ошибку.
- У каждого твика маркер «Рекомендовано / Ситуативно / Риск», легенда и объяснение в окне «Подробнее».
- Массовое применение, резервные копии конфигураций твиков и откат применённых изменений.
- Проверка прав администратора при каждом заходе на страницу и в самом приложении.

## Данные

`%LOCALAPPDATA%\SweepTweak`: `settings.json`, `history.json`, `last-scan.json`, `speedtest.json`, `optimization-*.json`, `optimization-snapshots.json`, `reports\`, `logs\`, `backup\`.

При первом запуске данные автоматически переносятся из `%LOCALAPPDATA%\LocalCleaner` (а если его нет — из `%LOCALAPPDATA%\PCCleaner`).

Если Windows не разрешает приложению запись в `%LOCALAPPDATA%\SweepTweak`, оболочка автоматически переходит на портативный профиль `data\` рядом с exe и при первом запуске копирует туда существующие данные.

Для разработки можно переопределить каталог данных файлом `desktop\publish\data-dir.txt` или переменной `SWEEPTWEAK_DATA_DIR`. В обычном релизе этот файл не поставляется.

## Как устроено

- `desktop\SweepTweak.Desktop\` — C#-оболочка WinForms + WebView2. Запускает сервер, управляет его жизненным циклом, требует права администратора.
- `desktop\publish\` — локальная dev-сборка оболочки.
- `web\` — HTML/CSS/JS-интерфейс и локальный HTTP-сервер `server.ps1`.
- `engine\` — ядро очистки, целей и оптимизации на PowerShell.
- `tools\` — сборка релиза и установщика; `docs\` — скриншоты и документация.
- `LICENSE` — лицензия MIT.
- `SweepTweak.bat` — запускает desktop-приложение.

## Обновления

Приложение проверяет GitHub Releases после первой очистки/сканирования. Установка скачивает и проверяет ZIP релиза, распаковывает его в `updates\` и запоминает как ожидающее обновление. При следующем закрытии окна приложение останавливает сервер, запускает `Update-Desktop.ps1`, заменяет файлы приложения (включая exe и C#-оболочку) и снова запускает новую версию.

## Сборка релиза

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\build-release.ps1
```

Скрипт публикует desktop-проект, упаковывает приложение вместе с `runtime\web` и `runtime\engine` в `dist\SweepTweak-v1.3.0.zip`, собирает `dist\SweepTweak-v1.3.0-Setup.exe` через Inno Setup 6 и создаёт `.sha256` для обоих файлов. Версия задаётся в `engine\Engine.ps1` и должна совпадать с `<Version>` в desktop-проекте и тегом Release. Для сборки установщика нужен Inno Setup 6; bootstrap-файлы WebView2 и .NET 8 при отсутствии скачиваются автоматически.

Сборка подписывает exe, управляемую DLL, Setup и uninstaller. По умолчанию ищется сертификат Code Signing с `SweepTweak` в Subject в `Cert:\CurrentUser\My` или `Cert:\LocalMachine\My`; можно задать отпечаток в `SWEEPTWEAK_SIGN_THUMBPRINT`. Для публичного релиза нужен доверенный сертификат от центра сертификации; self-signed dev-сертификат проверяет только механику подписи и не убирает предупреждение SmartScreen. Для dev-сборки без подписи: `.\tools\build-release.ps1 -Unsigned`.

Для локальной разработки:

```powershell
dotnet publish .\desktop\SweepTweak.Desktop\SweepTweak.Desktop.csproj -c Release -r win-x64 --self-contained false -o .\desktop\publish
```

## Ограничения

- Portable ZIP требует заранее установленные .NET 8 Desktop Runtime и WebView2 Runtime; установщик ставит их сам.
- Без доверенного Code Signing сертификата Windows SmartScreen может предупреждать о неизвестном издателе.
- Бэкенд остаётся на PowerShell; оболочка запускает его как встроенный sidecar.
- Для автообновления папка приложения должна быть доступна для записи (portable-раскладка; приложение и так работает от администратора).

## Лицензия

Проект распространяется по лицензии [MIT](LICENSE).
