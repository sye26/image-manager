use semver::Version;
use serde::Serialize;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tauri_plugin_updater::{Update, UpdaterExt};

const RELEASES: &str = "https://github.com/sye26/image-manager/releases";

#[derive(Serialize)]
pub struct Available {
    version: String,
    notes: String,
    installed: bool,
}

fn installed() -> bool {
    std::env::current_exe().is_ok_and(|path| path.with_file_name("uninstall.exe").is_file())
}

fn valid_target(version: &str, url: &str) -> bool {
    Version::parse(version).is_ok_and(|v| v.pre.is_empty() && v.build.is_empty())
        && url
            == format!(
                "{RELEASES}/download/v{version}/ImageManager-{version}-windows-x64-setup.exe"
            )
}

async fn latest(app: &AppHandle) -> Result<Option<Update>, String> {
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    match updater.check().await {
        Ok(Some(mut update)) => {
            if !valid_target(&update.version, update.download_url.as_str()) {
                return Err("Invalid stable update".into());
            }
            update.timeout = Some(Duration::from_secs(300));
            Ok(Some(update))
        }
        Ok(None) => Ok(None),
        // The initial release predates signed manifests. Never install an unsigned fallback.
        Err(tauri_plugin_updater::Error::ReleaseNotFound) => {
            let release: serde_json::Value = reqwest::Client::new()
                .get("https://api.github.com/repos/sye26/image-manager/releases/latest")
                .header("User-Agent", "ImageManager")
                .timeout(Duration::from_secs(15))
                .send()
                .await
                .map_err(|e| e.to_string())?
                .error_for_status()
                .map_err(|e| e.to_string())?
                .json()
                .await
                .map_err(|e| e.to_string())?;
            if release["tag_name"] == "v0.2.0"
                && app.package_info().version >= Version::new(0, 2, 0)
            {
                Ok(None)
            } else {
                Err("Missing signed update metadata".into())
            }
        }
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<Available>, String> {
    Ok(latest(&app).await?.map(|u| Available {
        version: u.version,
        notes: u.body.unwrap_or_default(),
        installed: installed(),
    }))
}

#[tauri::command]
pub async fn install_update(app: AppHandle, version: String) -> Result<(), String> {
    if !installed() {
        return Err("Portable copy".into());
    }
    let update = latest(&app)
        .await?
        .filter(|u| u.version == version)
        .ok_or("Release changed")?;
    let mut received = 0u64;
    let mut last = 0;
    let bytes = update
        .download(
            |chunk, total| {
                received += chunk as u64;
                if received - last >= 128 * 1024 || total == Some(received) {
                    let _ = app.emit("update-progress", (received, total));
                    last = received;
                }
            },
            || {},
        )
        .await
        .map_err(|e| e.to_string())?;
    // download() verifies the signature and its trusted version before returning.
    let _ = app.emit("update-progress", (0u64, Some(0u64)));
    update.install(bytes).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_releases() -> Result<(), String> {
    std::process::Command::new("explorer.exe")
        .arg(format!("{RELEASES}/latest"))
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn updater_config_requires_version_binding() {
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let updater: tauri_plugin_updater::Config =
            serde_json::from_value(config["plugins"]["updater"].clone()).unwrap();
        assert!(updater.require_signed_version);
        assert!(!updater.allow_downgrades);
        assert_eq!(
            updater.endpoints[0].as_str(),
            format!("{RELEASES}/latest/download/latest.json")
        );
    }

    #[test]
    fn stable_installer_only() {
        let url = format!("{RELEASES}/download/v0.3.0/ImageManager-0.3.0-windows-x64-setup.exe");
        assert!(valid_target("0.3.0", &url));
        assert!(!valid_target("0.4.0", &url));
        assert!(!valid_target("0.3.0", &url.replace("sye26", "other")));
        assert!(!valid_target(
            "0.3.0-beta.1",
            &url.replace("0.3.0", "0.3.0-beta.1")
        ));
    }

    #[test]
    #[ignore = "requires a freshly signed installer"]
    fn verify_release_signature() {
        use base64::{engine::general_purpose::STANDARD, Engine};
        use minisign_verify::{PublicKey, Signature};
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let decode = |s: &str| String::from_utf8(STANDARD.decode(s.trim()).unwrap()).unwrap();
        let key = PublicKey::decode(&decode(
            config["plugins"]["updater"]["pubkey"].as_str().unwrap(),
        ))
        .unwrap();
        let version = env!("CARGO_PKG_VERSION");
        let path =
            format!("target/distribution/{version}/ImageManager-{version}-windows-x64-setup.exe");
        let manifest: tauri_plugin_updater::RemoteRelease = serde_json::from_slice(
            &std::fs::read(format!("target/distribution/{version}/latest.json")).unwrap(),
        )
        .unwrap();
        assert_eq!(manifest.version.to_string(), version);
        let platform = "windows-x86_64";
        let url = manifest.download_url(platform).unwrap().as_str();
        assert_eq!(
            url,
            format!("{RELEASES}/download/v{version}/ImageManager-{version}-windows-x64-setup.exe")
        );
        let signed = manifest.signature(platform).unwrap();
        assert_eq!(
            signed,
            std::fs::read_to_string(format!("{path}.sig"))
                .unwrap()
                .trim()
        );
        let signature = Signature::decode(&decode(signed)).unwrap();
        let mut bytes = std::fs::read(path).unwrap();
        key.verify(&bytes, &signature, true).unwrap();
        bytes[0] ^= 1;
        assert!(key.verify(&bytes, &signature, true).is_err());
        assert!(signature
            .trusted_comment()
            .split('\t')
            .any(|s| s == format!("version:{version}")));
    }
}
