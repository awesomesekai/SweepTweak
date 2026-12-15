<div align="center">

<img src="web/favicon.svg" width="96" alt="LocalCleaner logo">

# LocalCleaner

**Удобная локальная утилита для очистки Windows от мусора — только через браузер, без установки и без облака.**

[![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D4?logo=windows&logoColor=white)](https://www.microsoft.com/windows)
[![PowerShell](https://img.shields.io/badge/PowerShell-5.1%2B-5391FE?logo=powershell&logoColor=white)](https://learn.microsoft.com/powershell/)
[![Version](https://img.shields.io/badge/version-1.0-7c5cff)](https://github.com/bestgamer122/LocalCleaner/releases)
[![Web UI](https://img.shields.io/badge/interface-web%20%2F%20local-38bdf8)](https://github.com/bestgamer122/LocalCleaner)
[![No dependencies](https://img.shields.io/badge/dependencies-none-34d399)](https://github.com/bestgamer122/LocalCleaner)

[Скачать последнюю версию](https://github.com/bestgamer122/LocalCleaner/releases) · [Сообщить о проблеме](https://github.com/bestgamer122/LocalCleaner/issues) · [Исходники](https://github.com/bestgamer122/LocalCleaner)

</div>
# LocalCleaner

Локальная утилита для очистки Windows. `LocalCleaner.bat` запускает PowerShell-сервер на `127.0.0.1` и открывает браузер с веб-интерфейсом. Наружу уходят только запросы к GitHub для проверки обновлений.

![Главный экран](docs/screenshots/clean-dark.png)

## Возможности

- 65 целей: временные файлы, кэши браузеров, приложений, игр, GPU и разработчиков.
- Предварительный подсчёт, тест-режим, подтверждение опасных операций, белый список путей.
- История очисток, HTML/JSON-отчёты, журнал, экспорт CSV размеров.
- Тёмная/светлая тема, стили «Обычный / Матовый / Голубой / Оранжевый», лёгкий режим, RU/EN.
- Автообновление через GitHub Releases, установка из ZIP и окно «Что нового».
- Ярлыки на рабочем столе и в «Пуске», остановка сервера из интерфейса.

## Запуск

1. Скачать архив из [Releases](https://github.com/bestgamer122/LocalCleaner/releases).
2. Распаковать.
3. Запустить `LocalCleaner.bat` (для системных папок — от администратора).

Порт выбирается автоматически, сервер слушает только `127.0.0.1`. API требует токен. Остановка — кнопкой «Остановить сервер».

## Данные

`%LOCALAPPDATA%\LocalCleaner`: `settings.json`, `history.json`, `last-scan.json`, `reports\`, `logs\`, `backup\`.

При первом запуске данные переносятся из `%LOCALAPPDATA%\PCCleaner`, если новый каталог ещё не создан.

## Обновления

Проверка выполняется после первичного скана. Установка скачивает ZIP из Release, проверяет версию, делает бэкап заменяемых файлов и перезапускает сервер. Release notes показываются в окне «Что нового»; если их нет, берётся секция из `CHANGELOG.md`.

## Сборка

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\build-release.ps1
```

Версия задаётся в `engine/Engine.ps1`; тег Release должен совпадать с версией. В архив не попадают `_qa`, `._archive`, QA-профили и `dist`.

## Структура

`web/` — интерфейс и сервер, `engine/` — очистка и цели, `tools/` — сборка, `docs/` — скриншоты, `_qa/` — тесты (в релиз не входят).

## Ограничения

- Сервер не завершается при закрытии вкладки; используйте кнопку остановки.
- Повторный запуск `LocalCleaner.bat` создаёт второй сервер.
- Подтверждение рискованных операций выполняется в интерфейсе; сервер проверяет токен и допустимые пути.
