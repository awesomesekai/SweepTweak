use serde::Deserialize;
use serde_json::Value;
use std::sync::OnceLock;

#[derive(Clone, Debug, Deserialize)]
pub struct RegValue {
    #[serde(rename = "Hive")]
    pub hive: String,
    #[serde(rename = "Key")]
    pub key: String,
    #[serde(rename = "Name")]
    pub name: String,
    #[serde(rename = "ValueKind", default)]
    pub value_kind: String,
    #[serde(rename = "Value")]
    pub value: Value,
}

#[derive(Clone, Debug, Deserialize)]
pub struct OptDef {
    #[serde(rename = "Kind")]
    pub kind: String,
    #[serde(rename = "RequiresAdmin", default)]
    pub requires_admin: bool,
    #[serde(rename = "ServiceName", default)]
    pub service_name: Option<String>,
    #[serde(rename = "Values", default)]
    pub values: Vec<RegValue>,
}

pub struct OptItem {
    pub id: String,
    pub def: OptDef,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    pub id: String,
    pub group: String,
    pub risk: i32,
    pub def: i32,
    pub kind: String,
    #[serde(rename = "groupRu")]
    pub group_ru: String,
    #[serde(rename = "groupEn")]
    pub group_en: String,
    #[serde(rename = "nameRu")]
    pub name_ru: String,
    #[serde(rename = "nameEn")]
    pub name_en: String,
    #[serde(default)]
    pub paths: Vec<String>,
    #[serde(default)]
    pub action: Option<String>,
}

#[derive(Deserialize)]
struct CatalogFile {
    targets: Vec<Target>,
}

static OPTS: OnceLock<Vec<OptItem>> = OnceLock::new();
static CATALOG: OnceLock<Vec<Target>> = OnceLock::new();

pub fn opt_defs() -> &'static Vec<OptItem> {
    OPTS.get_or_init(|| {
        let raw: serde_json::Map<String, Value> =
            serde_json::from_str(include_str!("data/optimize_defs.json"))
                .expect("embedded optimize_defs.json is valid");
        raw.into_iter()
            .map(|(id, value)| OptItem {
                id,
                def: serde_json::from_value(value).expect("embedded optimize definition is valid"),
            })
            .collect()
    })
}

pub fn opt_by_id(id: &str) -> Option<&'static OptItem> {
    opt_defs().iter().find(|x| x.id == id)
}

pub fn catalog() -> &'static Vec<Target> {
    CATALOG.get_or_init(|| {
        let file: CatalogFile = serde_json::from_str(include_str!("data/catalog.json"))
            .expect("embedded catalog.json is valid");
        file.targets
    })
}

pub fn target_name(t: &Target, lang: &str) -> String {
    if lang == "en" { t.name_en.clone() } else { t.name_ru.clone() }
}

pub fn target_group_name(t: &Target, lang: &str) -> String {
    if lang == "en" { t.group_en.clone() } else { t.group_ru.clone() }
}

pub fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

pub fn local_changelog(version: &str) -> String {
    let text = include_str!("../../CHANGELOG.md");
    let need = version.trim().trim_start_matches(['v', 'V']);
    let mut in_section = false;
    let mut out: Vec<&str> = Vec::new();
    for line in text.lines() {
        let trimmed = line.trim_start();
        if let Some(rest) = trimmed.strip_prefix("## ") {
            if in_section { break; }
            let token = rest.split_whitespace().next().unwrap_or("").trim_start_matches(['v', 'V']);
            if token == need {
                in_section = true;
                continue;
            }
        }
        if in_section { out.push(line); }
    }
    out.join("\n").trim().to_string()
}
