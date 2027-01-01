<div align="center">
  <img src="web/favicon.svg" width="112" height="112" alt="SweepTweak">

  <h1>SweepTweak</h1>

  <p><strong>Локальная утилита для безопасной очистки и оптимизации Windows — полноценное окно на WinForms + WebView2.</strong></p>

  <p>
    <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%20%2F%2011-2f7896?style=flat">
    <img alt="PowerShell 5.1+" src="https://img.shields.io/badge/PowerShell-5.1%2B-5c6bc0?style=flat">
    <img alt="Версия 1.7.0" src="https://img.shields.io/badge/version-1.7.0-6d4cff?style=flat">
    <img alt="Интерфейс: WinForms + WebView2" src="https://img.shields.io/badge/interface-WinForms%20%2B%20WebView2-2f7896?style=flat">
    <img alt="Локально" src="https://img.shields.io/badge/dependencies-local-22a06b?style=flat">
  </p>

  <p>
    <a href="https://github.com/awesomesekai/SweepTweak/releases">Скачать последнюю версию</a> ·
    <a href="https://github.com/awesomesekai/SweepTweak/issues">Сообщить о проблеме</a> ·
    <a href="https://github.com/awesomesekai/SweepTweak">Исходники</a>
  </p>

</div>

---

## Установка

1. Скачать `SweepTweak-v1.7.0-Setup.exe` из [Releases](https://github.com/awesomesekai/SweepTweak/releases).
2. Запустить установщик. Он поставит SweepTweak в `Program Files\SweepTweak`, создаст ярлыки на рабочем столе и в «Пуске», а также установит недостающие WebView2 Runtime и .NET 8 Desktop Runtime.
3. Удаление — через «Параметры → Приложения» или ярлык «Удалить SweepTweak» в меню «Пуск». Пользовательские данные в `%LOCALAPPDATA%\SweepTweak` при удалении сохраняются.

Портативный вариант: скачать `SweepTweak-v1.7.0.zip`, распаковать в любую папку и запустить `SweepTweak.Desktop.exe` или `SweepTweak.bat`. В portable-варианте **WebView2 Runtime** и **.NET 8 Desktop Runtime** нужно иметь заранее.

Закрытие окна автоматически останавливает локальный сервер. Кнопки «Остановить сервер» внутри интерфейса для desktop-версии скрыты.

## Что нового в 1.7.0

- **101 твик оптимизации.** Каталог увеличен с 58 до 101 твика. Добавлены 43 новых твика: разрешения приложений Windows (14 ConsentStore‑разрешений), геолокация, CEIP/SQM, персонализация ввода, Task View/Chat/трей, Cortana, экран блокировки, Mobility Center, Spotlight, качество обоев, элементы «Пуск», toast‑уведомления, рекомендации «Пуск», скрытие поиска на панели задач, глобальный FSO, гибернация, службы Xbox/RetailDemo/AllJoyn, Edge, OneDrive, Windows Update и синхронизация параметров учётной записи.
- **Валидатор каталога.** `tests/check-optimization-catalog.mjs` проверяет ≥100 твиков, полноту RU/EN‑метаданных, tier‑записи, admin‑флаги и паритет id клиент↔движок.
- **Архитектура веб‑интерфейса.** `web/app.js` разбит на 11 смысловых модулей в `web/js/`, переводы вынесены в `web/i18n/ru.js` и `web/i18n/en.js`, горячие списки обновляются keyed‑диффом, проверка обновлений кэшируется на 10 минут.
- **Прежние возможности сохранены полностью.** Интернетометр по логике Яндекса, локальная проверка файлов/архивов/ссылок без API‑ключей, оптимизатор с 23‑вопросным опросником «Неопытный» и режимом «Эксперт», фиксированное окно 1380×860 со скруглёнными углами, темы и матовый graphite, отчёты, журнал, бэкапы и откат твиков.
- Настройки, история, отчёты и пользовательский профиль `%LOCALAPPDATA%\SweepTweak` полностью сохранены.

## Возможности

- 65 целей очистки: временные файлы, кэши браузеров, приложений, игр, GPU и разработчиков.
- Предварительный подсчёт, тест-режим, подтверждение опасных операций, белый список путей.
- История очисток, HTML/JSON-отчёты, журнал, экспорт CSV размеров.
- Тёмная/светлая тема, стили «Обычный / Матовый», лёгкий режим, RU/EN.
- Удаление установленных программ: список из реестра, выбор галочками и последовательная очередь.
- Оптимизация Windows: 101 обратимый твик в 8 категориях.
- Интернетометр: ~20-секундный замер по логике Яндекс.Интернетометра — выбор лучшего latency-хоста, задержка, джиттер и потери, многопоточная загрузка через Range-пробы 50 MB и отдача через upload-http Яндекс CDN, live-шкалы без подписей min/max, геоданные; без сети показывает понятную ошибку.
- Проверка на вирусы: файлы, архивы, папки и ссылки — локальные эвристики, SHA-256-репутация CIRCL hashlookup, OpenPhish и urlscan.io, без API-ключей. ZIP проверяется изнутри, для ссылок скачивается до 20 МБ содержимого.
- Собственная оконная рамка с крупными гладкими скруглёнными углами (WPF composition, антиалиасинг) на Windows 10/11.
- У каждого твика маркер «Рекомендовано / Ситуативно / Риск», легенда и объяснение в окне «Подробнее».
- Массовое применение, резервные копии конфигураций твиков и откат применённых изменений.
- Проверка прав администратора при каждом заходе на страницу и в самом приложении.

## Данные

`%LOCALAPPDATA%\SweepTweak`: `settings.json`, `history.json`, `last-scan.json`, `speedtest.json`, `optimization-*.json`, `optimization-snapshots.json`, `reports\`, `logs\`, `backup\`. Сканер не хранит API-ключи; для хэш-репутации используется только SHA-256.

При первом запуске данные автоматически переносятся из `%LOCALAPPDATA%\LocalCleaner` (а если его нет — из `%LOCALAPPDATA%\PCCleaner`).

Если Windows не разрешает приложению запись в `%LOCALAPPDATA%\SweepTweak`, оболочка автоматически переходит на портативный профиль `data\` рядом с exe и при первом запуске копирует туда существующие данные.

Для разработки можно переопределить каталог данных файлом `desktop\publish\data-dir.txt` или переменной `SWEEPTWEAK_DATA_DIR`. В обычном релизе этот файл не поставляется.

## Как устроено

- `desktop\SweepTweak.Desktop\` — C#-оболочка WinForms + WebView2: запускает Rust-движок, управляет окном и треем, требует права администратора.
- `desktop\publish\` — локальная dev-сборка оболочки.
- `rust\` — нативное ядро: локальный HTTP-сервер, очистка, оптимизация, Интернетометр, антивирус, обновления и updater.
- `web\` — HTML/CSS/JS-интерфейс.
- `engine\` и `web\server.ps1` — legacy PowerShell-исходники для старых тестов; в ZIP/Setup не входят.
- `tools\` — сборка релиза и установщика.
- `LICENSE` — лицензия MIT.
- `SweepTweak.bat` — запускает desktop-приложение.

## Обновления

Приложение проверяет GitHub Releases после первой очистки/сканирования. Установка скачивает и проверяет ZIP релиза, распаковывает его в `updates\` и запоминает как ожидающее обновление. После установки приложение само останавливает движок, запускает нативный Rust-updater (`SweepTweak.Engine.exe --apply-update`), закрывается, а updater заменяет файлы, сохраняет резервную копию и запускает новую версию.

## Сборка релиза

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\build-release.ps1
```

Скрипт собирает Rust-движок (`cargo build --release`), публикует desktop-проект, упаковывает приложение вместе с `runtime\web` и `runtime\engine\SweepTweak.Engine.exe` в `dist\SweepTweak-v1.7.0.zip`, собирает `dist\SweepTweak-v1.7.0-Setup.exe` через Inno Setup 6 и создаёт `.sha256` для обоих файлов. Версия задаётся в `rust\Cargo.toml` и должна совпадать с `<Version>` в desktop-проекте и тегом Release. Для сборки установщика нужен Inno Setup 6; bootstrap-файлы WebView2 и .NET 8 при отсутствии скачиваются автоматически.

Сборка подписывает exe, управляемую DLL, Setup и uninstaller. По умолчанию ищется сертификат Code Signing с `SweepTweak` в Subject в `Cert:\CurrentUser\My` или `Cert:\LocalMachine\My`; можно задать отпечаток в `SWEEPTWEAK_SIGN_THUMBPRINT`. Для публичного релиза нужен доверенный сертификат от центра сертификации; self-signed dev-сертификат проверяет только механику подписи и не убирает предупреждение SmartScreen. Для dev-сборки без подписи: `.\tools\build-release.ps1 -Unsigned`.

Для локальной разработки:

```powershell
dotnet publish .\desktop\SweepTweak.Desktop\SweepTweak.Desktop.csproj -c Release -r win-x64 --self-contained false -o .\desktop\publish
```

## Ограничения

- Portable ZIP требует заранее установленные .NET 8 Desktop Runtime и WebView2 Runtime; установщик ставит их сам.
- Без доверенного Code Signing сертификата Windows SmartScreen может предупреждать о неизвестном издателе.
- В рабочем релизе нет PowerShell-скриптов: движок и updater нативные, на Rust.
- Для автообновления папка приложения должна быть доступна для записи (portable-раскладка; приложение и так работает от администратора).

## Лицензия

Проект распространяется по лицензии [MIT](LICENSE).
