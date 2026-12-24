# Что куда загружать — SweepTweak 1.4.0

## 1. В репозиторий (ветка `main`)

Загрузить исходники из корня проекта:

- `.github/workflows/ci.yml`
- `desktop/SweepTweak.Desktop/` — исходники C# (без `bin/`, `obj/`)
- `desktop/README.md`, `desktop/SweepTweak-Desktop.bat`
- `docs/screenshots/desktop-1.4.0.png`, `docs/screenshots/desktop-internet-1.4.0.png`, `docs/screenshots/desktop-antivirus-1.4.0.png`
- `engine/` — `Engine.ps1`, `Optimization.ps1`, `Strings.psd1`, `Targets.psd1`, `Tools.ps1`
- `tests/` — `run-smoke.ps1`, `rollback-smoke.ps1`, `installer-smoke.ps1`
- `tools/build-release.ps1`, `tools/sign-file.ps1`, `tools/installer/SweepTweak.iss`
- `web/` — все файлы интерфейса и `server.ps1`
- `.gitignore`, `CHANGELOG.md`, `LICENSE`, `README.md`, `SweepTweak.bat`, `UPLOAD_GUIDE.md`

**Не загружать в репозиторий:**

- `dist/` — это релизные артефакты, а не исходники
- `desktop/publish/` — локальная dev-сборка
- `tools/installer/*.exe` — bootstrap-файлы WebView2/.NET; сборка скачает их сама
- `data/`, `logs/`, `bin/`, `obj/` — локальные данные
- приватный ключ/сертификат подписи

Если загружаешь через git/GitHub Desktop, `.gitignore` уже исключает всё лишнее.
Если через веб-интерфейс GitHub — выбирай только перечисленные файлы и папки.

## 2. В GitHub Release (`v1.4.0`)

1. Открой репозиторий → **Releases** → **Draft a new release**.
2. Tag: `v1.4.0` (Create new tag on publish). Title: `SweepTweak 1.4.0`.
3. В поле описания вставь текст из `dist/RELEASE_BODY.md`.
4. В разделе **Attach binaries** загрузи **ровно эти 4 файла** из `dist/github-release/`:
   - `SweepTweak-v1.4.0-Setup.exe`
   - `SweepTweak-v1.4.0.zip`
   - `SweepTweak-v1.4.0-Setup.exe.sha256`
   - `SweepTweak-v1.4.0.zip.sha256`
5. Опубликуй релиз.

В Release **не загружать**: исходники, `SweepTweak.Desktop.exe` по отдельности,
распакованную папку `SweepTweak-v1.4.0/`, `tools/installer/*.exe`.

## 3. После публикации

- Открой вкладку **Actions** — CI должен собрать, подписать и прогнать smoke-тесты.
- Проверь обновление на копии 1.1.1: она должна увидеть 1.4.0, скачать ZIP и
  после перезапуска автоматически открыть окно SweepTweak Desktop.

## Важно про подпись

Текущая сборка подписана self-signed сертификатом
`CN=SweepTweak Development Code Signing` — механическая подпись работает, но
SmartScreen будет предупреждать. Для публичного релиза нужен сертификат
Code Signing доверенного УЦ. Сертификат/ключ в репозиторий не загружать.
