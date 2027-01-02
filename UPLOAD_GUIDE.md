# Что куда загружать — SweepTweak 1.7.3

## 1. В репозиторий (ветка `main`)

Загрузить исходники из корня проекта:

- `.github/workflows/ci.yml`
- `desktop/SweepTweak.Desktop/` — исходники C# (без `bin/`, `obj/`)
- `desktop/README.md`, `desktop/SweepTweak-Desktop.bat`
- `rust/` — исходники Rust-ядра (`Cargo.toml`, `Cargo.lock`, `src/`)
- `tests/` — `run-smoke.ps1`, `rollback-smoke.ps1`, `installer-smoke.ps1`, `check-optimization-catalog.mjs`
- `tools/build-release.ps1`, `tools/build-web.ps1`, `tools/sign-file.ps1`, `tools/installer/SweepTweak.iss`
- `web/` — все файлы интерфейса
- `.gitignore`, `CHANGELOG.md`, `LICENSE`, `README.md`, `SweepTweak.bat`, `UPLOAD_GUIDE.md`

**Не загружать в репозиторий:**

- `dist/` — это релизные артефакты, а не исходники
- `desktop/publish/` — локальная dev-сборка
- `tools/installer/*.exe` — bootstrap-файлы WebView2/.NET; сборка скачает их сама
- `data/`, `logs/`, `bin/`, `obj/` — локальные данные
- приватный ключ/сертификат подписи

Если загружаешь через git/GitHub Desktop, `.gitignore` уже исключает всё лишнее.
Если через веб-интерфейс GitHub — выбирай только перечисленные файлы и папки.

## 2. В GitHub Release (`v1.7.3`)

1. Открой репозиторий → **Releases** → **Draft a new release**.
2. Tag: `v1.7.3` (Create new tag on publish). Title: `SweepTweak 1.7.3`.
3. В поле описания вставь текст из `dist/RELEASE_BODY.md`.
4. В разделе **Attach binaries** загрузи эти файлы из `dist/`:
   - `SweepTweak-v1.7.3-Setup.exe`
   - `SweepTweak-v1.7.3.zip`
   - `SweepTweak-v1.7.3-Setup.exe.sha256`
   - `SweepTweak-v1.7.3.zip.sha256`
   - `SweepTweak-v1.7.3-legacy-from-1.6.zip` — только для авто-обновления с 1.6.0 (совместимостные PS-заглушки; новый движок удаляет их при первом запуске)
   - `SweepTweak-v1.7.3-legacy-from-1.6.zip.sha256`
5. Опубликуй релиз.

В Release **не загружать**: исходники, `SweepTweak.Desktop.exe` по отдельности,
распакованную папку `SweepTweak-v1.7.3/`, `tools/installer/*.exe`.

## 3. После публикации

- Открой вкладку **Actions** — CI должен собрать, подписать и прогнать smoke-тесты.
- Проверь обновление на копии 1.1.1: она должна увидеть 1.7.3, скачать ZIP и
  после перезапуска автоматически открыть окно SweepTweak Desktop.

## Важно про подпись

Текущая сборка подписана self-signed сертификатом
`CN=SweepTweak Development Code Signing` — механическая подпись работает, но
SmartScreen будет предупреждать. Для публичного релиза нужен сертификат
Code Signing доверенного УЦ. Сертификат/ключ в репозиторий не загружать.
